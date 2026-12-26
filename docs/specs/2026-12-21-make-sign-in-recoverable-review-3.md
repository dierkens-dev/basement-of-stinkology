---
title: Make sign-in recoverable (review fix revision 3)
status: superseded
date: 2026-12-21
Supersedes: docs/specs/2026-12-21-make-sign-in-recoverable-review-2.md
---

# Make sign-in recoverable (review fix revision 3)

## Source

- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- Plan: `docs/plans/2026-12-21-make-sign-in-recoverable.md` (active, amended)
- Superseded active spec: `docs/specs/2026-12-21-make-sign-in-recoverable-review-2.md`
- Review round 3 report: `docs/reports/review-change-300-make-sign-in-recoverable-round-3.report.json`

## Change summary

Mechanical review-round-3 test and documentation fixes (A_r3_1, A_r3_2, T_r3_1, T_r3_2, T_r3_3). No behavior changes beyond adding a test-only hydration marker attribute.

## Code touchpoints

1. `src/server/utils/user-lookup.util.ts`:
   - Add comment above `findUserByEmailWith`: callers must pass `normalizeEmail(email)` (trim + lowercase); SQL keeps `LOWER("email") = LOWER(${email})`. Do not remove LOWER.

2. `src/pages/sign-in.vue`, `src/pages/sign-in-with-email.vue`, and `src/pages/password-reset.vue`:
   - Add `const isHydrated = ref(false);`.
   - In `sign-in-with-email.vue` add a dedicated `onMounted(() => { isHydrated.value = true; })` (do not rely on existing completion onMounted which returns early when !linkMode); in `sign-in.vue` set `isHydrated.value = true` at the very start of the existing onMounted before awaiting provider fetch; in `password-reset.vue` add `onMounted(() => { isHydrated.value = true; })`.
   - Bind `:data-hydrated="isHydrated ? 'true' : undefined"` on every root AuthCard branch (three in sign-in-with-email.vue, one in sign-in.vue, two in password-reset.vue). No visual/layout changes except attribute.

3. `cypress/e2e/auth-recovery.cy.ts`:
   - Replace every hard-coded `cy.wait(1000)` / `cy.wait(500)` before interacting with deterministic hydration wait: after `cy.visit(...)` or client navigation to an instrumented page (`/password-reset` link click), wait `cy.get("[data-hydrated=true]").should("exist")` before typing/clicking. Remove line 45's fixed wait after Reset Password navigation in favor of this marker wait.
   - Remove waits between intercepts/requests where alias waits already order network: keep `cy.wait("@...")` calls; remove the `cy.wait(500)` after 500 assertion and before network click; between typing/clicking on same hydrated page rely on assertions.
   - FieldErrors test: assert `.text-error` contains "Email is invalid." first, then assert `cy.get(".alert-error").should("not.exist")` after the field error assertion (order matters so response render completes first); formErrors test keeps `.alert-error` contain "Bad email."

4. `scripts/invite-provision.test.ts`:
   - Add test: `createFirebaseUser` throws generic `new Error("network")`; assert reject `/network/`; calls exactly `["getFirebase","createFirebase"]` with no `createPrismaUser`/`sendInvite`/`deleteFirebaseUser`/`deletePrismaUser`.
   - Add verified-race rollback failure test: createFirebaseUser throws `auth/email-already-exists`, re-read returns verified user, then `sendInvite` throws `Error("send down")`; assert reject `/send down/`, `deletePrismaUser` called with created prisma id, and `deleteFirebaseUser` never called (no deletion of pre-existing verified user).
   - Existing tests unchanged.

## Test cases (delta)

43. **Caller-normalized lookup contract (A_r3_1).** Comment documents `findUserByEmailWith` requires normalizeEmail; code keeps LOWER query. TS doc only; no runtime test.
44. **Hydration-marker waits (A_r3_2).** Cypress uses `[data-hydrated=true]` after visit before interactions; no hard-coded `cy.wait(number)` calls remain; suite passes on slow/cold dev server.
45. **Generic createFirebaseUser error (T_r3_1).** Invite helper test asserts network error from createFirebaseUser rethrows unchanged with zero Prisma/send/delete union calls.
46. **No duplicate form alert on fieldErrors (T_r3_2).** Cypress fieldErrors test asserts `.text-error` contains "Email is invalid." first, then asserts `.alert-error` does not exist; flattening regression fails test after rendering.
47. **Verified race rollback safety (T_r3_3).** Invite helper test with verified race + send failure asserts Prisma row deleted, original send error rethrown, pre-existing Firebase user not deleted.

## Verification commands

- `pnpm test:auth-helpers` (sign-up/password/invite helper tests including new generic error and verified-race rollback).
- `pnpm test:auth-url`; `pnpm test:user-lookup` (skip/pass).
- `pnpm build`; `pnpm typecheck` baseline 110 zero new.
- Cypress dev server port 3100: `pnpm exec cypress run --spec cypress/e2e/auth-recovery.cy.ts --config baseUrl=http://localhost:3100` all 14 pass without fixed waits.

## Rollback and stop points

- Revert review-3 commit; prior review-2 implementation remains active base.
- Stop if hydration marker alters layout/tests or fieldError no-alert assertion fails.

## Open gaps

None.
