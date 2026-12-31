# ADR 0003: Deterministic E2E test infrastructure

**Status:** accepted

**Date:** 2026-12-31

## Context

Browser tests depended on unset `CYPRESS_admin_user` / `CYPRESS_admin_password` values or a hand-generated `BOS_TEST_SESSION_TOKEN`, so signed-in specs skipped or went pending. They also ran against shared databases and live external services, and no browser suite ran in CI. Manual QA was needed for layout-only fixes such as #347 because no deterministic signed-in flow could run automatically. The project now wants multi-role end-to-end coverage and automated UX checks.

## Decision

Move the browser suite to Playwright and run it against a disposable, offline stack:

- Playwright drives the built app and caches one `storageState` per seeded user, with real sign-in through `/sign-in` and NextAuth credentials.
- Testcontainers manages pinned Docker containers for Postgres, WireMock, and fake-gcs-server.
- Firebase Auth emulator provides real credential, email-link, and action-code behavior for seeded users and tenants.
- WireMock fakes TMDB and Mailjet at the HTTP boundary, with request journaling and fault stubs.
- fake-gcs-server emulates Cloud Storage uploads through the real `@google-cloud/storage` client.
- Server configuration seams point at loopback test endpoints, keep production defaults when env is unset, and reject non-loopback overrides; seam resolvers have unit tests for all three states and production config does not set test variables. A loopback-only email link rewrite maps emulator `/emulator/action` links to the existing `/users/profile/action` route while leaving production links unchanged.
- Shared browser fixtures block/fulfill non-loopback network requests and fail tests on unexpected console errors, page errors, or hydration warnings.
- Fixtures use fixed UUIDs and reset database, auth, journal, and GCS state before each test. Credential-bearing users are seeded in both Prisma and emulator for real sign-in; the invited fixture is Prisma-only (no Firebase account, `isRegistered: false`) matching app behavior.
- CI runs the harness in a required `E2E` job on pull requests and main, and `Deploy Development` depends on it.

## Consequences

- Tests exercise real Prisma migrations, NextAuth auth, HTTP payloads, email action links, and GCS upload behavior without live services or production data.
- Local and CI runs need Docker, Playwright Chromium, and `firebase-tools`; the Auth-only emulator needs no Java. Runs are slower than module mocks but deterministic and offline.
- Cypress remains during the port and is retired in #364.
- Firebase Auth emulator limitations for tenant/email-link/reset/verification action-code flows and fake-gcs-server upload compatibility are stop points to validate early; if either fails, revisit the tool choice rather than adding production test backdoors.
- The harness starts with one Playwright worker and per-test reset; parallelization is deferred until the UX audit suite needs it.
