# Playwright E2E harness

`pnpm test:e2e` runs the deterministic Playwright suite against a disposable offline stack. Playwright is the only browser test runner.

## Prerequisites

- Node from `.nvmrc` (24.24.0).
- Docker running for Testcontainers Postgres, WireMock, and fake-gcs-server.
- Playwright Chromium: `pnpm exec playwright install chromium` (CI installs with `--with-deps`).
- `firebase-tools` is installed by `pnpm install`; the Auth-only emulator runs in Node and does not need Java.

## Commands

- `pnpm test:e2e` builds Nuxt, starts the harness, runs all Playwright tests, then runs `scripts/check-e2e-results.mjs` to require the exact expected test count and zero skipped, flaky, or unexpected tests.
- `E2E_SKIP_BUILD=1 pnpm test:e2e` reuses an existing `.output` build for faster local iteration.
- Reports and logs: `.e2e/results.json`, `.e2e/logs/server.log`, `.e2e/logs/firebase.log`, and Playwright artifacts under `test-results/` and `playwright-report/` on failure.
- Teardown removes `.e2e/auth`, `.e2e/runtime.json`, and `.e2e/firebase.json` and keeps logs/results for diagnosis. Partial setup failures run the same cleanup.

Update `EXPECTED_TESTS` in `scripts/check-e2e-results.mjs` in the same change whenever a Playwright test is added or removed.

## Fixtures and reset

`test/e2e/support/fixtures-data.ts` defines fixed UUIDs, emails, password `E2e-Password-123!`, events, movies, watch-list rows, and viewing rows. Before each test `resetState()` truncates and reseeds Postgres fixtures, recreates credential-bearing Auth emulator users, clears the WireMock request journal, and deletes fake-GCS objects.

- Credential-bearing users: `admin@example.test` (ADMIN verified), `editor@example.test` (EDITOR verified), `viewer@example.test` (VIEWER verified), `unverified@example.test` (VIEWER unverified), `unverified-editor@example.test` (EDITOR unverified). They exist in Prisma and the Firebase Auth emulator.
- `invited@example.test` is Prisma-only with no Firebase Auth account and reports `isRegistered: false`; it cannot sign in until an invite is accepted.
- Active event: `stinkfest-25` (id `99999999-9999-4999-8999-999999999991`). Locked event: `stinkfest-24`. Archive: `stinkfest-23`.
- `The Matrix` (TMDB 101) and `Heat` (TMDB 102) are seeded; viewer's watch list contains Heat for the active event. Adding a movie in specs uses fake TMDB id 103.

## Sessions and multi-user flows

`test/e2e/auth.setup.ts` signs each credential-bearing user in through the real `/sign-in` form and saves one `storageState` file per user under `.e2e/auth/`.

Import `test` and `expect` from `./support/test`. Every test gets automatic state reset, network blocking, and browser diagnostics. Use `harness` for seeded users or guests:

```ts
import { expect, test, waitForHydration } from "./support/test";

test("example", async ({ harness }) => {
  const { page } = await harness.asUser("editor");
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(0);
});
```

- `harness.asUser(key)` creates a fresh context with `baseURL` from `.e2e/runtime.json` and that user's `storageState` for `admin | editor | viewer | unverified | unverifiedEditor`.
- `harness.guest()` creates a fresh context with `baseURL` and no session for sign-in/sign-out/action-link tests.
- Open two sessions in one test for multi-user checks (for example an admin and an editor context).
- `waitForHydration(page)` waits for the Nuxt Vue app to mount before filling fields.
- Synthetic `/api/auth/session` route mocks are limited to the documented tests that need browser-only session responses. Verification-transition tests must complete the real verification action link and assert Prisma plus emulator `emailVerified: true` before refreshing or mocking a session. Synthetic mock identities (`home-e2e-editor`, `test-editor`, `test-editor-b`) are not database fixtures; use full `{ user, expires }` payloads via `support/session.ts` and trigger `visibilitychange` only after initial hydration/load through the shared helpers. Guest session-switch tests mock active-event/preview/watch-list routes explicitly.

## Browser diagnostics and network

The shared fixture wires every created page, including the built-in `page` fixture, with:

- Console error capture, hydration warning capture (`/hydration/i`), `pageerror` capture, and unhandled rejection reporting. Any unexpected message fails the test during fixture teardown.
- A network guard: loopback requests continue; `analytics.dierkens.dev` and `embed.music.apple.com` are fulfilled locally; `image.tmdb.org` and `storage.googleapis.com` images are fulfilled with a local 1x1 PNG; any other external request is aborted and fails diagnostics.

To allow one expected browser message, use the helper with a non-empty justification. The round-trip is JSON-serialized into the test annotation so justification is required:

```ts
import { allowBrowserMessage } from "./support/test";

allowBrowserMessage(
  testInfo,
  /Failed to load resource: the server responded with a status of 401/i,
  "Expected 401 from rejected old-password sign-in",
);
```

The helper throws when the justification is blank. Add the smallest regex that matches only the expected message.

## Flow helpers

- `test/e2e/support/email.ts` exports `waitForMailjetMessage(to, { status? })`, which polls `getMailjetMessages()` for Mailjet requests matching recipient and optional response status. The timeout error reads `No Mailjet message for <to>`, plus `with status <status>` when a status is provided. `getMailjetMessages()` now includes the WireMock response status so failed-invite tests can assert the 502 attempt without requiring an empty journal.
- `test/e2e/support/routes.ts` exports `createGate()`, `trackRequests(page, predicate)`, `mockJsonRoute(page, matcher, options)`, and `fulfillJson(route, status, body)` for deterministic loading, error, malformed-response, and request-count assertions.
- `test/e2e/support/session.ts` exports the synthetic session payloads (`editorSessionPayload`, `editorBSessionPayload`, `adminSessionPayload`, `unverifiedEditorSessionPayload`), `triggerVisibilityRefresh`, `waitForSessionResponse`, `refreshSessionOnVisibility`, `pushClientRoute`, and `verifyUserEmail`. Visibility refresh tests dispatch `visibilitychange` only and wait for the app's real `/api/auth/session` response under route mocks; no test fetches the session itself or writes Nuxt payload auth state.
- `test/e2e/support/data.ts` exports `clearActiveEventRows`, `insertMovie`, `captureConsole`, `getConsoleMessages`, and `assertNoHydrationOrConsoleErrors` for active-event row cleanup, deterministic movie seeds, and console capture.
- Route-mock bodies with media must use absolute guard-allowed URLs (`https://image.tmdb.org/t/p/...` or `https://storage.googleapis.com/...`) or derive from seeded DTO rows; relative `/m.jpg` or `/p.jpg` paths 404 locally.

## Spec catalog

- `smoke.spec.ts`: admin/editor/viewer role smoke, sign-out/callback redirect, and protected-URL redirect.
- `auth-layout.spec.ts`, `auth-recovery.spec.ts`, `profile-access.spec.ts`, `admin-users.spec.ts`, `account-email.spec.ts`: auth layouts, recovery endpoints, unverified/verified profile controls, admin user management, invite/reset/verification emails.
- `public-shell.spec.ts`, `faq.spec.ts`, `changelog.spec.ts`, `install.spec.ts`: public shell, static content, release notes, install/PWA behavior.
- `home.spec.ts`, `events.spec.ts`, `what-to-watch.spec.ts`, `remove-movie-modal.spec.ts`: hub, event archive/detail/mutations, watch list, What to Watch, remove modals.
- `movie-search.spec.ts`, `movie-refresh.spec.ts`, `movies.spec.ts`, `uploads.spec.ts`, `role-access.spec.ts`: search/modal states, admin refresh, TMDB add flow, uploads, role matrix.
- `watch-providers.spec.ts`, UX `ux-*.spec.ts`, and Vitest unit/component specs.

## Adding a spec

1. Add `test/e2e/<name>.spec.ts` importing `test`, `expect`, and `waitForHydration` from `./support/test`.
2. Use fixture users through `harness.asUser()`/`harness.guest()` and seed data from `fixtures-data.ts`; do not depend on test execution order.
3. Assert durable state with `getDb()` (Postgres `pg` pool), WireMock helpers, or fake-GCS helpers, and let the shared diagnostics fixture assert zero unexpected messages.
4. Update `EXPECTED_TESTS` in `scripts/check-e2e-results.mjs`.

## Server seams and loopback guards

Test-only env overrides are accepted only for loopback hosts; a non-loopback value fails server startup via `src/server/plugins/validate-test-env.ts`.

- `FIREBASE_AUTH_EMULATOR_HOST` (`host:port`) connects the web SDK with `connectAuthEmulator`, initializes firebase-admin against the emulator, and enables the loopback `/emulator/action` to `/users/profile/action` rewrite in `email.util.ts`. Unset keeps production Firebase init and `/__/auth/action` rewrite.
- `BOS_TMDB_BASE_URL` points `createTmdbGateway` at WireMock; unset keeps `https://api.themoviedb.org/3`.
- `BOS_MAILJET_API_URL` points Mailjet sends at WireMock; unset keeps `https://api.mailjet.com/v3.1/send`.
- `STORAGE_EMULATOR_HOST` points `createAssetStorage()` at fake-gcs-server; unset keeps the production `Storage()` client.

## WireMock fakes (Slice 2)

- Mappings live in `test/e2e/wiremock/mappings/`: TMDB search returns fake movie 103, TMDB movie 103 returns detail fields; Mailjet `POST /v3.1/send` returns a success payload.
- `test/e2e/support/wiremock.ts` provides `getWiremockRequests()`, `resetWiremockJournal()`, `addWiremockStub(mapping)`, `getMailjetMessages()` (including response `status`), and `extractActionLink(text)`.
- Email subjects/recipients and `Messages[0].TextPart` are read from the WireMock request journal; links are app-origin `/users/profile/action?...` action links after the loopback rewrite.
- Add new stubs as single mapping objects per JSON file (WireMock rejects top-level arrays) or via `addWiremockStub()` for test-local cases.

## GCS fake (Slice 3)

- fake-gcs-server runs with a `bos-e2e-assets` bucket in memory mode.
- `test/e2e/support/gcs.ts` provides `resetBucketObjects()`, `listObjects()`, and `getObject(name)` returning status, content type, and bytes.
- Upload proof specs use the real avatar/backdrop routes and assert both the Prisma URL shape and the stored object bytes in the fake bucket.

## UX invariant audit suite

`test/e2e/ux/` contains the deterministic responsive and UX invariant audit. `test/e2e/ux/manifest.ts` defines 60 states across public guest routes, signed-in member routes, admin routes, modal routes, search results, and interaction states for `guest`, `viewer`, `editor`, `admin`, and `unverified` roles. Every state runs at the 8 configured viewports: `320x568`, `360x640`, `375x812`, `375x667`, `768x1024`, `1024x768`, `1099x800`, and `1280x800` (state-specific viewport overrides exist for the public mobile menu, signed-in drawer, and desktop avatar menu). The suite runs in the same `pnpm test:e2e` command and adds 8 viewport tests, 5 role-visibility tests, and 10 invariant/integration tests; `scripts/check-e2e-results.mjs` requires 221 passed tests, 0 skipped, 60 manifest entries, and 474 checks.

### Manifest and setup rules

Each manifest entry declares a stable id, full path including fixed fixture query ids for modal routes, explicit role, slice, optional viewport list, setup interaction, expected document status, required visible content/text, and optional scoped expected diagnostic. Modal entries declare `closeTo` and require `.modal-box` plus expected heading/form/result content; empty dialog shells fail `route-load`. Setup mapping:

- `open-public-menu`: click `[data-cy="public-nav-menu"]`, wait for `[data-cy="public-mobile-menu"][open]`.
- `open-drawer`: click `[data-cy="main-nav-drawer"]`, wait for checked toggle and visible `.drawer-side`.
- `open-avatar-menu`: click `[data-cy="avatar-menu-trigger"]`, wait for `[data-cy="avatar-menu"]`.
- `search-results`: wait for `input[name="search"]`, fill `matrix`, then required content waits for the mapped `Fake Search Movie` result.
- `reveal-card-actions`: on touch contexts collect hidden hover-only evidence before focusing the first `[data-ux-card][tabindex="0"]`; then focus reveals actions.
- `scroll-to-bottom`: scroll to maximum and wait for bottom offset.
- `watch-list-hash`: no click; navigation forces a full document load for hash paths via `navigateEntry` (`about:blank` then destination) so response status is available.

Runner order: navigate and check status -> hydration -> hidden hover check -> setup -> required content -> visible images -> page invariants -> dialog invariants (modal) -> diagnostics/assets -> report check. Wrong status, null response, or missing required content records `route-load` and skips geometry/dialog checks for that entry.

### Invariants and tolerances

- Page horizontal overflow: `documentElement.scrollWidth > innerWidth + 1`; contributors outside declared horizontal scroll containers are reported by target.
- Container bounds: modal descendants stay horizontally inside `.modal-box`; list rows and all visible row descendants stay horizontally inside the list; `[data-ux-card]` descendants stay inside card bounds on both axes. 1px tolerance.
- Viewport bounds and fixed controls, header clearance after scrolling to top (`[data-ux-fixed-header]` vs first visible child of `[data-ux-main-content]`), drawer panel and sign-out reachability after scrolling the drawer (interactive elements inside the open drawer check horizontal bounds only while the vertical fixed-edge check is skipped for drawer-scroll content), fixed-action clearance at maximum scroll (self-marked controls or descendants), nested horizontal scroll (declared `data-ux-scroll="horizontal"` exempt; evidence includes `inModal` for modal scope), 44x44 touch targets (input labels measured as wrapper; inline anchors inside `p`/`footer` exempt, inline anchors in `nav`/plain `div` not exempt), visible image load, same-origin subresource failures, and browser diagnostics. When an open dialog exists, modal-scoped checks use dialog descendants only; fixed-action clearance is skipped entirely and header/images/page overflow still apply.
- Unit and synthetic tests live in `test/unit/ux-*.spec.ts`, `test/unit/focusable.spec.ts`, and `test/e2e/ux-invariants.spec.ts`; they cover shared focusable selector/predicate (`modal-backdrop`, display/visibility, zero-size rects), target descriptor formatting/escaping/duplicates, geometry helpers, baseline matching/stale failure, exact entry-scoped 404 diagnostic handling, simulated #347/#359 overflow, drawer horizontal bounds with skipped vertical fixed-edge check, touch-target/exemption rules, hidden hover-only controls, fixed-action self-markers/exclusions/modal skip, scrolled header clearance, offscreen images, hash navigation, and negative route-load/modal states.

### Test markers

Additive layout/test markers used by the UX audit (see `docs/agents/ui-guidelines.md` for the primitive contract):

- `data-ux-card`: movie card root for card containment and new-badge checks.
- `data-ux-scroll="horizontal"`: intentional horizontal scroller; descendants are exempt from page/nested horizontal overflow checks, but touch-target checks still apply.
- `data-ux-fixed-actions`: fixed action control or container; fixed-action clearance checks overlap at maximum scroll.
- `data-ux-hover-only`: card action container hidden until hover/focus; touch layouts must expose it.
- `data-ux-fixed-header`: fixed signed-in navbar; compared with main content top.
- `data-ux-main-content`: layout content wrapper whose first visible child is compared with the fixed header.
- Stable `data-cy` markers remain baseline target identities, including `movie-new-badge`, `event-stats-<slug>`, `avatar-upload-input`, `backdrop-upload-input`, and per-user admin row markers `admin-user-edit-<id>`, `admin-user-delete-<id>`, `admin-user-send-verification-<id>`. Do not use Vue-generated `useId` values or positional row selectors as baseline targets.

### Baselines and linked fixes

`test/e2e/ux/baselines.ts` holds explicit known-debt records. Each record has a unique id, exact manifest entry id, non-empty viewport list, invariant id, exact target descriptor, positive issue number, matching GitHub issue URL, and reason. Matching is exact; wildcards are literal. An unmatched violation fails its viewport test; a baseline matching no violation is reported in `baselines.stale` and fails the post-check. Current debt is limited to #359 (watch-list new badge) and the four linked audit tickets created with this suite (fixed-action overlap, standalone touch targets, movie-card hover/32px controls, event stats nested scroll). The `unverifiedEditor` fixture adds three additive #371 touch-target records for its admin-row edit/delete/send-verification controls at all eight viewports; keep those exact records and do not add unrelated baselines. When a linked fix lands, remove its baseline records so the post-check passes. Do not add baselines for dialog focus/Escape or unrelated new violations.

### Report artifact

Each UX test writes a JSON part to `.e2e/ux-parts/`; the custom Playwright reporter merges parts with baselines into `.e2e/ux-report.json` and removes parts after a successful write. The report has `schemaVersion: 1`, `suite: "ux-audit"`, `startedAt`, `durationMs`, `viewports`, `manifestEntries: 60`, `checksRun: 474`, `violations` (each with baseline id/issue when matched), `baselines: { matched, stale }`, and `summary: { passed, baselined, failed }`. It contains no cookies, session tokens, passwords, or secrets. The report is absent if global setup fails before tests/reporter run. CI uploads it as `ux-audit-report` with `if: always()` and retains the existing failure artifact upload.

### Validation and manual QA boundary

Run `pnpm test:e2e` to produce and verify the report. The UX suite replaces manual responsive checks for covered manifest routes, modals, roles, viewports, touch targets, fixed actions, and diagnostics. Remaining manual checks are real-device spot checks (for example one passing route on a physical phone), PWA install behavior, and subjective design review. When adding routes, modals, roles, or viewports, update `test/e2e/ux/manifest.ts`, `EXPECTED_UX_ENTRIES`, `EXPECTED_UX_CHECKS`, and `EXPECTED_TESTS` in `scripts/check-e2e-results.mjs`, and add/update docs here. Screenshot baselines are intentionally not part of #363.

## Stop points

- If the Auth emulator cannot complete tenant credentials, email-link, reset, or verify-email action links, stop and escalate instead of adding production test backdoors.
- If `@google-cloud/storage` cannot upload to fake-gcs-server through a loopback config seam, stop and evaluate `gcs-mimic`/`floci-gcp` before changing upload semantics.
- Do not skip tests or blanket-ignore console/hydration errors to make the suite pass.
