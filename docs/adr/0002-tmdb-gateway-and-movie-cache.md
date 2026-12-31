# 0002 TMDB gateway and typed movie cache

Status: accepted
Date: 2026-12-31

## Context

Movie data is currently stored as the raw TMDB `movieDetails` payload in `Movie.moviedbJson` and projected at query time through Prisma result extensions. The server imports a manually maintained generated client while `predev` regenerates a second unused generated client from the live TMDB OpenAPI URL. Add and log routes duplicate detail fetches, several API routes return full raw rows, and the admin Refresh Movie Json button runs an unbounded GET sync over every movie.

The app needs a safer base for watch providers and other TMDB-backed features. Ticket #354 covers replacing this cache and sync path. The audit is `docs/audits/2026-12-31-movie-data-and-api-proxy-audit.md`.

## Decision

Use a small server-only TMDB gateway written with `fetch` and Zod for the endpoints the app uses, replacing both generated clients and the codegen/predev flow. Store the movie fields the app uses as explicit `Movie` columns (`title`, `overview`, `tagline`, `releaseDate`, `runtime`, `posterPath`, `backdropPath`, `voteAverage`, `genres`, `detailsFetchedAt`) with a new migration that backfills from `moviedbJson`. Keep the legacy `moviedbJson` column in place but unused for this release so the old production revision remains compatible during the rolling migration; a later cleanup can drop it. Serve explicit app DTOs and null-safe image URLs.

Replace the admin GET sync with a bounded `POST /api/admin/movies/refresh` batch that refreshes missing or stale movies (30-day staleness, default 20, max 50, bounded concurrency), returns counts, failed TMDB IDs, and a deferred count, and shows loading and toast feedback. Gateway requests time out at 8 seconds with at most one retry, and each batch has a 120-second wall-time budget so it stays below Cloud Run's default request timeout. Batch selection orders by `detailsRefreshAttemptedAt` (nulls first), then `detailsFetchedAt` (nulls first), then `id`, so persistently failing rows rotate behind unattempted or older-attempted stale rows instead of starving them. Pages serve cached data only in this ticket; an existing movie with a non-null `detailsFetchedAt` is returned without a TMDB call on add or log even when stale, rows with null `detailsFetchedAt` fetch and fill on add or log, and stale rows refresh only through the admin batch. Automatic refresh on page render is deferred.

Chris confirmed these three decisions in planning grilling round 1 on 2026-12-31. The timeout, retry, and batch wall-time bounds are agent implementation details that enforce the accepted bounded refresh decision.

## Consequences

- Adding TMDB data later uses a typed gateway method, DTO, and cache policy instead of extending a raw blob.
- Existing `Movie` data is backfilled in the migration. Columns are guarded from any JSON object payload; `detailsFetchedAt` is set from `updatedAt` only when `moviedbJson` is an object with a numeric `id` matching `themoviedbId` and a non-empty string `title` (sparse objects with those two fields count as valid). Rows with missing, non-object, or malformed JSON, mismatched/non-numeric id, or missing/empty title keep `detailsFetchedAt` null and are filled by add/log or an admin batch; valid sparse rows keep null/empty missing columns and wait for the 30-day admin batch policy.
- `detailsRefreshAttemptedAt` records attempt time on success or fetch failure so failed rows move behind other stale rows across batches; successful updates set all mapped detail fields, `detailsFetchedAt`, and `detailsRefreshAttemptedAt` together, while a persistence failure leaves the prior row values unchanged.
- The schema change is additive during rollout and the old revision can still read `moviedbJson`. New rows created by the new revision no longer populate `moviedbJson`, so rolling back to the old revision after new movies are added can leave those rows blank until the new revision is restored or the old sync repopulates them.
- Dropping `Movie.moviedbJson`, shared search component extraction, watch provider caching (#355), and automatic TTL refresh on read are separate follow-ups.
- The app no longer needs `moviedb-promise`, `openapi-typescript-codegen`, the normalize script, or network codegen during `pnpm dev`.
