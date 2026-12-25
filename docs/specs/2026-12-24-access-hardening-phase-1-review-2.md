---
title: Harden API authorization and member PII for #309 phase 1 (review-fix revision 2)
status: superseded
date: 2026-12-25
Supersedes: docs/specs/2026-12-24-access-hardening-phase-1-review-1.md
Superseded by: docs/specs/2026-12-24-access-hardening-phase-1-review-3.md
---

# Harden API authorization and member PII for #309 phase 1 (review-fix revision 2)

## Source

- Ticket: [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309) phase 1 (stage:review, blocked)
- Original spec (superseded): `docs/specs/2026-12-24-access-hardening-phase-1.md`
- Current superseded review-fix spec: `docs/specs/2026-12-24-access-hardening-phase-1-review-1.md`
- Approved plan: `docs/plans/2026-12-24-access-hardening-phase-1.md`
- Review round 2 report: `docs/reports/review-change-309-access-hardening-phase-1-round-2.report.json` (blocked/escalate confidence 88; L1/L3 low fix, L2 low advisory; missing audits)
- Audit record: `docs/audits/2026-12-25-access-hardening-audits.md` (five inherited audits addressed)
- Implementation review-fix report: `docs/reports/implement-ticket-309-access-hardening-phase-1-review-1.report.json`
- Worktree: main checkout `/Users/chris/Code/Personal/basement-of-stinkology`, worktree `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`, branch `feat/309-access-hardening-phase-1`

## Change summary

Test-only review-fix revision for round 2 low findings plus audit record:

1. **L1:** add mounted visibility-refresh transition Cypress test for `/users/me/profile/upload-avatar` (verify message -> file input without navigation).
2. **L3:** tighten movie-viewing malformed-id unit tests to assert every Prisma `movieViewing` method is untouched on PATCH and DELETE, and add undefined/missing route-id 400 cases.
3. **L2 advisory:** extend layout active-event recovery Cypress test to navigate to `/` after verification and assert HomeHub shows data with no `home-error` (stale active-event error cleared).
4. **Audits:** record the five inherited audit results in `docs/audits/2026-12-25-access-hardening-audits.md`; no production code changes. Phase 2 access policy remains deferred; production signed-in release smoke remains release validation; live Letterboxd fetch is blocked by Cloudflare but archived snapshot verified content.

## Code touchpoints

- `cypress/e2e/profile-access.cy.ts`: add test `updates a mounted upload-avatar route when an unverified viewer verifies in place` (token-gated):
  - intercept `GET /api/users/me` with unverified profile; `visitInstallWithSession(unverifiedViewerSession)`; `pushClientRoute("/users/me/profile/upload-avatar")`; assert `[data-cy="profile-avatar-verify-message"]` visible and `input[type="file"]` absent.
  - intercept session with `viewerSession` (same id `viewer-1`, `emailVerified: true`); `triggerVisibilityRefresh()`; wait `@verifiedSession`; assert `input[type="file"]` exists and `profile-avatar-verify-message` absent without navigation.
- `test/unit/movie-viewings.spec.ts`:
  - After malformed id `"not-a-uuid"` on PATCH and DELETE, assert all `prisma.movieViewing` methods (`findFirst`, `updateManyAndReturn`, `deleteMany`, `update`, `delete`) were not called.
  - Add cases where `getRouterParam` returns `undefined` for PATCH and DELETE, asserting statusCode 400 and all Prisma methods untouched.
  - Keep existing atomic locked/missing/concurrent cases.
- `cypress/e2e/events-states.cy.ts`: in layout active-event recovery test, after verifying and asserting dropdown `"Stinkfest 25"`, stub `GET /api/watch-lists/movies*` with `{ results: {}, hasActiveEvent: true }`, `pushClientRoute("/")`, wait `@preview`, assert `[data-cy="home-hub"]` visible and `[data-cy="home-error"]` absent.
- `docs/audits/2026-12-25-access-hardening-audits.md`: audit record created; update if final verification results change (e.g., note targeted Cypress rerun).
- No production code/schema/migration/sign-up/phase 2 changes. A4 advisory remains unchanged.

## Data and interface shapes

No production data/interface changes. Test fixtures use existing same-id `unverifiedViewerSession`/`viewerSession` and `unverifiedProfile`; no new fixtures needed. Audit record contains aggregate counts and conclusions only; no secrets, emails, or member PII.

## Test cases

1. **L1 upload mounted transition:** token-gated Cypress on `/users/me/profile/upload-avatar` starts unverified (`verify message` visible, no file input), switches to verified `viewerSession` via visibility refresh, asserts file input appears and verify message disappears without navigation.
2. **L3 PATCH malformed/missing id:** malformed `"not-a-uuid"` and undefined `getRouterParam` both reject 400 with zero calls to `findFirst`, `updateManyAndReturn`, `deleteMany`, `update`, `delete`; existing valid/locked/missing/atomic cases remain green.
3. **L3 DELETE malformed/missing id:** malformed and undefined id reject 400 with zero calls to all Prisma `movieViewing` methods; existing concurrent/missing/locked/success cases remain green.
4. **L2 error-clear assertion:** layout recovery test after verified transition navigates to `/`, waits preview, asserts `home-hub` visible and `home-error` absent (proves active-event-error cleared).
5. **Regression suites:** `pnpm test` all unit tests green; targeted Cypress `profile-access.cy.ts`, `events-states.cy.ts`, `what-to-watch.cy.ts`, `public-shell.cy.ts` pass with temporary EDITOR token; full Cypress previously 116/116, rerun targeted and record full-suite status if run.

## Verification commands

From `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`; never print secrets. Record baseline before test edits.

1. `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`; Prettier check/write touched tests. Expected all exit 0; unit tests pass (51+).
2. Built-server token-gated Cypress on free port (e.g. 3011) with local `.env`, temporary verified EDITOR row/token deleted in trap: run `profile-access.cy.ts`, `events-states.cy.ts`, `what-to-watch.cy.ts`, `public-shell.cy.ts`; expected all pass including new tests. Optionally rerun full Cypress suite if temporary admin setup used; record results.
3. Confirm audit record matches results; no schema/migration changes.

## Docs and generated updates

- Create this revision; after challenge pass mark review-1 spec `superseded`, this revision `active`, link on #309; update audit record and implementation/review reports; no glossary/ADR/schema/migration/generated/infrastructure updates. Commit locally after tests pass; no push/PR.

## Rollback and stop points

- Rollback: delete added tests/edits; test-only, no data/code rollback. Stop and route to planning if any new test reveals production behavior defect requiring code change; otherwise keep test-only.

## Open gaps

None. Audits recorded with documented limits: live Letterboxd blocked by Cloudflare (archived snapshot verified content); production signed-in smoke remains post-deploy release validation; phase 2 access policy remains deferred; actual Pulumi project-mode migration remains #334 (backup/restore validated).
