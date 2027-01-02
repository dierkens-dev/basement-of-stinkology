---
title: Playwright parity and multi-role member flows
status: superseded
date: 2027-01-01
---

# Playwright parity and multi-role member flows

## Ticket

[Issue #364](https://github.com/dierkens-dev/basement-of-stinkology/issues/364): Port Cypress specs to Playwright and cover multi-role member flows.

- **Problem:** The browser test suite is Cypress-only, partly credential-gated, and fragmented across member flows. Open E2E issues #234 to #255 describe flows that are not covered end to end, #240 and #241 duplicate the add-to-watch-list case, and existing specs duplicate fixtures and intercepts. The deterministic Playwright harness and UX audit suite exist, but the Cypress specs and dependency remain.
- **Intended outcome:** One Playwright suite on the deterministic harness covers every existing Cypress assertion and every #234 to #255 member flow in CI with zero skips, using seeded multi-role sessions and fakes. Cypress is removed after parity.
- **Done criteria:** Playwright covers all existing Cypress specs and the #234 to #255 flows against seeded data with no skips; CI runs the full suite on pull requests and main; #234 to #255 are closed with links to covering specs or remain open with a written reason; Cypress config, specs, support files, scripts, and dependency are removed; current docs reference only Playwright.
- **Ticket metadata:** `## Source artifact` is `None`. Discovery: none.
- **Worktree:** Branch `feat/364-playwright-parity` at `.worktrees/feat/364-playwright-parity`, based on `origin/main` `aafd5caaec231b81bd5375c49ca09755f2bdbf3e`.
- **Baseline on `aafd5ca`:** `pnpm test` 43 files / 321 tests passed; `pnpm test:e2e` 44 tests passed in 1.7 minutes with 0 skipped, UX report 60 entries / 474 checks / 0 failed / 0 stale baselines.

## Scope and non-goals

**In scope:**

- Port 19 existing Cypress specs (182 `it` blocks; the ticket says 20 specs, actual tracked files are 19 `.cy.ts` specs) with assertion parity and existing `data-cy` coverage.
- Move the three pure module specs (`active-event-response.cy.ts`, `home-preview.cy.ts`, `watch-list-response.cy.ts`, 9 tests) to Vitest unit specs.
- Consolidate overlapping browser specs such as `add-movie.cy.ts`, `log-movie.cy.ts`, and `movie-dto-ui.cy.ts` where assertions are preserved.
- Extend existing Playwright specs and add focused specs for the #234 to #255 flows, including at least one two-browser-context scenario.
- Include two small server fixes agreed in grilling: duplicate invite returns a validation error without creating rows or sending email, and duplicate movie log for the same event returns an error without inserting a viewing.
- Record the #234 to #255 mapping to covering specs, close covered issues with spec links, close #239 as obsolete under invite-only access, and close #240 as a duplicate of #241.
- Delete each Cypress spec only after its replacement passes, then remove all Cypress files, config, scripts, and dependency in the final slice.
- Update current operational docs and `scripts/check-e2e-results.mjs` as test counts change.

**Non-goals:**

- No database schema or migration changes. Duplicate log is checked in the handler because `MovieViewing` has no uniqueness constraint and existing data must remain untouched.
- No UX manifest rework, check-count changes, or screenshot approach. Allow only three additive #371 touch-target baseline records in `test/e2e/ux/baselines.ts` for the new `unverifiedEditor` admin row controls; the existing 60-state / 474-check audit remains enforced with zero failed, unbaselined, or stale entries.
- No reopening of public self-service sign-up. Invite-only policy from #340 stays unchanged.
- No behavior change for duplicate watch-list add; the endpoint remains idempotent and #240 is closed as a duplicate of #241.
- No parallel Playwright workers or CI shards in this ticket. Keep the single-worker reset model and measure runtime.
- No changes to historical plans, release reports, or ADRs. Only current operational docs are updated for Cypress retirement.
- No live external service calls, dev/production data mutations, or secrets in the repository.

## Behavior and systems model

### Test layers and state

- **Vitest unit layer:** Pure transforms `buildActiveEventResponse`, `buildHomePreview`, `buildWatchListResponse`, and `loadWatchListMovies` move from Cypress module assertions to `test/unit/*.spec.ts`. This keeps fast pure checks in the existing `pnpm test` suite.
- **Playwright browser layer:** Uses the existing disposable stack from `test/e2e/global-setup.ts`: Postgres with migrations, Firebase Auth emulator tenant, WireMock for TMDB and Mailjet, fake-gcs-server, and the built Nuxt server. `resetState()` in `test/e2e/support/reset.ts` restores DB, emulator users, WireMock journal, and bucket objects before every test.
- **Sessions:** Seeded users `admin`, `editor`, `viewer`, `unverified` (unverified viewer), the new `unverifiedEditor` (unverified EDITOR), and the Prisma-only `invited` fixture live in `test/e2e/support/fixtures-data.ts`. Real sign-in through `/sign-in` provides `storageState` for the five credential users; `fixtures-data.ts`, `auth-emulator.ts`, `auth.setup.ts`, and the `harness.asUser` key union are extended for `unverifiedEditor` in Slice 2. Guest contexts drive login, invite, reset, verification, and sign-out flows. Tests open multiple contexts for cross-role visibility, and user-list assertions account for the fifth credential fixture.
- **Route interception boundary:** Real database and HTTP behavior is used for happy-path flows and persisted-state assertions. `page.route` and local stubs are allowed only for deterministic loading, error, malformed-response, install prompt, user-agent, or expected-failure states that cannot be expressed by seeded data alone. One recorded exception applies to session transitions: because `src/plugins/auth-visibility-refresh.client.ts:4-7` calls `getSession()` only when `data.value` is absent, tests that prove real verification update Prisma and the emulator through the real action link and then reload or navigate to observe the refreshed session. Existing assertions that must exercise a synthetic in-place `/api/auth/session` swap may use a narrow per-test route mock, after asserting the real server state changed; this exception is recorded in the spec and `test/e2e/README.md`. `allowBrowserMessage` requires a specific pattern and justification.
- **Diagnostics:** Every Playwright page keeps the existing network guard, console error, pageerror, unhandled rejection, and hydration warning checks. Existing expected 4xx diagnostics use narrow allowlists; no blanket console suppression.
- **Runtime enforcement:** `scripts/check-e2e-results.mjs` continues to reject skipped, flaky, or unexpected tests, enforces the exact expected test count, and validates the UX report. Each slice updates `EXPECTED_TESTS` in the same change as test additions or removals.

### Account, verification, invite, and admin behavior

- **#234 sign-in redirect:** Visiting `/events` signed out, signing in with `callbackUrl=/events`, then signing out and back in returns to `/events`.
- **#235 read-only unverified state:** The seeded unverified viewer sees the existing layout warning banner and resend button, cannot edit profile or upload an avatar, and still sees `data-cy="profile-verify-email-note"` and profile direct-route verify messages.
- **#236 verification completion:** Following the captured verification action link marks Prisma and emulator users verified; the account remains `VIEWER`, and the banner disappears.
- **#237 invitation completion:** Admin invite with the non-default `EDITOR` role creates an unverified, unregistered Prisma user and captures a Mailjet sign-in link. Completing the link through `/users/profile/action` signs the guest in, marks the email verified, keeps the assigned `EDITOR` role rather than the Prisma default `VIEWER`, and updates the admin list's registered state.
- **#238 duplicate invite:** Inviting an existing email returns a validation response, shows an inline form error, creates no second row, and sends no email. The handler catches Prisma unique-constraint errors instead of returning a 500.
- **#239 obsolete sign-up:** `/sign-up` renders invite-only copy with the sign-in link; `POST /api/auth/sign-up` returns 403 with the invite-only message and creates no Prisma or emulator user.
- **#252 invite delivery failure:** A deterministic WireMock failure stub returns 502 for Mailjet. The app creates only a Prisma row before `sendEmailInvitation` generates an OOB link without creating a Firebase user (`src/server/api/admin/users/index.post.ts:13-20`, `src/utils/email.util.ts:194-213`), so failed invite rollback removes the Prisma row and leaves zero Prisma or emulator users, shows the existing form error, and records one failed `POST /v3.1/send` attempt in WireMock's request journal with a non-2xx response and no successful delivery. The test must not assert an empty journal; it uses a new status-aware journal helper or direct admin read because `test/e2e/support/wiremock.ts:76-106` currently ignores response status.
- **#253 delete user:** Admin deletes another user from the manage-users modal; Prisma row, watch-list rows, and Firebase emulator user are removed, and the users table refreshes without the deleted row.
- **#255 manage users self-delete:** The current admin's delete control is disabled, and direct DELETE of self returns 400 without deleting the row, identity user, or session.

### Member hub, events, and watch-list behavior

- **Home and events states:** Editor/admin home hub, preview, locked indicator, loading, empty, error, retry, and role-specific links keep existing `data-cy` assertions. Events archive and detail loading, empty, error, retry, isolated Movies Watched/Watch Your List errors, child modal rendering, and unverified-to-verified recovery remain covered. Real seeded sessions, including `unverifiedEditor`, replace session-token and session-override mocks where the state is real; route mocks remain for synthetic API failures and delays, with the recorded `/api/auth/session` exception for synthetic in-place swaps.
- **#242 locked event visit:** Editor or viewer visiting the locked event sees no modify controls or links; admin sees only the unlock control needed for recovery.
- **What to Watch states:** Null poster/backdrop cards avoid broken images; loading, active-event empty, no-active-event, all-watched, show-watched toggle, retry, failed add alert, contributor avatars without email, and read-only copy for viewer and unverified editor remain covered.
- **Watch list:** Editor adds a movie and sees it in What to Watch (#241). Adding the same movie again is idempotent and leaves one row (#240 duplicate of #241). Removing the movie (#248) deletes the row and removes it from the list. Viewers never see add or remove controls.

### Movie search, logging, editing, deletion, and uploads

- **Search and modal states:** #243/#245/#246 plus the existing Add Movie, Log Movie, and Movie DTO UI specs remain covered: idle, whitespace no request, client navigation no initial request, loading, results, no-results, retry, clear-to-idle, null poster, failed Add submit inline alert, selected item, failed Log submit inline alert, viewport layout at 320/375/768/1280, Log selection preserving state, and movie card null-poster handling.
- **#243 duplicate log:** `POST /api/movies/log` rejects a second viewing of the same movie for the same event with a 409 Conflict style error and no inserted row; the Log Movie modal keeps the route open and shows `data-cy="log-movie-submit-error"`. The first log succeeds and persists.
- **#244 backdrop upload:** Existing fake-GCS upload test is extended to visit the event page and confirm the uploaded URL is used by the hero background.
- **#245 edit viewing:** Editor edits the seeded viewing time through the edit modal; DB viewing time updates and the event page reflects the change.
- **#246 delete viewing:** Editor removes the seeded viewing through the remove modal; DB row is deleted and the event page no longer shows the movie.
- **#247 lock event and multi-user visibility:** Admin locks the active event in one browser context; an editor context sees no modify controls for that event. Admin unlocks it and controls return. This is the required two-browser-context scenario.
- **#254 log movie highlight:** Logging a movie through the modal returns to the event page with the movie hash, shows the new badge/highlight target, and persists the viewing.
- **Admin refresh:** Bounded refresh success, up-to-date legacy response, partial failure with deferred count, request failure, provider-only success, and desktop/mobile entry points preserve existing copy and button state assertions.

### Role behavior (#249, #250, #251)

- Admin can manage users and modify events; editor can modify events but not manage users; viewer can modify only their own profile and avatar (including viewer avatar upload), can view watch lists/what to watch, and cannot add, log, edit, delete, lock events, upload event backdrops, or manage users.
- UI controls and direct API calls are both asserted. Existing `authorizeApiRequest` rules in `src/server/utils/authorization.server.ts` remain the source of truth.

### Tracker mapping behavior

- Each #234 to #255 issue receives a written mapping to covering spec paths or a duplicate/obsolete reason. Covered issues close only after the full Playwright suite passes; blank-body issues use #229 Bug Bash wording plus current repo behavior as evidence.

## Approach and tradeoffs

The chosen approach extends the existing deterministic Playwright harness rather than building a second runtime. Existing specs and fixtures are reused and extended; overlapping Cypress cases are consolidated into denser Playwright tests with assertion parity; pure module tests move to Vitest; and only two small server behavior fixes are included.

Tradeoffs:

- **Assertion parity over 1:1 test count:** Consolidation keeps runtime manageable and avoids duplicated setup, but tests become larger. The mapping table in this plan and review checklists keep every existing assertion traceable.
- **Real stack for flows, route mocks for states:** Real seeded sessions and Postgres prove mutation and multi-user behavior, while `page.route` keeps loading/error/malformed states deterministic. Route mocks cover only UI state branches, not mutation outcomes.
- **Two small runtime fixes:** Duplicate invite validation and duplicate log rejection are needed to cover #238 and #243 truthfully. Other mismatches (#239, #240) are handled as obsolete or duplicate rather than changing invite-only policy or idempotent watch-list behavior.
- **Single worker:** Per-test reset and shared server/DB remain deterministic. Runtime is monitored per slice; if the suite becomes unreasonably slow, optimize navigation and grouping before considering per-worker databases or sharding.
- **One ticket branch with slice checkpoints:** Follows the repo SDLC pattern. Each slice is committed and left green with `pnpm test` and `pnpm test:e2e` plus expected-count updates and Cypress spec deletions in the same checkpoint, so the branch would stay green if merged incrementally.

## Decisions

### Human decisions, grilling round 1 on 2027-01-01

- Include duplicate-log and duplicate-invite fixes; map #235/#236 to unverified/verified account behavior; close #239 as obsolete; close #240 as a duplicate of #241. Reason: lets related issues close with truthful coverage without changing invite-only policy or watch-list idempotency.
- Move the three pure logic Cypress specs to Vitest. Reason: they test modules directly and do not need a browser.
- Use assertion parity with consolidation, real seeded sessions and DB for flows, route mocks only for loading/error/edge states, one worker, and expected-count updates per slice. Reason: keeps runtime and determinism manageable while preserving assertions.

### Agent decisions

- Branch `feat/364-playwright-parity`; plan, spec, and release stem `playwright-parity`.
- Keep the ticket on one branch and PR with slice checkpoints.
- Target spec layout maps each Cypress spec to a named Playwright or Vitest file in the tables below.
- Extract a small shared Mailjet/action-link helper from `account-email.spec.ts`, a status-aware Mailjet journal helper for failed-delivery assertions, and a route-state helper for gates/errors/malformed responses; no page object framework.
- Add the `unverifiedEditor` credential fixture in Slice 2 and use real seeded sessions for unverified editor assertions; allow a narrow `/api/auth/session` route mock only as the recorded exception for synthetic in-place session swaps, while real verification tests update DB/emulator and reload or navigate. Because `test/e2e/support/db.ts:29` seeds every `TEST_USERS` entry for all tests, add three additive #371 touch-target baseline records for the new user's edit, delete, and send-verification controls in the `admin-users-admin` UX state, preserving 60 entries / 474 checks and zero stale baselines.
- No new glossary terms or ADRs; ADR 0003 remains the accepted architecture for Playwright and deterministic infrastructure.
- Close #234 to #255 after the full suite passes, with spec links and written duplicate/obsolete reasons where applicable.

## Rejected alternatives

- **Wrap Cypress instead of porting, or keep both runners:** Rejected by the ticket done criteria and because dual runners duplicate fixtures, config, and CI time.
- **Port pure logic specs into Playwright:** Rejected because Vitest already runs the unit suite and those functions need no browser or server stack.
- **Return an error on duplicate watch-list add for #240:** Rejected because `src/server/api/users/me/watch-list.post.ts` is intentionally idempotent and the UI hides the add button once the user is present; ticket text already identifies #240/#241 as duplicates.
- **Reopen public sign-up for #239:** Rejected because #340 made access invite-only and `src/server/api/auth/sign-up.post.ts` intentionally returns 403.
- **Mock sessions and API responses for all ported tests:** Rejected because the harness goal is real seeded sessions, real Prisma state, and multi-user visibility; mocks remain only for synthetic states.
- **Add a database unique constraint for duplicate movie logs:** Rejected because it requires a migration and could conflict with existing duplicate viewings; a handler check covers the app behavior without schema changes.
- **Rewrite historical plans, reports, or release docs:** Rejected; only current operational documentation and scripts are updated when Cypress is retired.

## Repo facts

- **Cypress inventory:** 19 `.cy.ts` specs under `cypress/e2e/` contain 182 `it` blocks: active-event-response (2), add-movie (11), auth-recovery (22), auth (1), changelog (3), events-states (19), events (2), faq (11), home-preview (4), home (15), install (19), log-movie (7), movie-dto-ui (13), movie-refresh (6), profile-access (6), public-shell (21), remove-movie-modal (4), watch-list-response (3), what-to-watch (13). `member-page-fixtures.ts` is shared helper code, not a spec.
- **Credential and token gating:** `cypress.config.ts:5-15` exposes admin credential and session-token flags; `cypress/support/commands.ts:14-43` uses `CYPRESS_admin_user`, `CYPRESS_admin_password`, and `BOS_TEST_SESSION_TOKEN`; `cypress/e2e/member-page-fixtures.ts:248-252`, `public-shell.cy.ts:941`, and `faq.cy.ts:422` skip without them. Playwright rejects skips.
- **Cypress lifecycle:** `package.json:8-9` maps `e2e` and `cypress` to Cypress; line 42 keeps `cypress` devDependency; line 21 is `test:e2e` with `playwright test && node scripts/check-e2e-results.mjs`.
- **Playwright harness:** `test/e2e/global-setup.ts` starts Postgres, Firebase Auth emulator, WireMock, fake-gcs-server, and the built server; `test/e2e/support/test.ts` provides `harness.asUser`, `harness.guest`, diagnostics, and network blocking; `test/e2e/support/reset.ts` resets DB/auth/WireMock/GCS state; `test/e2e/support/fixtures-data.ts:1-115` defines fixed users, events, movies, watch-list row, and viewing row, with `unverified` seeded only as an unverified VIEWER. Existing Cypress specs require an unverified EDITOR session (`cypress/e2e/events-states.cy.ts:14-15`, `cypress/e2e/what-to-watch.cy.ts:10-12`), so the Playwright fixture needs a new `unverifiedEditor` credential entry. `src/plugins/auth-visibility-refresh.client.ts:4-7` calls `getSession()` only when `data.value` is absent, which limits in-place session swaps after session data loads. `test/e2e/support/db.ts:29` seeds every `TEST_USERS` entry for every test, and `test/e2e/ux/manifest.ts:379-384` renders the `admin-users-admin` state with all users; a new unverified editor row adds edit, delete, and send-verification controls at all eight viewports, so `test/e2e/ux/baselines.ts` needs three additive #371 touch-target records keyed to the new fixture UUID.
- **Existing Playwright coverage to reuse:** `test/e2e/smoke.spec.ts` covers role landings, admin/editor/viewer API denials, and sign-out/callback redirect; `account-email.spec.ts` covers invite, password reset, and verification action links; `uploads.spec.ts` covers avatar, backdrop, and rejected media type; `movies.spec.ts` covers TMDB search/add; `watch-providers.spec.ts` covers provider states; `auth-layout.spec.ts` covers auth layouts; `test/e2e/ux/` covers 60 manifest states, 474 checks, 8 viewports, role visibility, and invariant tests.
- **Current enforcement:** `scripts/check-e2e-results.mjs:3-5` expects 44 Playwright tests, 60 UX entries, and 474 checks; lines 33-50 reject skipped, unexpected, flaky, or count-mismatched results. `.github/workflows/pull_request.yml:19-57` and `main.yml:22-61` already run `pnpm test:e2e` and upload artifacts.
- **Account behavior:** `src/pages/sign-up.vue` is invite-only; `src/server/api/auth/sign-up.post.ts:1-12` always returns 403 with the invite-only message. `src/server/api/admin/users/index.post.ts:13-15` creates a Prisma user without catching duplicate email errors; lines 17-41 roll back the Prisma row on email failure. `src/utils/email.util.ts:194-213` generates an OOB sign-in link without creating a Firebase Auth user, so failed invite creates only the Prisma row that rollback deletes. `src/server/api/admin/users/[id].delete.ts:14-16` rejects self-delete and lines 18-44 delete watch-list rows, the Prisma user, and Firebase user. `src/server/api/users/me/watch-list.post.ts:32-57` returns the existing row on duplicate add. `test/e2e/support/wiremock.ts:76-106` parses Mailjet requests from the journal without checking response status.
- **Invite/member UI:** `src/pages/admin/users/invite-user.vue:25-53` posts invite and displays form errors or fallback copy. `src/layouts/default.vue:225-249` renders the unverified warning banner and resend button; `src/pages/users/me/profile/edit.vue:75-80` guards unverified profile edit. `src/pages/admin/users.vue` disables self-delete and exposes edit/delete/send-verification controls.
- **Movie logging and events:** `src/server/api/movies/log.post.ts:35-45` creates a `MovieViewing` without a duplicate check; `prisma/schema.prisma:99-111` has no unique constraint on event/movie. `src/pages/events/[slug]/log-movie.vue:41-76` catches submit errors and shows `data-cy="log-movie-submit-error"`; lines 60-69 navigate to the event with the new movie hash. `src/pages/events/[slug].vue` gates editor/admin controls on event lock state and role.
- **Authorization:** `src/server/middleware/auth.ts` delegates API authorization to `src/server/utils/authorization.server.ts`; admin paths require verified admin, reads require verified viewer except self, profile/avatar self-service exceptions apply, and other mutations require verified editor. `src/server/api/admin/users/index.post.ts` and `movies/log.post.ts` are behind this middleware.
- **Docs and config referencing Cypress:** `README.md:54`, `test/e2e/README.md:3`, `docs/agents/release.md:11-19`, and `.agents/skills/primitive-first-ui/SKILL.md` still mention Cypress during the transition; `pnpm-workspace.yaml:5` lists `cypress` under `onlyBuiltDependencies`, `.dockerignore:8-10` contains Cypress entries, `eslint.config.mjs:27` includes `cypress/**/*.ts`, and `.gitignore:28-42` contains CypressIO ignore entries. Operational docs and configs need updating after retirement.
- **Issue intent evidence:** #234 to #255 are open with mostly blank or title-only bodies. #229 Bug Bash supplies expected clauses: sign-in redirect, unverified read-only banner, completed verification as verified Viewer, invite completion with assigned role, duplicate invite/sign-up errors, add-to-watch-list and duplicate add, locked event controls, logging a movie and duplicate log error, backdrop hero, edit/delete viewing, lock event, remove watch-list movie, admin/editor/viewer permissions, failed invite cleanup, delete user, log highlight, and manage-users self-delete prevention.

## Planning lenses

- **Lenses:** UI (pages, modals, role visibility, `data-cy` markers, install/public/auth/member flows), API (admin invite, movie log, watch-list, auth/authorization contracts and error responses), data (Postgres fixtures, per-test reset, Prisma models, no migration).
- **Reused pieces:** UI reuses existing pages/components and markers across `src/pages/`, `src/components/`, `src/layouts/default.vue`, plus `test/e2e/support/test.ts` fixtures and existing Playwright specs (`smoke`, `account-email`, `auth-layout`, `uploads`, `movies`, `watch-providers`) and the UX audit suite. API reuses existing handlers, `defineValidatedEventHandler`, `createError`, `authorizeApiRequest`, and unit tests in `test/unit/movie-routes.spec.ts`, `test/unit/admin-users.spec.ts`, and `test/unit/authorization.spec.ts`. Data reuses `test/e2e/support/fixtures-data.ts`, `db.ts`, `reset.ts`, `prisma/schema.prisma`, and existing migrations.
- **Missing shared pieces:** A shared Playwright email/action helper extracted from `account-email.spec.ts` local functions (`test/e2e/support/email.ts`, Slice 2) used by account and admin invite tests; a status-aware Mailjet journal helper for `test/e2e/support/wiremock.ts` (Slice 2) used by #252 failed-delivery assertions; a shared route-state helper for loading/error/malformed API responses (`test/e2e/support/routes.ts`, Slice 2/3) used by auth, member, and movie specs; the `unverifiedEditor` credential fixture in `fixtures-data.ts`, `auth-emulator.ts`, `auth.setup.ts`, and `harness.asUser` (Slice 2) used by unverified editor state tests in Slices 2 and 3; three additive #371 touch-target baseline records in `test/e2e/ux/baselines.ts` (Slice 2) for the new `unverifiedEditor` edit, delete, and send-verification controls in `admin-users-admin`; docs for these additions in `test/e2e/README.md`. No new UI primitive or API schema is needed.

## Cypress spec mapping

| Cypress spec                  | Target                                    | Slice | Notes                                                                             |
| ----------------------------- | ----------------------------------------- | ----- | --------------------------------------------------------------------------------- |
| `active-event-response.cy.ts` | `test/unit/active-event-response.spec.ts` | 1     | 2 pure module tests move to Vitest                                                |
| `home-preview.cy.ts`          | `test/unit/home-preview.spec.ts`          | 1     | 4 pure module tests move to Vitest                                                |
| `watch-list-response.cy.ts`   | `test/unit/watch-list-response.spec.ts`   | 1     | 3 pure module tests move to Vitest                                                |
| `public-shell.cy.ts`          | `test/e2e/public-shell.spec.ts`           | 1     | 21 browser tests; install-mode and 404 shell assertions preserved                 |
| `faq.cy.ts`                   | `test/e2e/faq.spec.ts`                    | 1     | 11 browser tests                                                                  |
| `changelog.cy.ts`             | `test/e2e/changelog.spec.ts`              | 1     | 3 browser tests                                                                   |
| `install.cy.ts`               | `test/e2e/install.spec.ts`                | 1     | 19 browser tests including manifest, icons, user agents, prompt lifecycle         |
| `auth-recovery.cy.ts`         | `test/e2e/auth-recovery.spec.ts`          | 2     | 22 browser/API tests; add #234/#239 coverage                                      |
| `auth.cy.ts`                  | `test/e2e/smoke.spec.ts` extension        | 2     | Existing sign-out/sign-in callback test plus original URL coverage                |
| `profile-access.cy.ts`        | `test/e2e/profile-access.spec.ts`         | 2     | 6 tests using seeded unverified/verified roles                                    |
| `home.cy.ts`                  | `test/e2e/home.spec.ts`                   | 3     | 15 tests with real role sessions and synthetic state mocks                        |
| `events.cy.ts`                | `test/e2e/events.spec.ts`                 | 3     | 2 tests consolidated with events-states                                           |
| `events-states.cy.ts`         | `test/e2e/events.spec.ts`                 | 3     | 19 tests consolidated; add #242 locked event check                                |
| `what-to-watch.cy.ts`         | `test/e2e/what-to-watch.spec.ts`          | 3     | 13 tests; real add/duplicate/remove flows extend this file or explicit flow tests |
| `remove-movie-modal.cy.ts`    | `test/e2e/remove-movie-modal.spec.ts`     | 3     | 4 modal close-link tests preserved                                                |
| `add-movie.cy.ts`             | `test/e2e/movie-search.spec.ts`           | 4     | 11 search-state tests consolidated                                                |
| `log-movie.cy.ts`             | `test/e2e/movie-search.spec.ts`           | 4     | 7 states consolidated; duplicate submit covered in #243 flow                      |
| `movie-dto-ui.cy.ts`          | `test/e2e/movie-search.spec.ts`           | 4     | 13 viewport/DTO/state tests consolidated                                          |
| `movie-refresh.cy.ts`         | `test/e2e/movie-refresh.spec.ts`          | 4     | 6 admin refresh state tests                                                       |

## Issue mapping

| Issue | Covering spec/flow                                             | Disposition                                                                                       |
| ----- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| #234  | `smoke.spec.ts` / `auth-recovery.spec.ts`                      | Covered; close                                                                                    |
| #235  | `profile-access.spec.ts`                                       | Covered as unverified read-only banner; close                                                     |
| #236  | `account-email.spec.ts`                                        | Covered as verification to verified VIEWER; close                                                 |
| #237  | `account-email.spec.ts`                                        | Covered as invite completion with assigned EDITOR role (not default VIEWER); close                |
| #238  | `admin-users.spec.ts`                                          | Covered by duplicate-invite fix and error assertion; close                                        |
| #239  | `auth-recovery.spec.ts`                                        | Obsolete under #340 invite-only; sign-up 403 and invite-only page asserted; close                 |
| #240  | `what-to-watch.spec.ts` / `movies.spec.ts`                     | Duplicate of #241; idempotent add asserted; close duplicate                                       |
| #241  | `what-to-watch.spec.ts`                                        | Covered add-to-watch-list visible in What to Watch; close                                         |
| #242  | `events.spec.ts`                                               | Covered locked event hides modify controls; close                                                 |
| #243  | `events.spec.ts` / `movie-search.spec.ts`                      | Covered duplicate-log rejection and inline error; close                                           |
| #244  | `uploads.spec.ts`                                              | Covered backdrop upload visible in hero; close                                                    |
| #245  | `events.spec.ts`                                               | Covered edit viewing time persists; close                                                         |
| #246  | `events.spec.ts`                                               | Covered delete viewing removes from event; close                                                  |
| #247  | `events.spec.ts`                                               | Covered two-context lock and editor controls; close                                               |
| #248  | `what-to-watch.spec.ts` / watch-list flow                      | Covered remove movie from watch list; close                                                       |
| #249  | `admin-users.spec.ts`, `role-access.spec.ts`, `events.spec.ts` | Covered admin modify events and manage users; close                                               |
| #250  | `role-access.spec.ts`, `events.spec.ts`                        | Covered editor modify events and denied admin management; close                                   |
| #251  | `role-access.spec.ts`, `profile-access.spec.ts`                | Covered viewer profile-only mutation policy; close                                                |
| #252  | `admin-users.spec.ts`                                          | Covered failed invite leaves no DB or emulator user and records one failed Mailjet attempt; close |
| #253  | `admin-users.spec.ts`                                          | Covered delete user removes DB/identity and updates UI; close                                     |
| #254  | `events.spec.ts`                                               | Covered log movie returns to highlighted event movie; close                                       |
| #255  | `admin-users.spec.ts`                                          | Covered self-delete disabled and rejected; close                                                  |

## Slices

### Slice 1: Public, static, install, and pure logic parity

- **Value:** Retire the first batch of Cypress specs and move pure module checks into the fast Vitest suite while preserving public shell, FAQ, changelog, and install coverage.
- **Scope:** Add Playwright `public-shell.spec.ts`, `faq.spec.ts`, `changelog.spec.ts`, and `install.spec.ts` covering the 54 tests in those four specs, including public shell links, signed-out 404, landing copy, no active-event/preview requests, session acquisition/refresh/switch behavior, hydration diagnostics, FAQ content/anchors/links, changelog entries/order/footer links, manifest/icons, device user-agent matching, install prompt lifecycle, installed/minimal-ui/standalone hiding, and sign-in nav install links. Add Vitest specs for `active-event-response`, `home-preview`, and `watch-list-response` (9 tests). Delete those seven Cypress specs after replacement passes; update `EXPECTED_TESTS` and `test/e2e/README.md` spec catalog.
- **Behavior and failure paths:** Preserve every existing assertion and `data-cy` marker; keep route/session simulation only where no real install prompt or device mode exists or where an existing assertion specifically tests synthetic session acquisition/switch, using the narrow recorded `/api/auth/session` exception; preserve zero console/hydration errors; fail on unexpected external network requests. The existing UX audit continues to cover layout invariants without duplicate baseline changes.
- **Acceptance criteria:** All assertions from the seven specs are mapped and pass; no Cypress spec is deleted before its replacement passes; `pnpm test`, `pnpm test:e2e`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass; expected Playwright count and UX report checks pass; docs list the new specs and helpers.
- **Verification:** Targeted `pnpm test test/unit/active-event-response.spec.ts test/unit/home-preview.spec.ts test/unit/watch-list-response.spec.ts`; `pnpm test:e2e`; `scripts/check-e2e-results.mjs`; `git diff --check`; count deleted Cypress files against mapping.
- **Docs updates:** `test/e2e/README.md` spec catalog and Vitest move note; current docs only.
- **Depends on:** None.
- **Rollback or stop:** Restore the seven Cypress specs and revert the new test files/expected count if parity or runtime fails. Stop if browser diagnostics cannot stay deterministic without broad allowlists.

### Slice 2: Account recovery, verification, and admin user management

- **Value:** Signed-in and guest account flows run through real seeded roles, invite/action links, and admin user management without credential or token skips; duplicate invite and failed invite cleanup are correct.
- **Scope:** Fix `src/server/api/admin/users/index.post.ts` to catch duplicate Prisma email errors and return a 400 form error without writes or emails; verify failed Mailjet invite rollback removes its Prisma row and leaves zero emulator users, matching the current invite path that creates no Firebase user. Add unit coverage in `test/unit/admin-users.spec.ts`, and extend `test/e2e/support/wiremock.ts` with a status-aware Mailjet journal helper for the failed-delivery assertion. Extend `test/e2e/support/fixtures-data.ts`, `auth-emulator.ts`, `auth.setup.ts`, and the `harness.asUser` key union with the `unverifiedEditor` fixture, adjust user-list assertions for five credential users, and add three additive #371 touch-target baseline records in `test/e2e/ux/baselines.ts` for the new user's edit, delete, and send-verification controls in `admin-users-admin`. Add Playwright `auth-recovery.spec.ts` (22 tests from `auth-recovery.cy.ts`, plus #234/#239 coverage), `profile-access.spec.ts` (6 tests from `profile-access.cy.ts`), `admin-users.spec.ts` (#238, #249 admin-user management portion, #252, #253, #255), and extend `account-email.spec.ts` for #236/#237 with #237 inviting the non-default `EDITOR` role and asserting the stored role remains `EDITOR`. Add shared email/action helper (`test/e2e/support/email.ts`) extracted from `account-email.spec.ts` local wait/extract functions and document it. Delete `auth-recovery.cy.ts`, `auth.cy.ts`, and `profile-access.cy.ts` after passing; update expected count and docs.
- **Behavior and failure paths:** Duplicate invite displays an inline error and leaves one user/no new email; failed Mailjet invite leaves zero Prisma and emulator users and records one failed POST attempt with a non-2xx response and no successful delivery; invited user completes link with the assigned `EDITOR` role and verified email; unverified viewer sees banner/profile guards, real verification updates DB/emulator and reload/navigation shows verified state, with any synthetic in-place session swap using the recorded narrow `/api/auth/session` route exception; sign-up shows invite-only and POST 403 creates nothing; admin deletes another user and sees table update; self-delete is disabled and rejected by API. The UX audit `admin-users-admin` state still has 60 entries / 474 checks, passes with the three additive #371 touch-target records at all eight viewports, and reports zero unbaselined or stale entries. Expected error responses use narrow diagnostics allowances only where browser network errors are unavoidable.
- **Acceptance criteria:** `unverifiedEditor` signs in through auth setup and is reset per test; duplicate-invite and failed-invite unit tests plus status-aware journal assertion pass; all mapped Playwright assertions pass with zero skips; two browser contexts are used for admin invite plus guest completion and deletion visibility; UX report stays 60 entries / 474 checks with 0 failed, 0 unbaselined, and 0 stale; expected count/docs updated; all checks pass.
- **Verification:** `pnpm test` (admin/email/auth route unit tests); `pnpm test:e2e` (includes UX audit report validation); targeted test run for `auth-recovery`, `profile-access`, `admin-users`, `account-email`, `smoke`; DB/emulator assertions and WireMock journal response status inside specs; `scripts/check-e2e-results.mjs`; typecheck/lint/build.
- **Docs updates:** `test/e2e/README.md` account helpers, five credential fixtures, session-transition exception, UX baseline note for `unverifiedEditor`, spec catalog; issue evidence notes for #234-#239, #252, #253, #255.
- **Depends on:** Slice 1 shared test conventions and baseline changes.
- **Rollback or stop:** Revert fixture extension, admin invite/journal changes, and new specs, and restore deleted Cypress specs. Stop if the failed invite path leaves an emulator user or records a successful delivery, or if the status-aware journal helper cannot observe response status without weakening production auth or adding test backdoors.

### Slice 3: Member hub, events, and What to Watch state parity

- **Value:** Member hub, event archive/detail, watch-list, What to Watch, and remove-movie modal state coverage moves to real seeded roles while preserving every loading, empty, error, retry, and multi-role assertion.
- **Scope:** Add Playwright `home.spec.ts` (15 tests), `events.spec.ts` (consolidating `events.cy.ts` and `events-states.cy.ts`, 21 tests, plus #242 locked-event check), `what-to-watch.spec.ts` (13 tests), and `remove-movie-modal.spec.ts` (4 tests). Use the `unverifiedEditor` fixture from Slice 2 for unverified editor role states. Add shared route-state helper (`test/e2e/support/routes.ts`) for delay/gate/error/malformed responses with session/role setup from the harness. Use real seeded users and real DB/API state for role and state transitions; use route mocks only for synthetic loading/error/malformed states, plus the recorded narrow `/api/auth/session` exception for synthetic in-place session swaps. Delete `home.cy.ts`, `events.cy.ts`, `events-states.cy.ts`, `what-to-watch.cy.ts`, and `remove-movie-modal.cy.ts` after replacements pass; update expected count and docs.
- **Behavior and failure paths:** Home editor/admin preview and role gating, active-event loading/error/retry, no-active-event, preview states, locked indicator, hydration; events archive/detail loading, empty, error, retry, isolated errors, child modal states, verified recovery using real action-link state with reload/navigation or the recorded session-mock exception, populated cards, null posters; What to Watch all states, read-only note for viewer and unverified editor, contributor labels without email, null images, refresh/retry; remove modal backdrops/cancel links and missing/failed data behavior. No session-token mocks or skipped role tests.
- **Acceptance criteria:** All mapped assertions and `data-cy` markers pass; unverified editor states use the seeded `unverifiedEditor` session; #242 locked-event check passes; every test resets cleanly; expected count/docs updated; all repo checks and full E2E pass.
- **Verification:** `pnpm test:e2e`; targeted `home`, `events`, `what-to-watch`, `remove-movie-modal` specs; `scripts/check-e2e-results.mjs`; `pnpm test`, typecheck, lint, build.
- **Docs updates:** `test/e2e/README.md` route helper, session-transition exception, spec catalog; issue evidence notes for #242.
- **Depends on:** Slices 1-2 shared helpers, `unverifiedEditor` fixture, and account state behavior.
- **Rollback or stop:** Restore deleted Cypress specs and remove new specs/helper changes. Stop if route-state mocking cannot avoid brittle timing or if real seeded state conflicts with existing UX baselines; do not weaken assertions.

### Slice 4: Movie search, logging, editing, watch-list mutations, and role flows

- **Value:** All remaining Cypress specs and the #234 to #255 member mutation flows run on real seeded Postgres, WireMock, fake-GCS, and multi-context sessions; duplicate logging is rejected cleanly.
- **Scope:** Add duplicate-log guard in `src/server/api/movies/log.post.ts` before creating a `MovieViewing` for an existing event/movie pair, returning an error without a row; add unit coverage in `test/unit/movie-routes.spec.ts` or a focused unit spec. Add consolidated Playwright `movie-search.spec.ts` from `add-movie.cy.ts`, `log-movie.cy.ts`, and `movie-dto-ui.cy.ts` (31 source tests consolidated), `movie-refresh.spec.ts` from `movie-refresh.cy.ts` (6 tests), and `role-access.spec.ts` for #249/#250/#251 UI and API matrix. Extend `movies.spec.ts`, `what-to-watch.spec.ts`, `events.spec.ts`, `uploads.spec.ts`, and `smoke.spec.ts` for #240/#241/#243/#244/#245/#246/#247/#248/#254, including two-context lock/unlock and log-highlight flows. Delete `add-movie.cy.ts`, `log-movie.cy.ts`, `movie-dto-ui.cy.ts`, and `movie-refresh.cy.ts` after passing; no Cypress spec files remain; update expected count and docs.
- **Behavior and failure paths:** Search/modal idle/no-request/loading/results/no-results/retry/clear/null-poster/submit-error/viewport-layout states; admin refresh success/legacy/partial/failure/provider-only/desktop/mobile; duplicate log shows inline error and does not create a second row; first log persists and highlights; editor edit/delete viewing updates DB and UI; backdrop hero reflects upload; watch-list duplicate add is idempotent; remove deletes row; admin lock hides editor modify controls across contexts; admin/editor/viewer UI and API permissions match `authorizeApiRequest`.
- **Acceptance criteria:** Both fixes have unit coverage; all remaining Cypress assertions ported and old specs deleted; #240-#251 and #254 flow coverage passes; expected count and docs updated; `pnpm test`, `pnpm test:e2e`, typecheck, lint, build pass.
- **Verification:** `pnpm test` (duplicate log handler and existing route tests); `pnpm test:e2e`; targeted `movie-search`, `movie-refresh`, `role-access`, `events`, `what-to-watch`, `uploads`, `movies` runs; DB assertions for viewing/watch-list/backdrop; multi-context lock test; `scripts/check-e2e-results.mjs`.
- **Docs updates:** `test/e2e/README.md` flow helpers, fixtures, role matrix notes; issue evidence notes for #240, #241, #243-#251, #254.
- **Depends on:** Slices 1-3 harness and spec patterns.
- **Rollback or stop:** Revert duplicate-log guard/tests and new specs, restore four Cypress specs. Stop if duplicate-log rejection conflicts with an intended multi-viewing product behavior or if role flows expose additional production defects beyond the two agreed fixes; record a new ticket or escalate instead of silently expanding scope.

### Slice 5: Retire Cypress and finalize Playwright-only workflow

- **Value:** One browser runner and one deterministic suite remain; every current doc, script, and dependency describes Playwright only; #234 to #255 are mapped and closed or explicitly retained with reason.
- **Scope:** Remove `cypress/` directory, `cypress.config.ts`, `cypress` devDependency, `e2e` and `cypress` scripts, and lockfile entries; remove `cypress` from `pnpm-workspace.yaml:5` `onlyBuiltDependencies`, Cypress entries from `.dockerignore:8-10`, `cypress/**/*.ts` from `eslint.config.mjs:27`, and CypressIO entries from `.gitignore:28-42`; verify no `tsconfig`, ESLint, or ignore config still references Cypress. Update `README.md`, `test/e2e/README.md`, `docs/agents/release.md`, and `.agents/skills/primitive-first-ui/SKILL.md` current references. Keep `pnpm test:e2e` as the canonical E2E command; confirm CI workflows run it unchanged. Finalize `EXPECTED_TESTS`, keep the three additive #371 UX baselines for `unverifiedEditor` without stale entries and UX report checks at 60/474, and prepare/close #234 to #255 with spec links and duplicate/obsolete notes. Verify full suite in CI after final changes.
- **Behavior and failure paths:** Removing Cypress must not change Playwright expected counts, UX report output, CI gate behavior, or install determinism. Any lingering Cypress import/script/config reference in current configs or docs fails static checks. Closing issue mappings before final full-suite green is not allowed.
- **Acceptance criteria:** No Cypress files, dependency, script, workspace build entry, Docker ignore entry, ESLint ignore, gitignore entry, or current doc reference remains; `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm test:e2e`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass; CI E2E job passes with exact counts, UX report 60 entries / 474 checks / 0 failed / 0 stale, and zero skips; all #234 to #255 status matches the mapping table with spec links or written reason.
- **Verification:** `pnpm install --frozen-lockfile`; `git grep -n -i cypress` outside historical docs/plans/releases/specs reports no matches; `pnpm test`; `pnpm test:e2e`; typecheck; lint; build; PR/Main E2E run and issue readback.
- **Docs updates:** Final README, test README, release contract, primitive-first skill workflow reference; issue comments with spec links.
- **Depends on:** Slices 1-4 complete with all Cypress specs deleted.
- **Rollback or stop:** Restore Cypress dependency/config/docs from prior commit if final removal blocks delivery; revert only this slice while keeping ported tests. Stop if any current doc or workflow still depends on Cypress or if any issue mapping is unverified.

## Risks and stop points

- **Suite runtime growth:** Porting 182 Cypress assertions plus issue flows can lengthen single-worker CI. Measure each slice; consolidate only with assertion parity; if runtime becomes unreasonable, optimize navigation/grouping or plan sharding rather than dropping assertions or adding skips.
- **Route mocks diverging from real behavior:** Keep `page.route` limited to loading/error/malformed UI states and the recorded narrow `/api/auth/session` exception for synthetic in-place session swaps; mutation outcomes, role gates, and action links use seeded DB/emulator/WireMock/GCS paths. Real verification tests update DB/emulator and reload or navigate before asserting the refreshed session.
- **UX baseline debt from new fixture:** Adding `unverifiedEditor` adds three admin-row touch targets at eight viewports and therefore three additive #371 baseline records. Keep manifest entries and check count unchanged, match all three records, and fail on any other unbaselined or stale UX violation rather than broadening baselines.
- **Expected-diagnostic pressure:** Expected 4xx/5xx response paths may require narrow `allowBrowserMessage` entries. Stop if tests need broad regexes or suppression; fix the error path or make response handling explicit instead.
- **Failed invite observability:** WireMock records the failed `POST /v3.1/send` attempt even when it returns 502, and `test/e2e/support/wiremock.ts:76-106` currently ignores response status. Use a status-aware helper and assert the failed attempt plus zero Prisma/emulator users. Stop if the emulator or journal cannot show that result without weakening production auth or adding test-only server behavior.
- **Duplicate-log behavior change:** Confirm the handler guard returns an inline error and no row while preserving valid first log and edit/delete flows. If product intent allows multiple viewings of the same movie per event, stop and escalate before changing behavior; the issue mapping and fix would need revision.
- **Issue interpretation:** #234 to #255 bodies are sparse; use #229 Bug Bash clauses and current repo behavior. If a flow contradicts the agreed mapping, record the ambiguity on the issue and ask rather than silently changing behavior.
- **Cypress removal timing:** Do not delete Cypress config, dependency, or current docs until all 19 Cypress specs have passing Playwright/Vitest replacements and the final slice is validated. Keep historical docs intact.

## Open questions

None. Grilling round 1 on 2027-01-01 settled product fixes, #239/#240 dispositions, pure-logic runner choice, and assertion-parity/consolidation approach.
