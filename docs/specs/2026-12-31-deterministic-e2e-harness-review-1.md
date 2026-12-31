---
title: Deterministic multi-role Playwright E2E harness review 1
status: active
date: 2026-12-31
Supersedes: docs/specs/2026-12-31-deterministic-e2e-harness.md
---

# Deterministic multi-role Playwright E2E harness review 1

## Source

- Ticket: [#361](https://github.com/dierkens-dev/basement-of-stinkology/issues/361)
- Plan: `docs/plans/2026-12-31-deterministic-e2e-harness.md` (`active`)
- Review: `docs/reports/review-change-361-deterministic-e2e-harness-round-1.report.json` (partial/revise, confidence 90)
- Original spec superseded: `docs/specs/2026-12-31-deterministic-e2e-harness.md`

## Review fixes

Mechanical fixes for accepted review findings, keeping approved plan behavior:

- **S1 GCS ADC:** `createAssetStorage()` passes a `PassThroughClient` `authClient` for the loopback emulator so uploads make no ADC/token requests; `global-setup` strips `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_*`, `GCE_METADATA_HOST`, and `CLOUDSDK_*` from server env and sets an isolated `HOME` under `.e2e/home`. Add unit assertion for pass-through client; E2E uploads must pass with isolated HOME.
- **B1/A4 hydration allowlist:** compute watch-list `isNewId` on mount/hash watch in `src/pages/users/me/watch-list.vue` so SSR and client match; remove the movie test allowlist so movie add runs with zero diagnostics.
- **B2/A5 email-link guard:** key the `useState` guard by current `oobCode` so a new link works in the same SPA session; duplicate completion for the same consumed code remains guarded.
- **B7/A2/T1 fixture API:** keep `harness` (`asUser`/`guest`) and add auto `resetAuto` and auto `trackedPages` diagnostics plus a guarded built-in `page` fixture so reset, network guard, and diagnostics run for any spec importing `./support/test`; broaden `extractActionLink()` to match `/users/profile/action` or `/password-update`.
- **B10/T7 verification:** run built-server non-loopback startup refusal and production-default checks where possible, plus full unit/typecheck/lint/build/E2E/Cypress checks; CI run remains release-stage evidence.
- **B4/A8/T4 TMDB matcher:** add WireMock `queryParameters.query.contains: "matrix"` and assert journal URL contains `query=matrix`.
- **B5/A6/S2 secret:** generate `BOS_SESSION_STORAGE_SECRET` with `randomBytes(32).toString("hex")` per setup run.
- **B6/A1/T5 IPv6/uppercase link rewrite:** compare source host to `new URL(emulator.url).host`; add email unit tests for `[::1]:9099` and `LOCALHOST:9099`.
- **B8/T6 teardown:** SIGTERM detached child, wait up to 5s, escalate to SIGKILL, wait, close fd.
- **B9 readiness:** `waitForHttp` uses `AbortSignal.timeout(5000)` and predicate; server readiness requires 200 on `/api/auth/providers`.
- **A3/T3 WireMock reset:** reset mappings to startup files via `POST /__admin/mappings/reset` before clearing journal in `resetWiremockJournal()`.
- **A7 report artifact:** add Playwright HTML reporter `outputFolder: "playwright-report"`.
- **T2 advisory:** remove movie allowlist; remaining 401 allowlist stays justified and narrow.

## Test and verification updates

- Unit tests: add email `[::1]`/uppercase rewrite tests and storage pass-through assertion; expect 176 unit tests.
- E2E: same 12 tests; movies test must pass without hydration allowlist; uploads must pass with isolated HOME/no ADC.
- Verification: `pnpm test` (26 files / 176 tests), `pnpm test:e2e` (12 pass, 0 skipped, HTML+JSON reports), `pnpm typecheck`, `pnpm lint`, `pnpm build`, Cypress public-shell smoke, non-loopback built-server startup refusal, and clean teardown.
- Docs: update `test/e2e/README.md` for auto fixture/diagnostics and no movie allowlist; report remaining CI E2E run for release validation.
- Rollback/stop: same as original spec; stop if any seam override can start non-loopback or uploads need real Google credentials.

## Open gaps

- `pg` pool test DB helper versus PrismaClient remains an accepted implementation tradeoff (review advisory B3) due Playwright CJS `import.meta` incompatibility; schema/migrations remain Prisma-owned.
- CI E2E workflow execution remains to be observed in release/PR validation.
