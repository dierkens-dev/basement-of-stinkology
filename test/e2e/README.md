# Playwright E2E harness

`pnpm test:e2e` runs a deterministic Playwright suite against a disposable offline stack. Cypress remains available through `pnpm e2e` until #364 retires it.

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

- Credential-bearing users: `admin@example.test` (ADMIN verified), `editor@example.test` (EDITOR verified), `viewer@example.test` (VIEWER verified), `unverified@example.test` (VIEWER unverified). They exist in Prisma and the Firebase Auth emulator.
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

- `harness.asUser(key)` creates a fresh context with `baseURL` from `.e2e/runtime.json` and that user's `storageState` for `admin | editor | viewer | unverified`.
- `harness.guest()` creates a fresh context with `baseURL` and no session for sign-in/sign-out/action-link tests.
- Open two sessions in one test for multi-user checks (for example an admin and an editor context).
- `waitForHydration(page)` waits for the Nuxt Vue app to mount before filling fields.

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
- `test/e2e/support/wiremock.ts` provides `getWiremockRequests()`, `resetWiremockJournal()`, `addWiremockStub(mapping)`, `getMailjetMessages()`, and `extractActionLink(text)`.
- Email subjects/recipients and `Messages[0].TextPart` are read from the WireMock request journal; links are app-origin `/users/profile/action?...` action links after the loopback rewrite.
- Add new stubs as single mapping objects per JSON file (WireMock rejects top-level arrays) or via `addWiremockStub()` for test-local cases.

## GCS fake (Slice 3)

- fake-gcs-server runs with a `bos-e2e-assets` bucket in memory mode.
- `test/e2e/support/gcs.ts` provides `resetBucketObjects()`, `listObjects()`, and `getObject(name)` returning status, content type, and bytes.
- Upload proof specs use the real avatar/backdrop routes and assert both the Prisma URL shape and the stored object bytes in the fake bucket.

## Stop points

- If the Auth emulator cannot complete tenant credentials, email-link, reset, or verify-email action links, stop and escalate instead of adding production test backdoors.
- If `@google-cloud/storage` cannot upload to fake-gcs-server through a loopback config seam, stop and evaluate `gcs-mimic`/`floci-gcp` before changing upload semantics.
- Do not skip tests or blanket-ignore console/hydration errors to make the suite pass.
