---
title: Replace raw TMDB JSON sync with a typed server gateway and movie cache (review 2)
status: active
date: 2026-12-31
Supersedes: docs/specs/2026-12-31-tmdb-gateway-movie-cache-review-1.md
---

# Replace raw TMDB JSON sync with a typed server gateway and movie cache (review 2)

## Source

- Ticket: [#354](https://github.com/dierkens-dev/basement-of-stinkology/issues/354)
- Plan: `docs/plans/2026-12-31-tmdb-gateway-movie-cache.md`
- Glossary and ADRs: [ADR 0002](../adr/0002-tmdb-gateway-and-movie-cache.md). No new glossary term.
- Original spec: `docs/specs/2026-12-31-tmdb-gateway-movie-cache.md` (superseded); review-1 spec `docs/specs/2026-12-31-tmdb-gateway-movie-cache-review-1.md` (superseded after this revision passes).
- Review round 1: `docs/reports/review-change-354-tmdb-gateway-movie-cache-round-1.report.json` (partial/revise 86; B1,A1,A2,A3,A5,A6,T4,T5,T6 fixed in 21e9f9a).
- Review round 2: `docs/reports/review-change-354-tmdb-gateway-movie-cache-round-2.report.json` (partial/revise confidence 88; accepted findings AR1, AR2, T1, T2, T3). Mechanical review-fix revision, no behavior or scope change.

## Change summary

Replace the raw TMDB JSON cache and generated clients with one server fetch + Zod gateway, explicit movie columns with an additive migration/backfill, shared DTO selects and mappers, one upsert service, and a bounded admin POST refresh with rotation and toast feedback. Remove the legacy generated clients, codegen scripts, and unused dependencies after routes migrate. Preserve member movie flows, keep legacy `moviedbJson` in place unused for rollout compatibility, and exclude watch providers and other new TMDB features.

## Code touchpoints

### New server gateway and movie feature module

- **Add `src/server/lib/tmdb.server.ts`**
  - Imports `MovieSearchResult` and `movieImageUrl` from the client-safe `~/features/movies/movie-response` module; defines server-only `TmdbMovieDetails` (`tmdbId`, `title`, `overview`, `tagline`, `releaseDate`, `runtime`, `posterPath`, `backdropPath`, `voteAverage`, `genres`).
  - Error: `TmdbGatewayError` with `kind: "not_found" | "unavailable" | "invalid_response"` and no token/body in message.
  - Factory `createTmdbGateway(options?: { token?: string; fetchImpl?: typeof fetch; baseUrl?: string; timeoutMs?: number; retries?: number; sleep?: (ms: number) => Promise<void>; log?: (entry: Record<string, unknown>) => void })` plus exported singleton `tmdbGateway`. Defaults: base URL `https://api.themoviedb.org/3`, timeout 8000ms, 1 retry (2 attempts), 250ms backoff, token from `process.env.BOS_THE_MOVIE_DB_API_TOKEN` at call time.
  - `searchMovies(query)` calls `GET /search/movie` with `query`, `language=en-US`, `include_adult=false`, validates JSON with Zod, maps results to `MovieSearchResult[]` using `movieImageUrl(poster_path, "w185")`, strips all other TMDB fields, and maps missing title to `""`.
  - `getMovieDetails(tmdbId)` calls `GET /movie/{tmdbId}?language=en-US`, requires an object with numeric `id` equal to `tmdbId`, maps string/number fields with type guards (invalid/missing scalar fields become null, title fallback `""`, `genres` string names or `[]`), and returns `TmdbMovieDetails`.
  - Request headers are `Accept: application/json` and `Authorization: Bearer <token>`. Retry only on network/abort/timeout, 429, or 5xx. Map 404 to `not_found`, other non-OK/429-after-retry/timeout/network/missing-token to `unavailable`, and invalid JSON syntax or schema mismatch to `invalid_response` (no retry). Distinguish an abort/timeout while reading `response.json()` (controller signal aborted or AbortError/TimeoutError name) from JSON syntax failure: abort/timeout follows the retry/`unavailable` path, while JSON parse/schema/id mismatch stays `invalid_response` without retry.
  - Emit metadata-only logs for missing-token configuration failure and for post-response schema/id-mismatch validation failures as well as request failures: endpoint, attempt (1 for config/validation), status where available, latency where available, and errorKind; never token, query, or response body.
  - Requests and response validation use one shared failure-logging path so every `unavailable`/`invalid_response`/`not_found` return emits metadata-only context.
- **Add client-safe `src/features/movies/movie-response.ts`** (no `.server.ts` imports; imported by server gateway/catalog/routes and by client components/layout for types)
  - `movieImageUrl(path: string | null | undefined, size: "w185" | "w342" | "w780"): string | null` returns `null` for null/undefined/empty paths and `https://image.tmdb.org/t/p/${size}${path}` otherwise.
  - Shared app DTO/refresh types live here: `MovieSearchResult` (`tmdbId`, `title`, `overview`, `releaseDate`, `poster`), `MovieSummary` (`id`, `themoviedbId`, `title: string`, `overview`, `tagline`, `releaseDate`, `runtime`, `poster: string | null`, `backdrop: string | null`, `voteAverage`, `genres: string[]`, `createdAt: string`, `updatedAt: string`), `MovieSummaryWithCount = MovieSummary & { _count: { movieViewing: number; watchListMovies: number } }`, `MovieRefreshFailureReason`, `MovieRefreshFailure`, and `MovieRefreshResult`. Client components (`AddMovie.vue`, `log-movie.vue`, `default.vue`) import these from this shared module, never from `.server.ts` files.
  - `movieSummarySelect` selects `id`, `themoviedbId`, `title`, `overview`, `tagline`, `releaseDate`, `runtime`, `posterPath`, `backdropPath`, `voteAverage`, `genres`, `createdAt`, `updatedAt`. `movieSummaryWithCountSelect` adds `_count: true`.
  - `toMovieSummary(row)` and `toMovieSummaryWithCount(row)` return explicit objects using `movieImageUrl(..., "w342")`/`"w780"`, `title: row.title ?? ""`, `genres: row.genres ?? []`, and ISO date strings; they omit `posterPath`, `backdropPath`, `detailsFetchedAt`, `detailsRefreshAttemptedAt`, `moviedbJson`, and all other raw columns.
  - Re-export the shared DTO/refresh types from `src/features/movies/index.ts`; `src/features/movies/index.ts` currently exports movie schema/home preview only.

### Data layer and migration

- **Modify `prisma/schema.prisma` `Movie`**: add `title String?`, `overview String?`, `tagline String?`, `releaseDate String?`, `runtime Int?`, `posterPath String?`, `backdropPath String?`, `voteAverage Float?`, `genres String[] @default([])`, `detailsFetchedAt DateTime?`, `detailsRefreshAttemptedAt DateTime?`. Keep `moviedbJson Json?` nullable and unchanged.
- **Add `prisma/migrations/20261231020000_add_movie_details_columns/migration.sql`**:
  - Add the columns above with `TEXT`, `INTEGER`, `DOUBLE PRECISION`, `TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`, and `TIMESTAMP(3)` nullable types.
  - Backfill source: only rows with `jsonb_typeof("moviedbJson") = 'object'`. Guard string columns with `jsonb_typeof(...->'<key>') = 'string'`; guard `runtime` and `voteAverage` with `jsonb_typeof(...) = 'number'` using safe numeric casts; guard `genres` as an array subquery extracting object `name` strings in element order, coalesced to `ARRAY[]::TEXT[]`.
  - Numeric casts must never abort the backfill on out-of-range JSON values: compare `id` with a bounded integer-safe guard (for example regex `^[0-9]{1,10}$` plus `::BIGINT = "themoviedbId"::BIGINT`, or `::NUMERIC` equality) instead of casting arbitrary digits to `INTEGER`; guard `vote_average` with a PostgreSQL 15-compatible numeric range check: after JSON number/regex guard cast the text to `NUMERIC` inside a nested CASE and only cast to `DOUBLE PRECISION` when the numeric value is between `-1.7976931348623157e308` and `1.7976931348623157e308` (yielding NULL out of range; do not use PostgreSQL 16-only functions such as `pg_input_is_valid`); keep `runtime`'s existing numeric range guard.
  - `detailsFetchedAt = "updatedAt"` only when source is an object with a safely parsed numeric `id` equal to `themoviedbId` and a non-empty string `title`. Sparse objects with just matching id and title qualify; missing columns stay null/empty. Rows with missing, non-object, malformed, oversized/out-of-range or mismatched/non-numeric id, or missing/empty title leave `detailsFetchedAt` null. `detailsRefreshAttemptedAt` remains null for all rows. Never update `moviedbJson`.
- **Modify `src/services/prisma.server.ts`**: remove `getValueAtPath` and the `client.$extends({ result: { movie: ... } })` computed fields; export the plain client as `prisma`. Keep existing generated type exports and export the generated `Movie` type from `../generated/prisma/client` for any remaining type imports; update callers that relied on computed movie fields.

### Movie catalog service

- **Add `src/server/utils/movie-catalog.server.ts`**:
  - Constants: `MOVIE_DETAILS_TTL_MS = 30 * 24 * 60 * 60 * 1000`, `MOVIE_REFRESH_DEFAULT_LIMIT = 20`, `MOVIE_REFRESH_MAX_LIMIT = 50`, `MOVIE_REFRESH_CONCURRENCY = 3`, `MOVIE_REFRESH_WALL_TIME_MS = 120000`.
  - Imports `MovieRefreshFailureReason`, `MovieRefreshFailure`, `MovieRefreshResult`, `TmdbMovieDetails` types (using `import type` for the client-safe refresh types from `~/features/movies` and server `TmdbMovieDetails` from `./tmdb.server`), and `MovieCatalogDeps = { gateway?: Pick<typeof tmdbGateway, "getMovieDetails">; now?: () => Date; budgetMs?: number; log?: (entry: Record<string, unknown>) => void }`. Default log writes metadata-only warning. The refresh result/failure types are not defined in this `.server.ts` module; clients import them from `movie-response.ts`.
  - `ensureMovie(tmdbId: number, deps: MovieCatalogDeps = {})`: reject non-positive/non-integer with `createError({ statusCode: 400, statusMessage: "Bad Request" })`; select only narrow fields `{ id, themoviedbId, detailsFetchedAt }` on `findUnique`, update, create, and conflict re-read and return that narrow record (never select/return `moviedbJson` or other legacy columns); if found with non-null `detailsFetchedAt`, return it without a gateway call (even when stale); if found with null `detailsFetchedAt` or not found, call `gateway.getMovieDetails(tmdbId)`, map `TmdbGatewayError` kinds to `createError` 404 `Movie not found` (`not_found`) or 502 `Movie data unavailable` (`unavailable`/`invalid_response`), and write all mapped detail fields plus `detailsFetchedAt = deps.now?.() ?? new Date()` (not `detailsRefreshAttemptedAt`). Update existing row by `id` or create by `themoviedbId`; on Prisma unique conflict (`code === "P2002"`, whether nested or on `error.cause`) re-read by `themoviedbId` and return it, rethrowing if no winner row exists; do not write `moviedbJson`.
  - `refreshMoviesBatch(limit: number, deps: MovieCatalogDeps = {})`: `now = deps.now?.() ?? new Date()`, `deadline = now.getTime() + (deps.budgetMs ?? MOVIE_REFRESH_WALL_TIME_MS)`, `cutoff = new Date(now.getTime() - MOVIE_DETAILS_TTL_MS)`. Query `prisma.movie.findMany` with `where: { OR: [{ detailsFetchedAt: null }, { detailsFetchedAt: { lt: cutoff } }] }`, `orderBy: [{ detailsRefreshAttemptedAt: { sort: "asc", nulls: "first" } }, { detailsFetchedAt: { sort: "asc", nulls: "first" } }, { id: "asc" }]`, `take: limit`, selecting `{ id: true, themoviedbId: true }`.
  - Process candidates through `promise-limit` concurrency `3`. Before launching each candidate check `(deps.now?.() ?? new Date()).getTime() >= deadline`; if reached, do not fetch and count it in `deferred`. On success, one `prisma.movie.update` writes all mapped detail fields plus `detailsFetchedAt = attemptTime` and `detailsRefreshAttemptedAt = attemptTime`; catch persistence errors, emit a metadata-only log (operation `saveRefreshResult`, candidate movie id, tmdbId, error kind/name; no raw SQL/payload/token), return `save_failed`, and leave the row unchanged. On fetch error, record `not_found`/`unavailable`/`invalid_response` and best-effort `prisma.movie.update` `{ detailsRefreshAttemptedAt: deps.now?.() ?? new Date() }` only; if that attempt-mark update fails, emit a metadata-only log (operation `markRefreshAttempted`, candidate movie id, tmdbId, error kind/name; no raw SQL/payload/token) while keeping the fetch failure reason. Return `{ checked: updated + failed.length, updated, failed, deferred }`; zero candidates return zeros.

### API routes and UI

- **Modify `src/server/api/movies/search.get.ts`**: keep 400 on non-string `search` and `Cache-Control: max-age=60`; call `tmdbGateway.searchMovies(search)`; catch `TmdbGatewayError` and throw `createError({ statusCode: 502, statusMessage: "Movie search unavailable" })`; return `{ results }`.
- **Modify `src/server/api/users/me/watch-list.post.ts`**: body schema `moviedbId: z.coerce.number().int().positive()`; look up active event before `ensureMovie`; call `ensureMovie(moviedbId)`; select `{ movie: { select: movieSummarySelect } }` in existing-item/new-item responses and map the nested movie through `toMovieSummary` before returning `{ result: { movie: toMovieSummary(row.movie) } }` (existing response field `result.movie.id` stays; no `posterPath`/`backdropPath`/`moviedbJson` leaks). Remove generated client import.
- **Modify `src/server/api/movies/log.post.ts`**: body schema `moviedbId: z.coerce.number().int().positive()`, `eventSlug: z.string()`; keep event lookup/lock checks before `ensureMovie`; call `ensureMovie(moviedbId)`; select `{ viewingTime: true, movie: { select: movieSummarySelect } }` for created viewing result and return `{ result: { ...movieViewing, movie: toMovieSummary(movieViewing.movie) } }` (no raw/internal keys leak); remove generated client import.
- **Modify read routes to select and map explicit movie DTOs**:
  - `src/server/api/watch-lists/movies.get.ts`: `movie: { select: movieSummaryWithCountSelect }`; map each row's movie through `toMovieSummaryWithCount` before `loadWatchListMovies`. Keep user select and ordering unchanged.
  - `src/server/api/users/me/watch-list.get.ts`, `users/me/watch-list/default.get.ts`, `users/me/watch-list/movies/[id].get.ts`, `events/[slug]/watch-list.get.ts`: `movie: { select: movieSummarySelect }`; map rows with `toMovieSummary`. Keep existing active-event/event-not-found errors and query keys.
  - `src/server/api/events/[slug]/movies.get.ts`: nested `movie: { select: movieSummarySelect }`; map each movie view's movie with `toMovieSummary`; return null data shape unchanged.
  - `src/server/api/movie-viewings/[id].get.ts`: `movie: { select: movieSummarySelect }`; map with `toMovieSummary`.
  - `src/server/api/events/active.get.ts` and `src/server/api/events/index.get.ts`: keep `runtime: true` selects; they now read the real SQL column (no computed extension); no response shape change.
- **Modify feature response types**: `src/features/watch-lists/watch-list-response.ts` (`WatchListMovie` matches `MovieSummaryWithCount`-style nullable poster/backdrop/overview/releaseDate/tagline/runtime/voteAverage and `genres: string[]`); `src/features/movies/home-preview.ts` types accept the new summary shape; `src/features/events/active-event-response.ts` runtime input narrows to `number | null` if needed.
- **Modify `src/components/movie/AddMovie.vue`**:
  - Replace local `Movie` interface with shared `MovieSearchResult` imported from `~/features/movies/movie-response`; use `movie.tmdbId`, `movie.poster`, `movie.releaseDate`, `movie.title`, `movie.overview`; list keys become `:key="movie.tmdbId"`; POST body remains `{ moviedbId: selectedMovie.value.tmdbId }`.
  - Render `<NuxtImg v-if="movie.poster" :src="movie.poster">` and selected equivalent; keep layout containers.
  - Add `submitError = ref<string | null>(null)`, clear it at submit start, catch POST failure and set `"Couldn't add this movie. Try again."`, and render `<div v-if="submitError" data-cy="add-movie-submit-error" class="alert alert-error mt-4"><span>{{ submitError }}</span></div>` above modal action; `finally` re-enables submit.
- **Modify `src/pages/events/[slug]/log-movie.vue`**: replace local `Movie` interface with `MovieSearchResult` imported from `~/features/movies/movie-response`; use `tmdbId`, `poster`, `releaseDate`; list keys become `:key="movie.tmdbId"`; render poster only when non-null; keep existing `data-cy="log-movie-submit-error"` alert and behavior.
- **Modify `src/pages/movies/what-to-watch.vue`**: wrap `NuxtImg` for poster with `v-if="movie.poster"` and backdrop with `v-if="movie.backdrop"`; keep figure/card layout and other states unchanged.
- **Modify `src/components/movie/Card.vue`**: props use `Partial<MovieSummary>` (no `Serialize<Movie>`); keep `v-if="movie.poster"` and image sizing.
- **Add `src/server/api/admin/movies/refresh.post.ts`**:
  - `const refreshMoviesBodySchema = z.object({ limit: z.number().int().min(1).max(50).optional() });`
  - `defineValidatedEventHandler(refreshMoviesBodySchema, async (event) => { const { limit } = await readBody(event); return refreshMoviesBatch(limit ?? MOVIE_REFRESH_DEFAULT_LIMIT); });`
  - Existing admin middleware handles auth; no new route auth code.
- **Delete `src/server/api/admin/sync/sync.get.ts`** and remove empty `src/server/api/admin/sync/` directory.
- **Modify `src/layouts/default.vue`**:
  - Import `MovieRefreshResult` as a type from the client-safe `~/features/movies/movie-response` module (not a `.server.ts` module). Remove `refresh` and its console logging. Add `isRefreshingMovies = ref(false)` and `refreshMovies()` using `$fetch<MovieRefreshResult>("/api/admin/movies/refresh", { method: "POST", body: {} })` with a guard against duplicate in-flight calls.
  - Toasts via `$toast.show`: `checked === 0 && deferred === 0` -> title `Movie data is up to date`, message `No stale movies to refresh.`; `failed.length === 0 && deferred === 0` -> title `Movie data refreshed`, message `${updated} movie(s) updated` using singular `movie` for 1 and `movies` otherwise plus period; otherwise title `Movie refresh finished`, message joining `${updated} updated`, optional `${failed.length} failed`, optional `${deferred} deferred`, plus ` Refresh again to continue.` when `deferred > 0`; request failure -> title `Couldn't refresh movie data`, message `Try again in a moment.`
  - Desktop button keeps `Refresh Movie Json` label, gets `type="button"`, `:disabled="isRefreshingMovies"`, `data-cy="refresh-movie-json"`, `@click="refreshMovies"`. Mobile button keeps `data-cy="refresh-movie-json-mobile"`, label, and gets `:disabled="isRefreshingMovies"`, `type="button"`, `@click="refreshMovies"`.
- **Remove generated TMDB clients and codegen**:
  - Delete `src/server/lib/moviedb.lib.ts`, `src/server/lib/moviedb/`, `src/features/movies/lib/moviedb/`, `scripts/normalize-moviedb-client.cjs`.
  - In `package.json`: remove scripts `predev`, `precodegen`, `codegen`; remove devDependency `openapi-typescript-codegen`; remove dependencies `moviedb-promise` and now-unused `rimraf` (its only user `precodegen` is gone). Keep `promise-limit` for refresh concurrency and prune the lockfile via `pnpm install`. Remove stale ignore entries referencing deleted generated-client dirs from `eslint.config.mjs` (`src/features/movies/lib/moviedb`, `src/server/lib/moviedb`) and `.prettierignore` (`src/features/movies/lib/moviedb`).
- **Tests and fixtures to add/update**:
  - Add/update `test/unit/tmdb.spec.ts` (including body-read abort/timeout retry vs JSON syntax invalid_response, fetch rejection twice with retries 1, timeout with retries 1, 401 non-retry, missing-token and schema/id-mismatch log assertions, and search query/body sentinel leak assertions), `test/unit/movie-response.spec.ts`, `test/unit/movie-catalog.spec.ts` (including attempt-mark and `saveRefreshResult` failure logs, mixed started/deferred wall budget, nested P2002 cause, missing-winner rethrow, narrow ensureMovie selects/returns, `invalid_response` refresh failure), and `test/unit/movie-routes.spec.ts` (including existing watch-list branch mapping/select, invalid add/log ids 0/-1/float, select assertions for all read routes and null poster/backdrop fixture), following `watch-list-projection.spec.ts`/`movie-viewings.spec.ts` mocking patterns.
  - Update `cypress/e2e/add-movie.cy.ts`, `log-movie.cy.ts`, `member-page-fixtures.ts` search fixtures to `{ tmdbId, title, poster, overview, releaseDate }`; update `what-to-watch.cy.ts`, `watch-list-response.cy.ts`, `events*.cy.ts`, `home*.cy.ts`, `public-shell.cy.ts` fixtures where movie summary shapes or dialogs are asserted; add `cypress/e2e/movie-refresh.cy.ts` for admin refresh feedback using mocked admin session and intercepted POST.
  - Add `docs/audits/2026-12-31-movie-data-and-api-proxy-audit.md` follow-up status note when implementation completes.

## Data and interface shapes

### Movie columns and backfill

| Column                      | Type                           | Backfill                                                                                               |
| --------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `title`                     | `TEXT NULL`                    | object string `title`                                                                                  |
| `overview`                  | `TEXT NULL`                    | object string `overview`                                                                               |
| `tagline`                   | `TEXT NULL`                    | object string `tagline`                                                                                |
| `releaseDate`               | `TEXT NULL`                    | object string `release_date`                                                                           |
| `runtime`                   | `INTEGER NULL`                 | object numeric `runtime`, safe cast                                                                    |
| `posterPath`                | `TEXT NULL`                    | object string `poster_path`                                                                            |
| `backdropPath`              | `TEXT NULL`                    | object string `backdrop_path`                                                                          |
| `voteAverage`               | `DOUBLE PRECISION NULL`        | object numeric `vote_average`, safe cast                                                               |
| `genres`                    | `TEXT[] NOT NULL DEFAULT '{}'` | object `genres` array object `name` strings in order, else `{}`                                        |
| `detailsFetchedAt`          | `TIMESTAMP(3) NULL`            | `updatedAt` only for object with numeric `id = themoviedbId` and non-empty string `title`, else `NULL` |
| `detailsRefreshAttemptedAt` | `TIMESTAMP(3) NULL`            | always `NULL`                                                                                          |

`moviedbJson` stays JSONB nullable and unchanged. Existing rows with valid object JSON and matching id/title are fresh; rows missing any validity criterion stay null-timestamped for add/log or admin refresh.

### Gateway, DTO, and refresh contracts

```ts
type MovieSearchResult = {
  tmdbId: number;
  title: string;
  overview: string | null;
  releaseDate: string | null;
  poster: string | null;
};
type MovieSummary = {
  id: string;
  themoviedbId: number;
  title: string;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  poster: string | null;
  backdrop: string | null;
  voteAverage: number | null;
  genres: string[];
  createdAt: string;
  updatedAt: string;
};
type MovieSummaryWithCount = MovieSummary & {
  _count: { movieViewing: number; watchListMovies: number };
};
type MovieRefreshResult = {
  checked: number;
  updated: number;
  failed: Array<{
    tmdbId: number;
    reason: "not_found" | "unavailable" | "invalid_response" | "save_failed";
  }>;
  deferred: number;
};
```

- Search response stays `{ results: MovieSearchResult[] }`; add/log response keeps `{ result: { ..., movie: MovieSummary-subset } }` with existing navigation keys; read routes return `MovieSummary`/`MovieSummaryWithCount` and never `moviedbJson`, `posterPath`, `backdropPath`, `detailsFetchedAt`, or `detailsRefreshAttemptedAt`.
- HTTP status mapping: search/search upstream failure 502 `Movie search unavailable`; add/log TMDB 404 404 `Movie not found`; other gateway failures 502 `Movie data unavailable`; invalid refresh body 400 with Zod `data.flatten()`; missing admin auth stays handled by existing middleware.
- `checked` always equals `updated + failed.length`; `deferred` counts selected stale candidates not started because the wall budget elapsed.
- Images: search poster uses `w185`, card poster uses `w342`, backdrop uses `w780`; null/undefined/empty path returns `null`, never a URL containing `undefined`/`null`.

## Test cases

1. **Migration fixture test (disposable Postgres):** run the fixture on `postgres:15` (the production major version; optionally also `postgres:16`), apply existing migrations, seed fixture rows (valid full details JSON; valid JSON with null poster/backdrop; wrong-type string runtime/vote_average and mixed genres; mismatched id; missing/empty title; sparse object with only matching numeric id and non-empty title; oversized id such as `99999999999999`; huge `vote_average` such as `1e400`; negative/exponent valid `vote_average` such as `-1.5e2`; null JSON; JSON array/scalar), apply the new migration, and assert valid rows (full, null images, sparse, negative/exponent vote average) get exact guarded columns and `detailsFetchedAt = updatedAt`; sparse row has title/detailsFetchedAt non-null while other columns are NULL/empty; oversized-id and huge-vote-average rows do not abort and keep expected guarded/null values with `detailsFetchedAt` null for the oversized id; null image paths are SQL NULL; wrong-type numerics become NULL without error; genres become expected names or empty array; mismatched id/missing title/null/malformed rows keep `detailsFetchedAt IS NULL`; `detailsRefreshAttemptedAt` is NULL for all rows; `moviedbJson::text` equals pre-migration text for every row and the column still exists. Fails before migration because columns/details are missing.
2. **Gateway search mapping:** with fake fetch returning full TMDB fields, `searchMovies("matrix")` sends bearer token and expected query params, returns only `MovieSearchResult` keys, maps `poster_path` to a `w185` URL or null, strips popularity/genre_ids/adult/etc, and maps missing title to `""`. Fails before because gateway does not exist.
3. **Gateway details mapping:** fake fetch returns valid details with genres, missing/extra fields, and null paths; `getMovieDetails(42)` returns normalized fields, filters non-string genre names, maps null poster/backdrop paths to null, fallback title `""`, and rejects id mismatch/nonnumeric id as `invalid_response` without retrying and logs metadata-only invalid_response.
4. **Gateway retry/timeout/error mapping:** fake fetch rejects once then succeeds -> exactly 2 calls; fetch rejects twice with retries 1 -> `unavailable` after 2 calls and 1 sleep; fetch returns 500/429 twice -> `unavailable` after 2 calls; 400/401/404 do not retry (404 -> `not_found`); schema mismatch/invalid JSON syntax -> `invalid_response` with one call and metadata log; body-read abort/TimeoutError with `retries: 1` retries once then maps to `unavailable` (two attempts, one sleep) while a JSON parse SyntaxError does not retry; missing token logs unavailable metadata and makes no fetch; logs/thrown errors for search/details contain no token, query string, or response body field. Use injected token/fetch/sleep/log so no real network.
5. **Image helper and summary mapper:** `movieImageUrl` returns null for null/undefined/empty and exact URLs for `w185`/`w342`/`w780`; `toMovieSummary`/`toMovieSummaryWithCount` strip `posterPath`/`backdropPath`/details fields/raw JSON, produce `title: ""` for null title, `genres: []` for null, ISO dates, null images, and include `_count` only in the with-count mapper.
6. **ensureMovie cache hit:** existing narrow row with non-null `detailsFetchedAt` (even older than 30 days) returns without calling gateway or updating and every Prisma lookup/update/create selects only `{ id, themoviedbId, detailsFetchedAt }`, never `moviedbJson`; fails before because old code always reads raw JSON and never has fetched timestamp.
7. **ensureMovie miss/null timestamp:** missing row fetches details and creates with all mapped fields + `detailsFetchedAt` (not changing `detailsRefreshAttemptedAt`) selecting narrow fields; existing narrow row with null `detailsFetchedAt` updates all mapped columns + timestamp selecting narrow fields; invalid tmdbId returns 400; TMDB 404 maps 404 `Movie not found`; unavailable/invalid maps 502 `Movie data unavailable`; no row created on gateway failure.
8. **ensureMovie concurrent create:** `prisma.movie.create` throws unique conflict on top-level `code: "P2002"` and on nested `cause.code: "P2002"`; a follow-up `findUnique` returns the narrow winner row; service returns that row without failing; if conflict row is absent rethrows.
9. **Search route DTO/error:** handler returns `{ results: ... }` from gateway; gateway failure returns 502 `Movie search unavailable`; missing/non-string `search` returns 400; `Cache-Control: max-age=60` remains.
10. **Add/log route wiring:** route tests mock `ensureMovie` and prisma; watch-list/lookup uses active event before `ensureMovie` (missing active event returns 500 without calling ensureMovie); movie log validates event/lock before ensureMovie; successful responses (both existing watch-list item via findUniqueOrThrow and new item via create, plus log create) map selected rows through `toMovieSummary`, assert `movieSummarySelect`, and contain no `moviedbJson`, `posterPath`, `backdropPath`, `detailsFetchedAt`, or `detailsRefreshAttemptedAt`, while exposing `poster` (sized URL or null) and `backdrop`; invalid non-positive/float `moviedbId` returns 400 for both watch-list (0,-1,1.5) and log (0,-1,1.5) without calling ensureMovie.
11. **Read route DTO projection:** unit tests for all seven routes (watch-list get/default/movies-id, events watch-list/movies, movie-viewings get, watch-lists/movies) assert each Prisma select.movie.select equals `movieSummarySelect`/`movieSummaryWithCountSelect`, responses are mapped DTOs, `poster`/`backdrop` are null or sized URLs, and no raw/internal keys appear; include a null poster/backdrop fixture and assert mapped nulls; home preview/watch-list projection tests remain green with nullable fields.
12. **refreshMoviesBatch selection/success:** mock prisma `findMany` asserts stale WHERE (null or older than 30 days), orderBy `detailsRefreshAttemptedAt` asc nulls first, `detailsFetchedAt` asc nulls first, `id` asc, and take limit; successful gateway results update all mapped columns + `detailsFetchedAt` + `detailsRefreshAttemptedAt` in one update; result `{ checked: 2, updated: 2, failed: [], deferred: 0 }`; zero candidates returns all zeros.
13. **refreshMoviesBatch failure semantics:** gateway failure updates only `detailsRefreshAttemptedAt` (best effort) and records `not_found`/`unavailable`/`invalid_response` (including an explicit invalid_response case); success fetch + failed Prisma update records `save_failed`, logs metadata-only `saveRefreshResult` entry with candidate ids/error kind and no SQL/payload/token, and leaves prior columns/timestamps unchanged; checked equals updated plus failed count; one failure does not abort other candidates; attempt-mark update failure preserves fetch failure reason and emits metadata-only log entry with operation/candidate ids/error kind and no SQL/payload/token.
14. **refreshMoviesBatch persistent-failure rotation:** simulate stale rows A (always fails), B, C with in-memory/mock selection honoring attempt timestamp ordering; after first batch sets A's attemptedAt, subsequent batch selects unattempted/older-attempted B/C before retrying A; all non-failing stale rows are processed across batches and A never starves them; orderBy includes `detailsRefreshAttemptedAt` and `id` tie-break.
15. **refreshMoviesBatch wall budget:** with injected clock/gateway, a batch whose wall budget expires returns unstarted candidates in `deferred` without gateway calls; add a mixed advancing-clock/gated case where some candidates start and complete/fail before expiry while later candidates are never fetched and count as deferred, asserting gateway call count, deferred count, and `checked = updated + failed.length`; verify `budgetMs` zero/all-deferred and mixed behavior.
16. **Refresh route validation/wiring:** `POST /api/admin/movies/refresh` default calls service with 20 when limit omitted, accepts 1..50, rejects 0/51/non-integer with 400, returns service result JSON; existing admin auth middleware path covers auth (existing authorization tests update path expectation if needed); old GET sync route file is absent.
17. **Add Movie search DTO and error UI (Cypress):** updated search fixtures use `tmdbId/poster/overview/releaseDate` and templates key lists by `movie.tmdbId`; selection still posts `{ moviedbId: 1 }` and navigates after success; a result with null poster renders no `img[src*="undefined"]`/`img[src*="null"]`; POST failure intercept 502 shows `[data-cy="add-movie-submit-error"]` with `Couldn't add this movie. Try again.` and re-enables the Add Movie button; Log Movie existing search/error/selection states stay green with updated DTO fixtures.
18. **Null image UI (Cypress):** What to Watch card with `poster: null`, `backdrop: null` renders card/title and no broken image or `img` whose `src` contains `undefined`/`null`; MovieCard (watch-list/event) with null poster renders container/title/link and no broken image; search result with null poster does the same.
19. **Admin refresh feedback (Cypress):** with mocked admin session, clicking desktop/mobile button sends POST `/api/admin/movies/refresh` with body `{}` (no GET sync call), button disabled while pending and re-enabled after; intercept responses cover up-to-date toast, success toast count, partial failure/reason-free toast message with updated/failed/deferred and refresh-again copy, and request-failure toast; existing `public-shell.cy.ts` button text/visibility assertions remain green.
20. **Regression/build gate:** existing unit suite (18 files/116 tests baseline) plus new/updated tests, `pnpm typecheck`, `pnpm lint`, `pnpm build` pass; affected Cypress specs pass against built server; no `moviedbJson` references remain in non-generated source (`src/generated` excluded); generated client dirs/deps/scripts removed.

## Verification commands

- `pnpm exec prisma validate`
- Migration fixture test using disposable Postgres 15 Docker container matching production major version (never dev/prod; optionally repeat on postgres:16):
  - `docker run --rm -d --name bos-m354-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:15`
  - Apply migrations up to the prior migration via `docker exec -i bos-m354-pg psql -U postgres -v ON_ERROR_STOP=1` (or throwaway `BOS_DATABASE_URL=postgresql://postgres:postgres@localhost:55432/postgres`), seed fixture rows including oversized id (`99999999999999`), huge `vote_average` (`1e400`), negative/exponent numeric, sparse valid, null/malformed JSON, apply new migration, run assertion SQL, confirm `moviedbJson` text unchanged, then `docker rm -f bos-m354-pg`.
- `pnpm install` after removing dependencies/scripts; ensure lockfile diff only reflects removals (including `rimraf`).
- `pnpm test`
- `pnpm typecheck`
- `pnpm lint`
- `pnpm build`
- Built-server Cypress: start the server with `AUTH_ORIGIN=http://localhost:3101/api/auth PORT=3101 node --env-file=.env .output/server/index.mjs`; because `cypress.config.ts` defaults `baseUrl` to `http://localhost:3000`, explicitly override it for each run, for example:
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/add-movie.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/log-movie.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/what-to-watch.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/watch-list-response.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/events.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/events-states.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/home.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/home-preview.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/public-shell.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/movie-refresh.cy.ts`
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/changelog.cy.ts`
  - Expected existing passing/pending baseline plus new cases green, 0 failing; specs requiring credentials skip/pend as before.
- Static cleanup checks: `test ! -d src/server/lib/moviedb && test ! -d src/features/movies/lib/moviedb`, no `moviedbJson` references under `src` excluding `src/generated`, no `predev`/`codegen` scripts or `moviedb-promise`/`openapi-typescript-codegen`/`rimraf` in `package.json`, and no stale `moviedb` ignore paths in `eslint.config.mjs` or `.prettierignore`.

## Docs and generated updates

- Prisma migration `prisma/migrations/20261231020000_add_movie_details_columns/migration.sql` and regenerated Prisma client via `pnpm prisma generate` (do not hand-edit `src/generated/prisma`).
- Append implementation follow-up note to `docs/audits/2026-12-31-movie-data-and-api-proxy-audit.md` (ticket #354 resolution, #355 next, legacy `moviedbJson` cleanup follow-up).
- No `CHANGELOG.md` entry during implementation; release stage records the user-facing fix.

## Rollback and stop points

- Back out by slice: revert gateway/search changes (Slice 1), revert schema/migration/DTO/writer/read/UI changes and restore Prisma extension (Slice 2), revert refresh route/UI/cleanup (Slice 3). The migration is additive and leaves `moviedbJson`; rolling back the app to the old revision after new rows are created can leave new rows without legacy JSON, so document that caveat in release notes.
- Stop and return to planning if migration fixture assertions fail, any API response leaks raw/internal fields, `pnpm dev`/build/test fails due removed generated clients, refresh cannot stay within the Cloud Run request budget, or a JSON schema gap would require a new product/behavior decision.
- Stop before code changes if any required plan/challenge artifact is missing or if an open behavior conflict is found beyond this spec.

## Open gaps

None. Plan decisions are settled and challenge round 3 passed; any newly discovered behavior or scope conflict must route back to `write-plan`.
