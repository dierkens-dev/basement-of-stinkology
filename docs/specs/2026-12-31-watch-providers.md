---
title: Add cached where-to-watch provider data for movies
status: superseded
date: 2026-12-31
---

# Add cached where-to-watch provider data for movies

## Source

- Ticket: [#355](https://github.com/dierkens-dev/basement-of-stinkology/issues/355) (`## Source artifact: None`; audit context `docs/audits/2026-12-31-movie-data-and-api-proxy-audit.md`)
- Plan: `docs/plans/2026-12-31-watch-providers.md` (`status: active`, approved 2026-12-31; rounds 1-2 findings fixed, round 3 cap only stale wording fixed)
- Glossary and ADRs: `GLOSSARY.md` (no new term); ADR 0002 TMDB gateway/movie cache (reused)
- Worktree: branch `feat/355-watch-providers` at `.worktrees/feat-355-watch-providers`, base `ebde266601621f89c508a310aebcbef372394aee`

## Change summary

Add cached US where-to-watch provider data for movies: extend the TMDB gateway, add four additive nullable Movie columns, fetch best-effort on add/log with a bounded 5-second single attempt, expose normalized available/unavailable/unknown provider state only through What to Watch, render provider groups/links/states plus one page-level TMDB/JustWatch attribution block, and extend bounded admin refresh to populate/refresh provider cache with attemptedAt rotation.

## Code touchpoints

### Data (Slice 1-2)

- **`prisma/schema.prisma` `Movie` model:** add nullable fields `watchProvidersJson Json?`, `watchProvidersRegion String?`, `watchProvidersFetchedAt DateTime?`, `watchProvidersRefreshAttemptedAt DateTime?`. No relation, index, backfill, or change to `moviedbJson`/details columns.
- **New migration `prisma/migrations/20261231230000_add_movie_watch_providers/migration.sql`:** additive `ALTER TABLE "Movie" ADD COLUMN "watchProvidersJson" JSONB, ADD COLUMN "watchProvidersRegion" TEXT, ADD COLUMN "watchProvidersFetchedAt" TIMESTAMP(3), ADD COLUMN "watchProvidersRefreshAttemptedAt" TIMESTAMP(3);`. Additive nullable only; no UPDATE/backfill.
- **`src/features/movies/movie-response.ts`:**
  - Widen `MovieImageSize` to `"w45" | "w92" | "w185" | "w342" | "w780"`.
  - Add provider types:
    - `WatchProviderCategory = "stream" | "rent" | "buy" | "free"`.
    - `WatchProvider = { id: number; name: string; logo: string | null; displayPriority: number | null }`.
    - `WatchProviderGroup = { category: WatchProviderCategory; providers: WatchProvider[] }`.
    - `MovieWatchProvidersStatus = "available" | "unavailable" | "unknown"`.
    - `MovieWatchProvidersDto = { status: MovieWatchProvidersStatus; region: string; link: string | null; groups: WatchProviderGroup[] }`.
  - Add `watchProviders: MovieWatchProvidersDto` to `MovieSummaryWithCount` and `toMovieSummaryWithCount(row, region: string)` (required region argument; never imports server constants), and add `watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt` to `movieSummaryWithCountSelect`; keep `MovieSummary` (without providers) and `movieSummarySelect` unchanged so home/watch-list/event payloads stay lean.
  - Add shared pure `src/features/movies/watch-providers.ts` (client-safe, no Prisma/server imports): provider DTO types, cache types `MovieWatchProvidersCache = { link: string | null; groups: Array<{ category: WatchProviderCategory; providers: Array<{ id: number; name: string; logoPath: string | null; displayPriority: number | null }> }> }` (with provider/cache group named types), `sanitizeWatchProviderLink(value: unknown): string | null` (https only), `sanitizeWatchProviderLogoPath(value: unknown): string | null` (leading slash safe relative), and `parseWatchProvidersCache(value: unknown): MovieWatchProvidersCache | null` with strict read-time validation (top-level object, `link` string|null, `groups` array, each group object with known category and providers array, each provider object with positive integer id, non-empty string name, string|null logoPath, number|null displayPriority; malformed structure returns null). Structural malformation maps to `unknown`; structurally valid unsafe link/logo values are sanitized to null.
  - Add `toMovieWatchProvidersDto(row, region: string)` in `movie-response.ts` using shared parser/sanitizers: `available` when `watchProvidersFetchedAt` non-null, `watchProvidersRegion === region`, parsed cache with non-empty `groups` (logos mapped via `movieImageUrl(logoPath, "w92")`); `unavailable` when fetchedAt non-null, region matches, parsed cache with empty `groups`; otherwise `unknown` with `region` argument, `link: null`, `groups: []`. Missing/invalid cache never throws. Export types/parser from `src/features/movies/index.ts` as needed; server route passes `WATCH_PROVIDERS_REGION` explicitly.
- **New `src/server/utils/watch-providers.server.ts`:**
  - Constants `WATCH_PROVIDERS_REGION = "US"` (server-only, never imported by client code), `WATCH_PROVIDERS_TTL_MS = 7 * 24 * 60 * 60 * 1000`, `WATCH_PROVIDERS_ADD_LOG_TIMEOUT_MS = 5000`.
  - Cache shape types imported from shared `src/features/movies/watch-providers.ts` (no duplicate declaration in the server module).
  - `isWatchProvidersDue(row: { watchProvidersRegion: string | null; watchProvidersFetchedAt: Date | null }, now: Date): boolean` true when fetchedAt null, region !== `US`, or fetchedAt < `now - TTL`.
  - `refreshMovieWatchProviders(movie, deps): Promise<{ status: "updated" } | { status: "failed"; reason: MovieRefreshFailureReason }>`: call `gateway.getMovieWatchProviders(tmdbId, region, { timeoutMs, retries })`; map gateway result to cache JSON; on success update all four provider columns; on gateway error best-effort update only `watchProvidersRefreshAttemptedAt`, preserve JSON/region/fetchedAt, log metadata, return failed; on save failure after fetch success best-effort update only attemptedAt, log, return `save_failed`.
  - `ensureMovieWatchProviders(movie, deps?)`: query provider cache columns for movie id; if not `isWatchProvidersDue` return `{ status: "skipped" }`; otherwise call `refreshMovieWatchProviders` with `timeoutMs: 5000`, `retries: 0`; catch all errors/log metadata and never throw to caller.
  - Export candidate selector `getWatchProviderRefreshCandidates(batchLimit, now)` and single-candidate processor `processWatchProviderCandidate(movie, deps)` in `src/server/utils/watch-providers.server.ts`; selection where explicitly includes NULL region: `OR [{watchProvidersFetchedAt: null},{watchProvidersRegion: null},{watchProvidersRegion: { not: "US" }},{watchProvidersFetchedAt: { lt: cutoff }}]`, orderBy attemptedAt asc nulls first, fetchedAt asc nulls first, id asc, take batchLimit.
- **`src/server/api/users/me/watch-list.post.ts` and `src/server/api/movies/log.post.ts`:** after `ensureMovie` resolves and before returning success, `await ensureMovieWatchProviders(movie)` (catch already handled inside; no failure coupling). Existing response shapes unchanged.

### Gateway (Slice 1)

- **`src/server/lib/tmdb.server.ts`:**
  - Add `WatchProviderCategory`, `TmdbWatchProvider`, `TmdbMovieWatchProviders` types/groups matching cache/display categories; export from module if useful.
  - Extend `TmdbGateway` with `getMovieWatchProviders(tmdbId: number, region: string, options?: { timeoutMs?: number; retries?: number }): Promise<TmdbMovieWatchProviders>`.
  - Extend `requestJson` to accept per-call `{ timeoutMs?: number; retries?: number }` overrides (defaults retain 8000/1); endpoint kind union includes `"watch_providers"`; timeout/retry/log behavior unchanged otherwise.
  - Implement `/movie/${tmdbId}/watch/providers` request with query `{ language: "en-US" }`. Exact validation table:
    - Body is not an object, `id` missing/non-number/!== `tmdbId`, `results` present non-null and not a plain object (array/string/number), region entry present non-null and not a plain object, or a category field (`flatrate`/`rent`/`buy`/`free`) present non-null and not an array => `invalid_response` (no retry).
    - `results` absent/null, `results[region]` absent/null, or a category absent/null => empty for that level (`groups: []` and `link: null` when region missing).
    - `link` non-string or unsafe => null (never error). Provider entry (array element) non-object or missing/non-positive-integer `provider_id` or missing/empty string `provider_name` => drop that provider entry only. `logo_path` non-string or unsafe => null; `display_priority` non-number => null.
    - Map `flatrate`→stream, `rent`→rent, `buy`→buy, `free`→free; dedupe provider ids per category; omit empty categories; sort categories stream/rent/buy/free; sort providers by displayPriority asc nulls last then name localeCompare.
    - HTTP 404 -> `not_found`; network/5xx/timeout -> `unavailable`; invalid body/validation -> `invalid_response`.
  - Sanitize link: trim; accept only absolute `https:` URL (`new URL(value); protocol === "https:"`) else null. Sanitize logoPath: string starting `/`, matching `/^\/[A-Za-z0-9._\-/]+$/`, no `..` segment, no protocol // else null. Tests cover javascript/data/http/protocol-relative/backslash unsafe values.

### What to Watch DTO and UI (Slice 1)

- **`src/server/api/watch-lists/movies.get.ts`:** select added provider columns via updated `movieSummaryWithCountSelect`; mapper `toMovieSummaryWithCount` fills `watchProviders` DTO. No new route; no TMDB call on GET.
- **New `src/components/movie/WatchProviders.vue`:** props `{ providers?: MovieWatchProvidersDto | null }` (optional for older payload fixtures); if missing/null defaults to unknown, region from `providers?.region ?? "US"`; root `[data-cy="watch-providers"]` with state-specific child:
  - `available`: for each group with providers render category label `Stream`/`Rent`/`Buy`/`Free` and provider row `[data-cy="watch-provider"]` with `NuxtImg`/img logo from `provider.logo` (alt `${provider.name} logo`, fallback text name when null) + provider name; if `link` render external `<a data-cy="watch-providers-link" :href="link" target="_blank" rel="noopener noreferrer">Watch options</a>`; category container `data-cy="watch-providers-group"` with `data-category`.
  - `unavailable`: `[data-cy="watch-providers-unavailable"]` quiet text `No streaming options found in ${providers.region}.`
  - `unknown`: `[data-cy="watch-providers-unknown"]` quiet text `Where to watch data isn't available yet.`
  - Responsive flex-wrap, `min-w-0`, no horizontal overflow at 320/375/768/1280; accessible external link and logos; no text color/theme drift beyond existing DaisyUI/Tailwind tokens.
- **`src/pages/movies/what-to-watch.vue`:** import/render `<WatchProviders :providers="movie.watchProviders" />` (undefined-safe) inside each card below metadata/actions without altering add/vote/watched controls; add one page-level attribution block at bottom shown when `visibleResults.length > 0`, `data-cy="watch-providers-attribution"`: `Streaming availability data provided by JustWatch` linking `https://www.justwatch.com/` and `This product uses the TMDB API but is not endorsed or certified by TMDB.` linking `https://www.themoviedb.org/` (both target blank rel noopener noreferrer). Single block, not per card; hidden when no visible cards.

### Admin refresh extension (Slice 2)

- **`src/features/movies/movie-response.ts` types:** add `WatchProvidersRefreshResult = { checked; updated; failed: MovieRefreshFailure[]; deferred }`; extend `MovieRefreshResult` with `watchProviders: WatchProvidersRefreshResult`.
- **`src/server/utils/movie-catalog.server.ts`:** `refreshMoviesBatch` keeps existing details selection and result fields; computes one `startedAt`/deadline (`deps.budgetMs ?? 120000`), selects core details candidates (existing query) and provider candidates via `getWatchProviderRefreshCandidates(batchLimit, now)`; creates ONE shared `limit<...>(MOVIE_REFRESH_CONCURRENCY)` limiter for both kinds; builds an interleaved task queue (details[i], provider[i], ...) so each kind gets progression; runs tasks through the shared limiter; every task checks `now >= deadline` and records deferred; returns `{checked, updated, failed, deferred}` core plus `watchProviders: {checked, updated, failed, deferred}`. Max in-flight TMDB calls across both kinds is 3; details/provider failures independent.
- **New `src/features/movies/movie-refresh.ts` (client-safe pure helper):** export `buildMovieRefreshToast(result: MovieRefreshResult): { title: string; message: string }`. Treat missing/undefined `watchProviders` as all-zero (legacy response compatibility). Exact outputs:
  - core checked=0, core deferred=0, provider updated=0, provider failed.length=0, provider deferred=0 => `{ title: "Movie data is up to date", message: "No stale movies to refresh." }`.
  - core checked=0, core deferred=0, provider failed.length=0, provider deferred=0, provider updated>0 => `{ title: "Streaming availability refreshed", message: "${provider.updated} updated." }`.
  - core checked=0, core deferred=0, provider has failed or deferred => `{ title: "Streaming availability refresh finished", message: "<provider parts joined ', '>." + (provider.deferred>0 ? " Refresh again to continue." : "") }` where parts start `${updated} updated`, append `${failed.length} failed` when >0, `${deferred} deferred` when >0.
  - core checked>0 or core deferred>0: existing title logic (`"Movie data refreshed"` when core failed=0 and deferred=0 else `"Movie refresh finished"`) and existing core message (`"${updated} ${movie/movies} updated."` or parts joined); when provider updated/failed/deferred non-zero append `" Streaming availability: ${provider.updated} updated"` plus `", ${failed.length} failed"` plus `", ${deferred} deferred"` plus `"."`.
  - `src/layouts/default.vue:51-100` uses `buildMovieRefreshToast(result)` and `$toast.show(toast)`; catch remains `title: "Couldn't refresh movie data", message: "Try again in a moment."`; buttons/data-cy unchanged.
- **`src/server/api/admin/movies/refresh.post.ts`:** unchanged validation/delegation; returns extended result automatically.

## Data and interface shapes

- DB: `watchProvidersJson Json?` stores `MovieWatchProvidersCache` or null; `watchProvidersRegion String?` (`US` after success); `watchProvidersFetchedAt DateTime?` last successful fetch; `watchProvidersRefreshAttemptedAt DateTime?` last attempt (success/failure/save failure best-effort).
- API read DTO: `watchProviders` as above; no raw `watchProvidersJson`, `watchProvidersRegion`, `watchProvidersFetchedAt`, `watchProvidersRefreshAttemptedAt`, or TMDB payload fields. `status` precedence exact; `link` only https or null; `logo` `https://image.tmdb.org/t/p/w92<logoPath>` or null.
- API refresh response: existing fields `{checked, updated, failed, deferred}` plus `watchProviders: { checked, updated, failed: Array<{tmdbId, reason}>, deferred }`; reasons existing `MovieRefreshFailureReason`.
- Provider category mapping: TMDB `flatrate`→stream, `rent`→rent, `buy`→buy, `free`→free; categories fixed order stream, rent, buy, free (omit empty groups); providers sorted displayPriority nulls last then name; dedupe provider id.
- Cache timeout: add/log provider call `timeoutMs: 5000, retries: 0`; admin batch uses gateway defaults (8s, 1 retry) under shared wall budget.
- Constants region `US`, TTL 7 days; no env/config; UI region text from DTO.

## Test cases

Unit (Vitest; tests must fail before implementation):
1. Gateway mapping valid multi-category response: bearer auth, `/movie/{id}/watch/providers`, maps flatrate/rent/buy/free categories in fixed order, provider ids/names/logoPath/displayPriority sorted/deduped, https link preserved, safe logo path preserved.
2. Gateway validation/errors: missing/null `results`, missing/null region, and missing/null category arrays return 200 with empty groups/link null; non-object body, id missing/mismatch, non-object `results`, non-object region entry, or present non-array category -> `invalid_response` no retry; malformed provider entry dropped without failing category; 404 -> `not_found`; timeout/5xx -> `unavailable` after default retry; per-call `{timeoutMs:5000,retries:0}` makes exactly one request and uses 5000ms timeout; log endpoint `watch_providers`; token/body never logged.
3. Gateway link/logo sanitization: `javascript:`, `data:`, `http:`, `//evil`, `backslash` link -> null; logo missing leading `/`, contains `..`, protocol -> null; providers still map.
4. Shared cache parser/sanitizers + `toMovieWatchProvidersDto(row, region)`: parses valid cache; rejects malformed top-level/groups/providers structure to null=>unknown; sanitizes unsafe link/logo to null; returns available for valid non-empty matching region+fetchedAt; unavailable for empty groups+fetchedAt; unknown for null JSON, null fetchedAt, region mismatch, invalid shape; maps logos w92; no raw fields; `movieSummaryWithCountSelect` includes provider columns and `toMovieSummaryWithCount(row, "US")` includes watchProviders; other summary select/DTO unchanged.
5. Watch-provider service:
   - `isWatchProvidersDue`: true when fetchedAt null, region non-US, older than 7d; false when fresh US (<7d boundary check); exact cutoff boundary is stale (`< cutoff`).
   - `refreshMovieWatchProviders` success updates JSON/region/fetchedAt/attemptedAt; gateway failure updates attemptedAt only preserving prior JSON/region/fetchedAt; save failure after fetch success best-effort updates attemptedAt only, returns `save_failed`; logs metadata no token.
   - `ensureMovieWatchProviders`: skips fresh movie (no gateway call); calls gateway with `{timeoutMs:5000,retries:0}` when due; catches gateway and persistence errors and never throws; updates attemptedAt on failure.
   - Provider candidate selection/process: explicit OR includes `{watchProvidersRegion: null}`, non-US, fetchedAt null/older than 7d; order attemptedAt/fetchedAt/id; limit; failure/save_failed rotates; fresh US skipped; parity with `isWatchProvidersDue` for null region.
6. Add/log route tests: watch-list POST and movie log POST await `ensureMovieWatchProviders` after `ensureMovie`; provider failure still returns success and creates watch-list/viewing; existing validation/locked-event/missing-active-event paths unchanged; ensure called before response; no provider TMDB call on GET `/api/watch-lists/movies`.
7. Admin refresh route/service tests: `refreshMoviesBatch` returns core fields plus nested provider result; core and provider failures independent; limit forwarded to both; ONE shared limiter enforces max 3 concurrent TMDB calls across interleaved details/provider tasks (fake gateway tracks active max <=3) and provider tasks progress when details candidates exist; deferred when deadline expires; existing core tests updated; `buildMovieRefreshToast` exact strings for up-to-date, provider-only refreshed/failed/deferred, core refreshed/finished with provider suffix, missing/undefined legacy watchProviders treated zero; layout uses helper.
8. What to Watch endpoint test: `/api/watch-lists/movies` passes `WATCH_PROVIDERS_REGION` into mapper and response includes `movie.watchProviders` status/region/link/groups and no internal provider columns; existing user projection/PII assertions unchanged.

Playwright UI (`test/e2e/watch-providers.spec.ts`, required via `pnpm test:e2e`; use existing seeded fixtures and `getDb()` to update viewer Heat provider columns; update `EXPECTED_TESTS` to 17):
9. Available providers: seed Heat `watchProvidersJson` with Stream (Netflix logoPath /n.jpg), Rent (Apple TV), Buy (Amazon), Free categories and https link, region US, fetchedAt set; viewer goes `/movies/what-to-watch`, asserts `[data-cy="watch-providers"]`, group labels order Stream/Rent/Buy/Free, provider names and img alt/src `https://image.tmdb.org/t/p/w92/...`, external link href/target/rel, single `[data-cy="watch-providers-attribution"]` with exact JustWatch/TMDB text/links, not per card.
10. Unavailable state: fetch success with empty groups `{link:null,groups:[]}` + fetchedAt/region US => `[data-cy="watch-providers-unavailable"]` text `No streaming options found in US.`, no provider rows/link; card title/add controls still present; attribution present.
11. Unknown state: JSON null + fetchedAt null (or malformed JSON with fetchedAt/region set) => `[data-cy="watch-providers-unknown"]` text `Where to watch data isn't available yet.`; core card fields/actions render.
12. Legacy/missing providers: intercept `/api/watch-lists/movies` with response omitting `movie.watchProviders` => card still renders core fields and WatchProviders defaults to unknown without page error; responsive layout at 320/375/768/1280 has no horizontal overflow for available card (use viewport loop or check scrollWidth <= clientWidth + 1).
13. Hidden attribution without visible cards: with existing empty or all-watched fixture (no visible cards / `visibleResults.length === 0`), assert `[data-cy="watch-providers-attribution"]` has count 0 and no provider block renders.
14. Existing required `pnpm test:e2e` suite stays 12 old + 5 new = 17 passed/0 skipped; smoke role/login flows unchanged.
Cypress existing spec fixtures updated for new `movie.watchProviders` shape/optional missing field if affected; existing `what-to-watch.cy.ts` assertions remain valid (provider block optional/rendered only when fixture includes it).

Verification commands (all required):
- `pnpm exec prisma validate`.
- Disposable Postgres migration check (never dev/prod): `docker run --rm -d --name bos-355-pg -e POSTGRES_PASSWORD=postgres -p 55433:5432 postgres:17-alpine`, wait ready, run `BOS_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55433/postgres pnpm exec prisma migrate deploy`, assert `docker exec bos-355-pg psql -U postgres -c '\d "Movie"'` shows all four new nullable columns and no existing column changed, then `docker stop bos-355-pg`.
- `pnpm test` (existing 26 files/176 tests plus all new unit/route/service tests; all pass with zero skips).
- `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- `pnpm test:e2e` (builds built server, runs Playwright including new required `test/e2e/watch-providers.spec.ts` 5 state tests; update exact expected count in `scripts/check-e2e-results.mjs` from 12 to 17 and ensure all 17 pass/0 skipped).
- Required built-server Cypress with no credentials and no session token: start `node .output/server/index.mjs` on port 3101 with local documented env and `AUTH_ORIGIN=http://localhost:3101/api/auth`, wait on `http://localhost:3101/sign-in`; update `cypress/e2e/movie-refresh.cy.ts` fixtures for nested `watchProviders`, add provider-only toast and legacy missing-field assertion (expect 6 passing/0 pending/0 failing), and run `pnpm exec cypress run --config baseUrl=http://localhost:3101,video=false --spec cypress/e2e/movie-refresh.cy.ts`; also run existing uncredentialed `cypress/e2e/movie-dto-ui.cy.ts` (record exact counts, 0 pending/0 failing) then stop the server. This admin toast integration check is required, not optional/pending.
- Token-gated existing `cypress/e2e/what-to-watch.cy.ts` only if `CYPRESS_BOS_TEST_SESSION_TOKEN` is provided: run against the built server and record passing/pending counts; if no token, record the existing token-gated spec pending as baseline because all new provider UI behavior is covered by the required Playwright spec above.
- Static checks: no client file imports `WATCH_PROVIDERS_REGION`; cache types/parser live in shared client-safe `src/features/movies/watch-providers.ts`; no raw provider columns in API DTO; GET `/api/watch-lists/movies` does not call TMDB gateway; existing button labels/data-cy preserved.

## Docs and generated updates

- Update plan/spec/challenge/implementation/validation reports; release plan later notes post-deploy admin refresh for existing movies and provider region/attribution; no env/Pulumi change.
- `CHANGELOG.md`: release stage decides whether user-facing provider display warrants entry.
- No generated Prisma commit needed beyond migration? `pnpm prisma generate` updates ignored generated client; commit migration/schema only.

## Rollback and stop points

- Revert component/DTO/select/service/gateway changes and drop provider columns via new migration if needed; additive nullable columns allow safe app rollback leaving columns unused; provider cache data not needed by core movie flows.
- Stop and route back if TMDB provider response shape breaks valid fixtures, unsafe link/logo handling cannot be rejected cleanly, add/log exceeds 5s bound/fails when provider fetch fails, admin batch exceeds 120s/concurrency or starves rows, or What to Watch responsive/accessibility/Cypress regressions appear.
- Confirm TMDB/JustWatch attribution wording/links before merge; stop if terms require different placement/logo treatment.

## Open gaps

None. All product decisions settled in plan grilling round 1; implementation must preserve #354 details refresh and existing auth/DTO tests.
