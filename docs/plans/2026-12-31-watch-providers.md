---
title: Add cached where-to-watch provider data for movies
status: active
date: 2026-12-31
---

# Add cached where-to-watch provider data for movies

## Ticket

[Issue #355](https://github.com/dierkens-dev/basement-of-stinkology/issues/355): Add cached where-to-watch provider data for movies.

- **Problem:** The app has no where-to-watch data. TMDB watch-provider availability is regional and changes often, and the current movie cache has no provider/region/freshness columns. Fetching providers per card on What to Watch would create N+1 TMDB calls, and there is no TMDB/JustWatch attribution in the UI.
- **Intended outcome:** Members can see where a movie can be watched in the configured region, backed by cached provider data with its own freshness window. Read pages use cache only, bounded refresh/backfill fills missing or stale data, TMDB failures never break movie/card pages, and required attribution/link appears where provider data is shown.
- **Done criteria:** Provider data cached with region and `watchProvidersFetchedAt`; 7-day TTL and bounded refresh/backfill implemented; What to Watch shows provider names/logos, Stream/Rent/Buy/Free labels, link, unavailable/unknown states, and attribution; no N+1 TMDB calls on list endpoints; mapping/TTL/missing-data/UI tests pass; `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, affected Cypress/Playwright checks pass.
- **Ticket metadata:** `## Source artifact: None`; Audit context: `docs/audits/2026-12-31-movie-data-and-api-proxy-audit.md`; Discovery: none. Depends on #354 typed TMDB gateway and typed movie cache (complete, main `ebde266`).
- **Worktree:** Branch `feat/355-watch-providers` at `.worktrees/feat-355-watch-providers`, base main `ebde266601621f89c508a310aebcbef372394aee`.
- **Baseline at `ebde266`:** `pnpm test` 26 files / 176 tests; `pnpm typecheck`, `pnpm lint`, `pnpm build` passed in #361 validation. Existing movie cache has `Movie` detail columns, `src/server/lib/tmdb.server.ts` gateway (search + details), `src/server/utils/movie-catalog.server.ts` `ensureMovie`/`refreshMoviesBatch`, explicit DTOs in `src/features/movies/movie-response.ts`, and What to Watch cards in `src/pages/movies/what-to-watch.vue` using `/api/watch-lists/movies`.

## Scope and non-goals

**In scope:**

- Fixed `US` region in one server-side constant; no member-facing region selector.
- TMDB gateway `getMovieWatchProviders(tmdbId, region)` with Zod mapping for region link and stream/rent/buy/free provider groups, timeout/retry/error handling reusing the existing gateway machinery.
- Additive `Movie` columns `watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt` via one migration; no backfill migration and no change to `moviedbJson`.
- Provider cache read/write service: 7-day TTL; best-effort fetch on movie add/log; preserve core add/log success on provider failure; no per-card TMDB calls on read endpoints.
- Extend bounded admin `POST /api/admin/movies/refresh` to refresh never-fetched/stale provider data alongside existing core details refresh, with counts/failed IDs/deferred and no starvation on failures.
- Expose provider state on What to Watch's movie DTO and render a shared provider component on What to Watch cards: provider logos/names, Stream/Rent/Buy/Free labels, external watch link, unavailable/unknown quiet states, responsive layout, accessible labels, data-cy markers, and JustWatch/TMDB attribution.
- Unit, route/service, and UI tests for mapping, missing region/providers, TTL/rotation, failure preservation, refresh bounds, DTOs, and UI states.
- Operation/doc updates: post-deploy admin refresh note for existing movies, CHANGELOG if release deems member-visible provider display notable.

**Non-goals:**

- No region selector or multi-region cache; region change is a one-line constant deployment change.
- No normalized provider/offer table or filtering by streaming service; display-only typed JSON cache.
- No provider data on event/watch-list/home cards beyond What to Watch in this ticket; reuse component later if useful.
- No per-card TMDB calls, background queue, cron, or automatic read-time network fetch.
- No TMDB/JustWatch deep-link per provider beyond the region `link` returned by TMDB; no affiliate/tracking integration.
- No changes to movie detail caching, search, auth roles, event logic, or Cypress retirement (#364).

## Behavior and systems model

### Region and gateway

- `WATCH_PROVIDERS_REGION = "US"` lives in one server-only module consumed by cache mapping/refresh; the UI reads the region from the `watchProviders.region` DTO and never imports the server module. No environment or Pulumi change.
- Add `getMovieWatchProviders(tmdbId, region, options?: { timeoutMs?: number; retries?: number }): Promise<MovieWatchProviders>` to `TmdbGateway` and `createTmdbGateway` in `src/server/lib/tmdb.server.ts` (endpoint kind `watch_providers` in retry/log metadata). Extend `requestJson` to accept per-call timeout/retry overrides (or use a helper using the same request path) so provider calls can override defaults. Call `GET /movie/{tmdbId}/watch/providers` using timeout/retry/backoff, bearer token, Zod validation, and `TmdbGatewayError` kinds.
- Validate `{ id }` matches `tmdbId`; read `results[region]` when present. Map optional `link` and arrays `flatrate` (Stream), `rent`, `buy`, `free` from provider entries `{ provider_id, provider_name, logo_path, display_priority }`, deduping provider ids within a category, sorting categories `stream, rent, buy, free` and providers by `display_priority` then name. Missing region/empty arrays map to empty groups with `link: null`, not an error. Invalid payload/missing id maps to `invalid_response`; 404 maps to `not_found`; network/5xx/timeout maps to `unavailable`.
- Provider logo URL uses existing `movieImageUrl` with a small provider size (`w45` or `w92`, chosen in spec) or `null` when `logo_path` missing; UI shows name text fallback.

### Cache schema and read DTO

- Add one additive Prisma migration on `Movie`: `watchProvidersJson Json?`, `watchProvidersRegion String?`, `watchProvidersFetchedAt DateTime?`, `watchProvidersRefreshAttemptedAt DateTime?` (fourth timestamp mirrors #354 details rotation; see Decisions). No data backfill; existing rows start null and are populated by bounded refresh/backfill after deploy (or next add/log). Keep all existing columns/indexes; no new table.
- Stored JSON shape (`MovieWatchProvidersCache`): `{ link: string | null; groups: Array<{ category: "stream" | "rent" | "buy" | "free"; providers: Array<{ id: number; name: string; logoPath: string | null; displayPriority: number | null }> }> }`. `watchProvidersRegion` stores the region for the cached JSON; `watchProvidersFetchedAt` stores last successful provider fetch completion; `watchProvidersRefreshAttemptedAt` stores last completed refresh attempt (success or failure) for rotation. JSON is replaced on success (including empty `{link:null,groups:[]}` for no-region/empty results), and preserved on failure. Successful fetch sets both fetchedAt and attemptedAt; failure sets only attemptedAt.
- Read DTO exposed on What to Watch movie summaries only (`MovieSummaryWithCount` / `/api/watch-lists/movies`; not added to other list endpoints): `watchProviders: { status: "available" | "unavailable" | "unknown"; region: string; link: string | null; groups: ProviderGroup[] }`. Precedence: `available` when a successful cache exists for current region (`watchProvidersFetchedAt` non-null, `watchProvidersRegion === WATCH_PROVIDERS_REGION`, valid JSON with non-empty groups); `unavailable` when successful cache exists for current region with empty/no-provider groups; `unknown` when `watchProvidersJson` is null, invalid, `watchProvidersFetchedAt` is null, or region mismatch. A failed first fetch sets only `watchProvidersRefreshAttemptedAt`, so JSON/fetchedAt stay null => `unknown`, never `unavailable`. No raw TMDB payloads, tokens, or internal timestamps exposed.
- Other movie summary DTOs keep their existing explicit fields and selects; do not add provider columns to `movieSummarySelect` unless needed for What to Watch's specific select.

### Refresh, TTL, and failure paths

- `WATCH_PROVIDERS_TTL_MS = 7 * 24 * 60 * 60 * 1000`. A movie needs provider refresh when it has never had a successful fetch for current region or is stale: `watchProvidersFetchedAt` null, region mismatch, or fetchedAt older than cutoff. Reads never call TMDB.
- Add `ensureMovieWatchProviders(movieOrId, options)` in `src/server/utils/movie-catalog.server.ts` (or shared watch-provider service) used by watch-list add and log routes after `ensureMovie` succeeds. Add/log awaits it with a bounded single-attempt provider call: `timeoutMs: 5000`, `retries: 0` (overrides gateway defaults), so worst case is one 5s provider request; it catches both provider fetch errors and cache persistence errors, logs metadata, and never fails the add/log response. On success updates JSON/region/fetchedAt/attemptedAt; on fetch failure updates only attemptedAt and preserves JSON; on save failure logs and leaves cache untouched except no throw. On existing movie with fresh providers no TMDB call is made.
- Extend `refreshMoviesBatch` / `POST /api/admin/movies/refresh` to keep existing core details refresh behavior and add provider refresh candidates selected by the same due rule (never-fetched, region mismatch, or older than TTL), ordered by `watchProvidersRefreshAttemptedAt` ascending nulls first, then `watchProvidersFetchedAt` ascending nulls first, then `id`, bounded by `limit` (default 20, max 50) and shared concurrency 3/120s wall budget. Return existing core result fields unchanged plus `watchProviders: { checked, updated, failed: Array<{ tmdbId, reason }>, deferred }`; fetch failure or save failure updates attemptedAt so rows rotate behind unattempted/older rows and do not starve later movies (success updates fetchedAt and attemptedAt; save failure leaves JSON/fetchedAt unchanged and records `save_failed`); details and provider success/failure are independent per movie.
- Admin toast retains existing core feedback and mentions provider update/failure counts when non-zero; existing button label/data-cy stays.
- Failure states: TMDB missing region/providers -> cached empty available-on-fetch => `unavailable` quiet text; network/5xx/invalid during fetch -> old provider JSON/region preserved (stale shown as available), or `unknown` if never fetched; add/log still succeeds; list endpoint still returns movies; no page error/500. Missing/invalid cached JSON detected on read -> `unknown` state, never throw.

### What to Watch UI and attribution

- Add shared `src/components/movie/WatchProviders.vue` (or equivalent primitive composition) receiving provider DTO; server-renderable/client-safe, responsive wrapping, no horizontal overflow at 320/375/768/1280, accessible provider logo alt/name and external link `rel="noopener noreferrer" target="_blank"`.
- `MovieImageSize` widens to include provider logo sizes `w45` and `w92` (shared `movieImageUrl` helper); UI region text comes from `watchProviders.region` in the DTO, never from importing the server-only `WATCH_PROVIDERS_REGION` constant into client code.
- What to Watch card displays provider block below existing metadata: for `available`, category labels Stream/Rent/Buy/Free with provider logo+name and a "Watch options" link when `link` exists; for `unavailable`, quiet `No streaming options found in US.`; for `unknown`, quiet `Where to watch data isn't available yet.`; all states keep card usable and preserve existing add/vote/watched controls.
- Add one page-level attribution block at the bottom of the What to Watch content, shown whenever `visibleResults.length > 0` (single block, not per card): `Streaming availability data provided by JustWatch` linked to `https://www.justwatch.com/` and `This product uses the TMDB API but is not endorsed or certified by TMDB.` linked to `https://www.themoviedb.org/`. Wording confirmed as current standard TMDB/JustWatch attribution; test asserts exact text, links, single occurrence, and hidden when no visible cards.
- Additive `data-cy` markers for providers block, state containers, category groups, provider rows, watch link, and attribution; existing data-cy and Cypress specs keep working.

## Approach and tradeoffs

Chosen: extend the existing typed TMDB gateway and movie catalog service, store display-only regional provider JSON in four nullable `Movie` columns (`watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt`, `watchProvidersRefreshAttemptedAt`), fetch best-effort on add/log and via bounded admin batch, and expose only a normalized status DTO to What to Watch's card component. This fits the existing #354 architecture (gateway, explicit selects/DTOs, Prisma columns, bounded refresh) and avoids N+1 calls or a new table until filtering is actually needed.

Tradeoffs:

- **Display-only JSON vs normalized offers table:** JSON is simpler and sufficient for rendering per-movie availability; filtering by service across movies later would require a normalized table/backfill. Recorded as follow-up.
- **Fixed US constant vs configurable env/member selector:** one constant avoids infra/env changes and UI scope; changing region requires code deploy, and cached rows refetch when region mismatches. Rejected env/selector for now.
- **Separate attempted timestamp:** `watchProvidersRefreshAttemptedAt` is a fourth nullable column so `watchProvidersFetchedAt` stays last-successful-fetch (preserving clean unknown/unavailable precedence) while attemptedAt drives failure rotation and prevents save-failure starvation; failures preserve old provider data and only update attemptedAt, so stale availability may show until retry after TTL/mismatch. UI distinguishes unknown/unavailable from stale available via cache state. Recorded risk accepted.
- **What to Watch first:** highest-value surface for group decisions and lowest UI scope; other surfaces can reuse component later. Event/watch-list cards unchanged now.
- **Best-effort add/log fetch:** adds at most one provider TMDB request to add/log when due; if TMDB provider call fails add/log still succeeds and UI shows unknown/stale state, so provider availability never blocks logging/adding. Admin batch handles backfill and retries.
- **Attribution copy:** provider data requires JustWatch attribution and TMDB API attribution; one attestation block on What to Watch matches the changed surface, using confirmed standard wording and links; terms may require broader app-wide attribution later.

## Decisions

- **Human decision, 2026-12-31 grilling round 1:** Fix region `US` in one server-side config value; no member selector.
- **Human decision, 2026-12-31 grilling round 1:** Store display-only provider data in typed JSON columns on `Movie` (`watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt`), not a normalized offer table.
- **Human decision, 2026-12-31 grilling round 1:** Show where-to-watch on What to Watch cards first via shared component; leave event/watch-list cards unchanged until display is proven.
- **Human decision, 2026-12-31 grilling round 1:** 7-day provider TTL; fetch on add/log best effort; include never-fetched/stale providers in bounded admin refresh batch; no per-card calls; quiet unavailable/unknown states never break movie data.
- **Human decision, 2026-12-31 grilling round 1:** Use required TMDB/JustWatch attribution text and links where provider data is shown; confirm exact current wording from docs.
- **Agent decision:** Add a fourth column `watchProvidersRefreshAttemptedAt` alongside the three human-approved columns so `watchProvidersFetchedAt` means last successful fetch (clean available/unavailable/unknown precedence) and attemptedAt drives failure rotation without starvation. Add/log provider calls override gateway timeout/retries per call (`timeoutMs: 5000`, `retries: 0`).
- **Agent decision:** Add provider data only to What to Watch's movie summary DTO; do not widen other list payloads. Widen `MovieImageSize` for w45/w92 logos; UI uses DTO region not server constant.
- **Agent decision:** Reuse existing gateway retry/timeout/Zod/logging patterns; provider add/log calls override to `timeoutMs: 5000`, `retries: 0` to keep add/log bounded; admin refresh endpoint/button extended with nested provider result. Link mapping accepts only `https:` URLs (other protocol/parse failure -> null) and logoPath only root-relative leading-slash safe path (otherwise null), tested with unsafe values.
- **Glossary and ADR:** No new domain glossary term; no ADR required (reuses established gateway/cache patterns from ADR 0002; storage choice recorded in plan).

## Rejected alternatives

- **Per-card TMDB provider fetch on What to Watch:** N+1 calls, higher latency, rate-limit risk; rejected.
- **Separate `MovieWatchOffer` normalized table now:** More query/filter capability than display-only needs, extra migration/join/cache complexity; defer until service filtering is requested.
- **Reuse `watchProvidersJson` inside `moviedbJson`:** Ties volatile provider data to core details refresh and raw payload; #354 removed raw JSON reads; rejected.
- **Member-selectable region or env-driven region now:** Extra UI/config/deployment scope; fixed US constant enough initially.
- **Separate admin provider-only endpoint/button:** Extra UI and route surface; extending bounded batch covers existing movies without new controls.
- **Lazy fetch on What to Watch read request:** Could block page rendering and cause N+1; reads must use cache only.
- **Fail add/log when provider fetch fails:** Provider availability is auxiliary; core movie add/log must remain reliable.

## Repo facts

- `prisma/schema.prisma:69-92`: `Movie` has typed detail columns (`title`, `overview`, `tagline`, `releaseDate`, `runtime`, `posterPath`, `backdropPath`, `voteAverage`, `genres`, `detailsFetchedAt`, `detailsRefreshAttemptedAt`), legacy `moviedbJson`, and `themoviedbId` unique; migrations live in `prisma/migrations`; latest is `20261231020000_add_movie_details_columns`.
- `src/server/lib/tmdb.server.ts:42-45,79-350`: `TmdbGateway` exposes `searchMovies` and `getMovieDetails`; gateway has configurable `baseUrl`, timeout 8s, one retry, `TmdbGatewayError` kinds, Zod parsing and log metadata. No watch-provider method exists.
- `src/server/utils/movie-catalog.server.ts:1-260`: `ensureMovie` fetches details only when `detailsFetchedAt` is null and upserts; `refreshMoviesBatch` selects stale/null `detailsFetchedAt` rows ordered by `detailsRefreshAttemptedAt`/`detailsFetchedAt`/`id`, with `limit` default 20/max 50, concurrency 3, 120s wall budget, returned `{checked, updated, failed, deferred}`; failure updates `detailsRefreshAttemptedAt`.
- `src/server/api/admin/movies/refresh.post.ts`: validates body limit 1-50 optional and calls `refreshMoviesBatch`; `src/layouts/default.vue:51-100` `refreshMovies` uses `$fetch` POST and `$toast` feedback with `Refresh Movie Json` buttons at :211-215 and :360-364 and data-cy markers.
- `src/features/movies/movie-response.ts:3-127`: `MovieImageSize`, `MovieSummary`, `MovieSummaryWithCount`, `MovieRefreshResult`, `movieImageUrl` sizes `w185|w342|w780`, explicit selects and mappers; `src/features/movies/index.ts` re-exports.
- `src/server/api/watch-lists/movies.get.ts`: What to Watch endpoint loads active event watch-list rows with `movieSummaryWithCountSelect` and groups users; `src/features/watch-lists/watch-list-response.ts` defines response types and sorting.
- `src/pages/movies/what-to-watch.vue`: What to Watch lists cards from `/api/watch-lists/movies`, displays poster/title/year/genres/runtime/tagline/vote/users/add button/watched badge; no provider UI or attribution; handle add uses `POST /api/users/me/watch-list`.
- `src/server/api/users/me/watch-list.post.ts` and `src/server/api/movies/log.post.ts` use `ensureMovie` before creating watch-list/viewing rows; auth middleware enforces verified viewer/editor rules.
- `src/components/movie/Card.vue` and watch-list/event cards use `MovieSummary`; no provider slot; shared component can be added there later.
- `test/unit/movie-catalog.spec.ts`, `movie-routes.spec.ts`, `tmdb.spec.ts`, `watch-list-projection.spec.ts`; `cypress/e2e/what-to-watch.cy.ts` covers loading/error/readonly/watched/add states with intercepts; new `test/e2e` Playwright harness exists with fixtures/WireMock for TMDB and network-guards image hosts.

## Planning lenses

- **Lenses:** API lens (TMDB gateway extension, admin refresh response extension, What to Watch DTO/selects), Data lens (additive Movie columns/migration, provider JSON compatibility, refresh/TTL persistence), UI lens (What to Watch cards, shared provider component, loading/empty/unknown/available states, attribution, responsive/accessibility).
- **Reused pieces:** API reuses `createTmdbGateway` requestJson/Zod/error/logging (`src/server/lib/tmdb.server.ts`), `defineValidatedEventHandler` refresh route (`src/server/api/admin/movies/refresh.post.ts`), existing auth middleware/admin role rules, `movieSummaryWithCountSelect`/`toMovieSummaryWithCount` and `watch-lists/movies.get.ts`, existing admin `$toast` and refresh button/data-cy in `src/layouts/default.vue`. Data reuses `Movie` model and migration pattern (`prisma/schema.prisma`, `prisma/migrations/20261231020000_add_movie_details_columns`), `ensureMovie`/`refreshMoviesBatch` catalog service and `Prisma` adapter. UI reuses What to Watch card layout (`src/pages/movies/what-to-watch.vue`), `movieImageUrl`/NuxtImg, `SubmitButton` and DaisyUI/Tailwind card/badge patterns, existing Cypress intercept style.
- **Missing shared pieces:** `getMovieWatchProviders` gateway mapping with per-call timeout/retry options + provider DTO/types (Slice 1); `Movie` provider columns/migration and cache/TTL/ensure service (Slice 1); provider refresh/backfill selection + extended refresh response (Slice 2); What to Watch provider DTO select/mapper and shared `WatchProviders.vue` component with states and page-level attribution (Slice 1); test fixtures for provider arrays/regions and refresh provider results (Slices 1-2).

## Slices

### Slice 1: Cached provider data and What to Watch availability UI

- **Value:** A member opening What to Watch sees where each movie can be streamed/rented/bought/free in the US from cached data, with attribution and quiet missing/unknown states; adding/logging a movie seeds provider data without per-card calls.
- **Scope:** Add gateway `getMovieWatchProviders(tmdbId, region, options?)` with Zod mapping/error handling and per-call timeout/retry overrides; add server-only `WATCH_PROVIDERS_REGION` constant and provider DTO/cache types; add Prisma migration/columns `watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt`, `watchProvidersRefreshAttemptedAt`; add provider cache read/write + `ensureMovieWatchProviders` service with 7-day TTL; bounded awaited single-attempt call after `ensureMovie` in watch-list add and log routes without failing core flow; add provider select/DTO only to What to Watch movie summary (`MovieSummaryWithCount`/`watch-lists/movies.get.ts`), mapping available/unavailable/unknown; add shared `WatchProviders.vue` component on What to Watch cards with provider logos/names, category labels, watch link, quiet states, responsive/accessible markup, data-cy markers; add one page-level attribution block in What to Watch; add unit/gateway/service/route tests and Cypress What to Watch UI state coverage; docs/README or component note.
- **Behavior and failure paths:** Existing movie with fresh provider cache makes no provider call; stale/null on add/log fetches once; provider fetch failure updates only attemptedAt and preserves old JSON/fetchedAt (first failure leaves unknown), add/log still succeeds; save failure logged/leaves cache untouched; missing region/empty arrays cached as empty JSON with fetchedAt => unavailable; invalid/missing cache or null fetchedAt maps unknown; read endpoint/frontend never calls TMDB; TMDB failure test shows card still renders core movie fields with quiet state; responsive 320/375/768/1280 no overflow; page-level attribution text/links appear once when visible cards exist.
- **Acceptance criteria:** Add/log creates provider cache and preserves success when provider TMDB fails; read DTO exposes available/unavailable/unknown without raw TMDB fields; What to Watch renders provider groups/logos/labels/link, unavailable/unknown states, and attribution; no network fetch on list render; unit tests for mapping/missing region/invalid payload/TTL/ensure behavior and Cypress UI states pass; `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, affected Cypress/Playwright checks pass.
- **Verification:** `pnpm test` (new gateway/provider-cache/route tests and existing #354 tests); `pnpm typecheck`, `pnpm lint`, `pnpm build`; Cypress `what-to-watch.cy.ts` (available groups/provider names/logos, unavailable, unknown, error still renders movie, link/attribution, responsive assertions if existing pattern); optional Playwright smoke with seeded fixtures if added; disposable migration check for additive columns.
- **Docs updates:** Record provider region/TTL/attribution note in plan/spec/reports; update README or docs only if environment/operational note needed (none expected); add post-deploy existing-movie refresh note.
- **Depends on:** #354 typed TMDB gateway and movie cache (complete).
- **Rollback or stop:** Revert component/DTO/cache/service/migration columns (columns additive; old revision ignores them) and gateway method; stop if TMDB provider payload cannot be validated reliably, if add/log failure coupling appears, or UI breaks responsive/card behavior.

### Slice 2: Bounded provider refresh/backfill and rotation

- **Value:** Admins can populate existing movies and refresh stale provider data in bounded batches without starving failures or blocking reads, with visible counts in existing refresh flow.
- **Scope:** Extend `refreshMoviesBatch` with provider candidate selection (`watchProvidersFetchedAt` null/region mismatch/older than 7d, ordered `watchProvidersRefreshAttemptedAt` nulls first then fetchedAt nulls first then id), provider fetch processing under shared concurrency 3/120s budget/limit, fetch/save failure updates attemptedAt only and logs reason; extend `MovieRefreshResult`/admin route response with `watchProviders: { checked, updated, failed, deferred }` while preserving existing core fields; update `src/layouts/default.vue` refresh toast to mention provider counts/failures when non-zero while preserving labels/data-cy; add unit tests for due selection, TTL boundary, region mismatch, failure rotation across batches, save_failed, deferred/time budget, independent details/provider outcomes; extend route/UI tests for refresh response/toast; record post-deploy admin refresh step for existing movies.
- **Behavior and failure paths:** Batch limits both core and provider selection; already-fresh providers skipped; region mismatch triggers fetch and updates region/JSON/fetchedAt/attemptedAt; failed provider fetch or save failure updates attemptedAt only (preserving JSON/region/fetchedAt) and rotates behind unattempted/stale rows; detail update failure and provider update failure don't corrupt each other; save failure records `save_failed`; deferred count when wall budget expires; no starve across repeated batches; existing core refresh tests/messages stay green.
- **Acceptance criteria:** Provider refresh bounded by limit/default 20/max 50/concurrency 3/120s; due rule and rotation verified; admin endpoint returns nested provider counts/failures without breaking existing fields; toast reports provider counts; unit/route/component tests cover failure/rotation/deferred; full checks pass; post-deploy refresh note documented.
- **Verification:** `pnpm test` (new refresh/provider rotation/route tests + existing movie-catalog tests), `pnpm typecheck`, `pnpm lint`, `pnpm build`; Cypress `movie-refresh.cy.ts`/affected admin/layout tests for toast and existing button behavior; optionally run one batch against local fixture/TMDB mock via tests.
- **Docs updates:** Add provider TTL/region/refresh/backfill note to release plan/README if operational; record follow-up candidate for normalized offer table/service filtering if desired.
- **Depends on:** Slice 1 provider cache/service/types.
- **Rollback or stop:** Revert refresh selection/response/toast changes; stop if provider refresh can exceed bounds, starve rows, or break existing details refresh semantics.

## Risks and stop points

- **TMDB provider shape drift:** Watch-provider response regions/categories/providers vary; validate leniently for optional arrays/fields, map missing region to empty not error, and test malformed payload -> `invalid_response`; stop if schema rejects valid live fixtures or provider links/logos are unsafe.
- **Attribution/terms:** Use confirmed standard wording/links reproduced in the page-level attribution block; stop if current TMDB/JustWatch terms require different placement/logo treatment before release.
- **Stale data semantics:** `watchProvidersFetchedAt` records last success and `watchProvidersRefreshAttemptedAt` records last attempt; failures preserve old JSON/fetchedAt and only rotate via attemptedAt, so stale availability may show until 7-day retry after failure; if group needs faster retry/table add later.
- **Backfill visibility:** Existing movies remain `unknown` until admin batch or next add/log; release plan must include explicit admin refresh step and operational note, otherwise members see unknown on most cards initially. Stop if batch cannot populate existing library within safe limits.
- **Refresh fairness/bounds:** Provider failures (fetch or save) must rotate via `watchProvidersRefreshAttemptedAt` and stay within 120s/concurrency 3/limit 50 alongside details refresh; stop if repeated failures starve rows or request exceeds Cloud Run budget.
- **Provider link/logo safety:** Validate provider `link` as https-only and `logoPath` as leading-slash relative path, mapping unsafe values to null; stop if external links accept unsafe schemes or logos break image handling.
- **UI scope:** What to Watch card layout is complex with watched badge/poster/users/add button; new provider block must not overflow or break mobile or existing controls; stop if responsive/Cypress regressions appear.
- **Migration/rollback:** Additive nullable columns only; no backfill in migration; old revision ignores columns so rollback safe; stop if migration fails on disposable Postgres or affects existing `Movie` data/columns.

## Open questions

None. Grilling round 1 on 2026-12-31 settled region US constant, typed JSON Movie columns, What to Watch-only surface, 7-day TTL/best-effort add-log/admin batch refresh, and required attribution.
