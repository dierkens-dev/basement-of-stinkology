# Movie data cache and TMDB API proxy audit (2026-12-31)

Scope: the current movie JSON sync and TMDB API proxy path on `main` at `1e58876fac31835d59665fec1d2405c36db5e0e9` (`v1.5.26`), with focus on adding features such as where-to-watch provider data. This was a source and configuration audit. No live TMDB requests, database writes, or production mutations were made. No secrets are recorded here.

Follow-up tickets:

- #354 Replace raw TMDB JSON sync with a typed server gateway and movie cache
- #355 Add cached where-to-watch provider data for movies

## Current flow

1. Movie search: the browser calls `GET /api/movies/search?search=...`. `src/server/api/movies/search.get.ts` calls the generated TMDB client `searchMovie` and returns the upstream response directly. It sets `Cache-Control: max-age=60` on the response. There is no server-side cache, request timeout, retry, or rate-limit handling.
2. Add or log movie: `POST /api/users/me/watch-list` and `POST /api/movies/log` look up `Movie` by `themoviedbId`. On a miss, each endpoint calls TMDB `movieDetails` and stores the entire response object in `Movie.moviedbJson`. The two flows duplicate this logic.
3. Read movie fields: `src/services/prisma.server.ts:47-121` extends Prisma's movie result with computed fields (`title`, `overview`, `tagline`, `releaseDate`, `runtime`, `poster`, `backdrop`, `voteAverage`, `genres`) read from `moviedbJson` by string key at query time.
4. Refresh movie data: the admin Refresh Movie Json button calls `GET /api/admin/sync/sync` through `src/layouts/default.vue:48-57`. The route loads every `Movie`, fetches TMDB `movieDetails` for each at concurrency 3, overwrites `moviedbJson`, and returns all updated rows plus a failure count (`src/server/api/admin/sync/sync.get.ts:1-46`).
5. API responses: five routes select `movie: true`, which returns the full `Movie` row including `moviedbJson`: `src/server/api/users/me/watch-list.get.ts:20`, `users/me/watch-list/default.get.ts:10`, `users/me/watch-list/movies/[id].get.ts:27`, `events/[slug]/watch-list.get.ts:25`, and `movie-viewings/[id].get.ts:12`.
6. TMDB client: the server imports `~/server/lib/moviedb.lib` and its local generated copy `src/server/lib/moviedb` (10,385 lines in `services/DefaultService.ts`). A second copy, `src/features/movies/lib/moviedb` (10,372 lines), has no imports. `package.json:8,19-20` runs `predev -> codegen`, which deletes and regenerates the unused client copy from `https://developer.themoviedb.org/openapi/tmdb-api.json` and runs `scripts/normalize-moviedb-client.cjs`. The server copy is maintained separately. `moviedb-promise` is listed at `package.json:81` and has no source imports.

## Findings

### F1 (high): Raw JSON is the de facto movie contract, with no validation

- `Movie.moviedbJson` is `Json?` (`prisma/schema.prisma:76`) and stores the whole TMDB details payload, while only about nine fields are used.
- Computed fields read arbitrary keys with `getValueAtPath` (`src/services/prisma.server.ts:41-45`) and return `unknown`/JSON values. Type assumptions in consumers such as `WatchListMovie` are not enforced at the boundary.
- Missing or null `poster_path`/`backdrop_path` values produce strings like `https://image.tmdb.org/t/p/originalundefined` or `.../originalnull` because the template literal always interpolates a value (`src/services/prisma.server.ts:80-97`). Those strings are truthy, so UI `v-if` checks render broken images.
- Adding a field requires editing the sync/fetch path, the Prisma projection, and every consumer type. There is no migration or schema version when the stored shape changes.
- The app requests `movieDetails` without `appendToResponse`, so related data such as watch providers, credits, videos, or external IDs are not captured.

### F2 (high): Refresh is an unbounded, side-effecting GET

- `GET /api/admin/sync/sync` fetches all movies in one request at concurrency 3 (`src/server/api/admin/sync/sync.get.ts:5-17`). Runtime grows with library size and the whole job lives inside the HTTP request lifetime.
- Update failures are swallowed (`:40-43`), failure totals do not identify which movies failed, and there is no timeout, retry/backoff, progress, resumability, or `fetchedAt` record.
- The route returns every full updated row, including raw JSON (`:24-45`), to the admin browser. The layout handler only logs the result (`src/layouts/default.vue:48-57`), so there is no visible success or failure feedback.
- State changes through GET are vulnerable to caching, prefetching, and cross-site triggers if cookie policy allows them, and do not match the rest of the API's POST/mutation style.
- There is no stale-data policy. Existing movies stay stale until an admin manually refreshes every movie.

### F3 (high): Raw upstream data is sent to clients

- The five `movie: true` endpoints listed above serialize the full `moviedbJson` blob to authenticated members. The content is public TMDB metadata, not a secret, but it bloats responses, locks clients to upstream field names, and can expose more data than each screen needs.
- `moviedbJson` and raw TMDB JSON can also appear in server payloads that were not explicitly designed as DTOs. Existing Cypress fixtures use simplified shapes, so tests do not catch payload growth.

### F4 (medium): TMDB client maintenance is duplicated and network-fragile

- Two generated clients exist: the server copy actually used by routes and a second unused client copy regenerated by `predev` from a remote OpenAPI URL. Running `pnpm dev` requires that external fetch and rewrites an unused directory; the server copy can drift from the spec.
- The generated client uses `fetch` with an `AbortController` that is only cancelled if the caller cancels its `CancelablePromise`. Current callers do not set a timeout, retry, or cancel on client disconnect (`src/server/lib/moviedb/core/request.ts:193-300`).
- `movieDetails` accepts `appendToResponse` (`src/server/lib/moviedb/services/DefaultService.ts:2806-2868`), but its generated return type does not describe appended payloads. `movieWatchProviders` exists separately (`:3461`).
- `moviedb-promise` is an unused dependency, and `normalize-moviedb-client.cjs` patches generated code because of a nullability mismatch in the upstream spec.
- `src/server/lib/moviedb.lib.ts` also asserts `BOS_TENANT_ID` through an invariant, even though tenant data is not used by the TMDB client.

### F5 (medium): Movie creation paths duplicate work and have a race

- `watch-list.post.ts:14-29` and `movies/log.post.ts:15-44` both do `findFirst` then fetch TMDB then `create`. Two concurrent requests for the same new `themoviedbId` can both miss and one create can fail on the unique constraint (`prisma/schema.prisma:78`).
- Upstream errors (404, timeout, 429, 5xx) propagate without mapped app errors or retry. A failed details fetch blocks adding or logging a movie.
- There is no shared movie upsert service, so every new data feature risks another copy of this flow.

### F6 (medium): Search proxy has no server cache or resilience layer

- `src/server/api/movies/search.get.ts` proxies every search directly to TMDB with only a 60-second browser cache header. There is no shared server cache, debounce on the client, query length limit, timeout, or 429 handling.
- `AddMovie.vue` and `events/[slug]/log-movie.vue` each duplicate the search fetch, `Movie` interface, state machine, and result template. Search shape changes and behavior fixes must be made twice.
- Auth already protects the route, and the token is server-side, so this is a resilience and maintainability issue rather than an unauthenticated proxy exposure.

### F7 (medium, watch providers): Provider data does not fit the current model

- TMDB movie watch providers are regional and change frequently. The response includes per-region links and offer categories such as streaming, rent, buy, and free, each with provider id/name/logo and display priority (`src/server/lib/moviedb/services/DefaultService.ts:3461-3510`).
- A single raw `moviedbJson` per movie has no region, offer category, provider table, or `fetchedAt`. Storing provider data inside the core details blob would tie volatile availability to a manual full-library refresh.
- Fetching providers for each movie card on What to Watch or watch lists would cause N+1 TMDB calls. Provider data should be cached separately, refreshed on a TTL or bounded batch, and rendered from cache.
- The app currently has no TMDB or JustWatch attribution in the UI. Confirm TMDB API terms and watch-provider attribution requirements before adding the UI.
- `movieDetails` supports `append_to_response=watch/providers`; using it for an initial fetch can save a request, but provider data should still have its own storage and freshness policy because it changes independently of core details. A dedicated `movie/{id}/watch/providers` fetch is also available.

### F8 (low): Image URLs use original size and are not normalized

- Server-computed `poster` and `backdrop` URLs use `/t/p/original` (`src/services/prisma.server.ts:83-95`), and search/entry components hard-code the same original-size URL (`AddMovie.vue:162,195`, `log-movie.vue:165,199`).
- A shared image helper should return nullable URLs and choose sizes appropriate to card, backdrop, and thumbnail use. Watch provider logos would need their own small sizes.

## What is already good

- The TMDB bearer token is configured through Pulumi secrets and passed to the Cloud Run service as `BOS_THE_MOVIE_DB_API_TOKEN` (`infrastructure/app/compute/web-cloud-run.ts:21-23,162-164`). It is only read server-side by `src/server/lib/moviedb.lib.ts`; the browser never receives it.
- `/api/*` middleware rejects unauthenticated requests and restricts `/api/admin/*` to verified admins (`src/server/middleware/auth.ts`, `src/server/utils/authorization.server.ts`). The TMDB search route is not an open proxy.
- Search and add/log UI already have loading, error, retry, and empty states, and Cypress covers those states with intercepted responses.
- Core movie identity is anchored by a unique `themoviedbId`, which makes a typed upsert and backfill feasible without changing watch-list or event links.

## Recommended approach

Use a small server-side TMDB gateway, explicit app DTOs, and a typed cache with timestamps. Keep Postgres JSON where it is validated and small, and normalize only when query needs justify it.

```
Browser -> app API routes -> MovieCatalogService -> TMDB gateway -> TMDB
                                  |
                                  +-> Postgres typed movie cache + provider cache
```

### 1. Server TMDB gateway

Replace the generated-client sprawl with a server-only module using `fetch` and the existing `zod` dependency. Start with only the endpoints the app needs: movie search, movie details, and watch providers. The gateway owns:

- base URL, bearer token, and request headers;
- timeout with `AbortSignal`, bounded retries/backoff for 429 and 5xx, and mapped upstream errors;
- Zod response validation and mapping to app DTOs;
- structured logging without tokens or raw upstream error bodies.

Remove the unused client copy, `moviedb-promise`, and the `predev` codegen fetch. If a generated client is preferred for type coverage, generate only the server copy through an explicit maintenance command with a pinned spec instead of running on every dev start.

### 2. App DTOs and explicit selects

Define stable shapes such as `MovieSearchResult`, `MovieSummary`, `MovieDetails`, and `MovieWatchProviders`. Routes return only those shapes. Replace `movie: true` selects with explicit DTO selects or one shared mapper. Fix nullable image fields and use sized image paths (`w342`/`w500` for cards, `w780` or `original` for backdrops as appropriate). Share one search component/composable between Add Movie and Log Movie.

### 3. Typed movie cache

For the current private-group scale, a validated projection is enough:

- store the core movie fields the app uses, either as explicit columns or as a validated JSON projection, plus `detailsFetchedAt`;
- use a single upsert service for add/log (unique `themoviedbId`, retry or read-after-conflict on create);
- treat core metadata as refreshable with a TTL or stale check, not manually only;
- backfill existing `Movie` rows from their stored JSON without touching watch list or viewing links.

### 4. Watch provider cache and refresh

Keep watch providers separate from core details because they are regional and volatile:

- choose an explicit region first. US is the likely default for this group, but make it configurable in one place;
- cache normalized offers with provider id/name/logo, category (stream/rent/buy/free/ads), link, region, and `fetchedAt`;
- start with typed JSON plus timestamp if the UI only displays availability, or use a `MovieWatchOffer` table if filtering by service across movies is expected soon;
- cap concurrency and avoid per-card calls on list pages. Fetch once when a movie is added or opened, refresh after a TTL, and provide bounded admin refresh/backfill with visible counts and failed ids;
- render an unavailable/unknown state when TMDB has no providers or cannot be reached, without blocking core movie details;
- confirm and display required TMDB/JustWatch attribution and link.

### 5. Refresh and proxy endpoints

- Replace `GET /api/admin/sync/sync` with a `POST` batch or per-movie refresh endpoint (`limit`, cursor, bounded concurrency), or a CLI backfill if bulk refresh is occasional. Return counts and failed ids, not raw rows.
- Keep `/api/movies/search` server-side with normalized search results and a short server cache or rate limit.
- Add domain routes for provider data if it is not returned with a movie DTO. Never expose the TMDB token or raw upstream payloads.
- Log upstream failures and latency by endpoint without secrets.

### 6. Tests

Add unit coverage for gateway Zod parsing, error mapping, timeout/retry, cache TTL, and provider mapping; route tests for explicit DTO responses and non-leakage of raw JSON; and Cypress coverage for UI states. Use recorded TMDB fixtures rather than live network calls in tests.

## Tickets and order

1. **#354 Gateway and typed movie cache (first):** build the gateway, DTOs, explicit selects, upsert service, typed movie cache/backfill, safe refresh flow, cleanup of duplicate clients/dependency/codegen, nullable image fix, and tests. This has no new user-facing feature except fixing broken images and refresh feedback.
2. **#355 Where-to-watch (second, depends on #354):** add provider caching with region and timestamp, gateway provider fetch, display surfaces, unavailable state, attribution/link, bounded refresh, and tests.

Other TMDB data such as trailers, cast, recommendations, or certifications should follow the same pattern only when needed: gateway method, DTO, explicit cache with TTL, route mapping, tests.

## Open questions

- Watch region: US only initially, or should players be able to pick a region later?
- Filtering: is "show movies on a service I have" planned? If yes, use normalized offer rows from the start; if display-only, typed JSON cache is enough.
- Attribution: confirm the exact TMDB and JustWatch attribution/link wording required for watch provider data before shipping UI.
- Existing data: whether to migrate `moviedbJson` into a validated projection in place or keep a short-lived raw copy for comparison during backfill.

## Evidence tested

- Read `prisma/schema.prisma`, `src/services/prisma.server.ts`, all movie/search/watch-list/log/sync handlers, `src/layouts/default.vue`, `src/components/movie/AddMovie.vue`, `src/pages/events/[slug]/log-movie.vue`, `src/pages/movies/what-to-watch.vue`, `src/server/lib/moviedb*`, `src/features/movies/lib/moviedb*`, `package.json`, `scripts/normalize-moviedb-client.cjs`, auth middleware, and Cloud Run config.
- Grepped runtime imports for the two generated clients and `moviedb-promise`; only the server copy is imported.
- Verified line counts and sizes of both generated copies and line references in the current `main` tree.
- No live TMDB calls, database queries, deployments, or production mutations were run for this audit.

## Implementation follow-up (2026-12-31)

- #354 implements the typed server TMDB gateway, explicit movie columns and guarded backfill, DTO-only movie responses, shared `ensureMovie` upsert, and bounded `POST /api/admin/movies/refresh` with rotation, wall budget, and toast feedback on `feat/354-tmdb-gateway-movie-cache`. The legacy `Movie.moviedbJson` column stays in place unused for rollout compatibility.
- Follow-ups remain: drop `Movie.moviedbJson` after production stability, extract a shared Add Movie/Log Movie search component, and build watch provider caching/UI in #355.
