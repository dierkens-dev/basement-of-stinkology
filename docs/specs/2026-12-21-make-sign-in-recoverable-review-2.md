---
title: Make sign-in recoverable (review fix revision 2)
status: superseded
date: 2026-12-21
Supersedes: docs/specs/2026-12-21-make-sign-in-recoverable-review-1.md
---

# Make sign-in recoverable (review fix revision 2)

## Source

- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- Plan: `docs/plans/2026-12-21-make-sign-in-recoverable.md` (active, amended)
- Superseded active spec: `docs/specs/2026-12-21-make-sign-in-recoverable-review-1.md`
- Review round 2 report: `docs/reports/review-change-300-make-sign-in-recoverable-round-2.report.json`
- ADR: `docs/adr/0001-google-sign-in-via-nextauth-oauth.md`

## Change summary

Mechanical review-round-2 fixes (A1, A2, T1, T3, T4, T5; A3 folded into A1). No product/behavior changes beyond enforcing existing duplicate-invite 400 contract under races.

## Code touchpoints

1. `src/server/utils/provision-error.util.ts` (new pure no-alias helper):
   - Export `isPrismaUniqueConflict(error: unknown): boolean` checking structural `code === "P2002"`.
   - Export `isFirebaseEmailAlreadyExists(error: unknown): boolean` checking structural `code === "auth/email-already-exists"`.
   - Use in `sign-up.server.ts`, `password-provision.server.ts`, `invite.server.ts`.
   - All pure server helper modules use relative `.ts` import specifiers for these helpers (`./provision-error.util.ts`, `../../utils/auth-url.util.ts`) so Node strip-types tests resolve them: `sign-up.server.ts` imports `./provision-error.util.ts`; `password-provision.server.ts` imports `../../utils/auth-url.util.ts` and `./provision-error.util.ts`; `invite.server.ts` imports `./provision-error.util.ts`.
2. `src/server/utils/password-provision.server.ts`:
   - Import `normalizeEmail` from `../../utils/auth-url.util.ts` (relative `.ts` path compatible with Node strip-types and tsconfig `allowImportingTsExtensions`) instead of inline trim/lowercase; use `isPrismaUniqueConflict` from `./provision-error.util.ts`.
   - Keep existing strict gate and P2002 behavior unchanged.
3. `src/server/utils/user-lookup.util.ts`:
   - Remove redundant input lowercasing; compare `LOWER("email") = LOWER(${email})` assuming caller passes normalized email; wrapper `user.server.ts` continues passing `normalizeEmail(email)`.
4. `src/server/utils/invite.server.ts`:
   - After `createPrismaUser` failure and Firebase compensation, if `isPrismaUniqueConflict(error)` return `{ ok: false, reason: "prisma-exists" }` instead of rethrowing.
   - Wrap `createFirebaseUser` call: if `isFirebaseEmailAlreadyExists(error)`, await `getFirebaseUserByEmail(email)`: if unverified return `{ok:false,reason:"firebase-unverified"}`; if verified treat as pre-existing verified (do not track created; continue to Prisma/invite); if the re-read throws structurally `auth/user-not-found`, rethrow the original `auth/email-already-exists` error; if the re-read throws any other error, rethrow the re-read error. Other createFirebaseUser errors rethrow unchanged.
   - Keep compensation/logging behavior for rollback failures.
5. `src/pages/sign-in-with-email.vue`:
   - Remove flattening of `fieldErrors` into `formErrors`; on validation payload set `formErrors.value = errors.formErrors?.length ? errors.formErrors : null` and `setErrors(errors.fieldErrors || {})`.
   - Installed vee-validate 4.15.1 ignores `componentBindsConfig.mapProps` at runtime, so `defineComponentBinds` does not pass `errors` to `TextField`. Page-local exact wiring: destructure `errors` from `useForm({ validationSchema, initialValues })` (`const { errors, ... } = useForm(...)`) and render `<TextField v-bind="email" :errors="errors.email" label="Email" name="email" type="email" />` (explicit `:errors` after `v-bind` overrides any undefined mapped errors). Do not change shared `componentBindsConfig` in this ticket; scope is `sign-in-with-email.vue` only. This explicit binding must be proven by the field-error Cypress assertion; stop if it does not render `.text-error` under email input.
6. `package.json`:
   - Add `"test:user-lookup": "node --env-file-if-exists=.env --experimental-strip-types --test scripts/user-lookup.test.ts"` (missing `.env` does not exit before test skip guard) and document DB prerequisite. Keep `test:auth-url`, `test:auth-helpers`.
7. Tests:
   - `scripts/user-lookup.test.ts`: remove module-load `PrismaClient`; skip test when `process.env.BOS_DATABASE_URL` absent; create PrismaClient inside test/finally disconnect/cleanup. Decoy-only assertions: create `jane.doe.<uuid>@example.com` only; query `jane_doe.<uuid>@example.com` and `jane%doe.<uuid>@example.com` both return null; then insert literal percent row and assert exact lookup matches it.
   - `scripts/auth-url.test.ts`: add `AUTH_ORIGIN="  https://basementofstinkology.app/  "` -> `https://basementofstinkology.app`; add `resolveAppOrigin(undefined)` with unset env throws; add malformed `https://`, `not a url`, `ftp://example.com` throw cases.
   - `scripts/invite-provision.test.ts`: add Prisma P2002 conflict test returns `{ok:false,reason:"prisma-exists"}` after deleting created Firebase user; Firebase create `auth/email-already-exists` race tests (re-read unverified -> firebase-unverified; re-read verified -> success no delete/create; re-read structurally `auth/user-not-found` -> original error rethrows AND assert second `getFirebaseUserByEmail` call count == 2 and zero `createPrismaUser`/`sendInvite`/`deleteFirebaseUser` side effects; re-read other error -> re-read error rethrows); rollback failure logging tests: deleteFirebaseUser throws during Prisma failure -> original error rethrows and log label "invite firebase rollback failed"; deletePrismaUser throws during send failure -> original send error rethrows and log label "invite prisma rollback failed" (and created Firebase deleted if created).
   - `scripts/sign-up-provision.test.ts` and `password-provision.test.ts`: import/use shared helper behavior unchanged; no new assertions needed beyond existing P2002 cases.
   - `cypress/e2e/auth-recovery.cy.ts`: field-error test asserts `"Email is invalid."` inside `.text-error` field container for `input[name=email]` (e.g. `cy.get("input[name=email]").closest("div").find(".text-error").should("contain.text", "Email is invalid.")` or exact FormControl container), not page-wide `cy.contains`; formErrors test asserts "Bad email." scoped to `.alert-error` (e.g. `cy.get(".alert-error").should("contain.text", "Bad email.")`).
8. Docs: no new docs beyond spec/reports; ADR already tracked.

## Test cases (delta, in addition to review-1 tests 27-36)

37. **Invite race mapping (A1/F1/F6).** `scripts/invite-provision.test.ts` asserts P2002 Prisma race returns `{ok:false,reason:"prisma-exists"}` and deletes newly created Firebase user; Firebase `auth/email-already-exists` race re-read returns unverified -> `firebase-unverified`, verified -> success without creating duplicate; re-read structurally `auth/user-not-found` -> second getFirebaseUserByEmail call occurs and original auth/email-already-exists error rethrows with zero createPrismaUser/sendInvite/deleteFirebaseUser side effects; re-read other error -> re-read error rethrows; other errors rethrow. Before: races returned 500.
38. **User-lookup command and DB guard (A2).** `pnpm test:user-lookup` runs exact lookup test when DB configured and skips cleanly without DB; package script exists. Before: test not wired and crashed without DB.
39. **Field error assertion (T1/F4/F5).** Cypress fieldErrors test asserts "Email is invalid." inside `.text-error` field container for email input via page-local `:errors="errors.email"` explicit binding (shared componentBindsConfig unchanged); formErrors test asserts "Bad email." scoped to `.alert-error`. Removing `setErrors` or explicit errors binding makes field test fail. Before: page-wide contains passed via flattened formErrors.
40. **Decoy-only percent wildcard (T3).** `scripts/user-lookup.test.ts` queries percent address against DB containing only dot decoy and asserts null; then exact literal percent row matches. Before: test could pass under ILIKE with both rows/LIMIT 1.
41. **Origin normalization/malformed/missing host (T4).** `scripts/auth-url.test.ts` asserts trimmed/trailing-slash origin normalization, malformed strings fail, missing host fails closed. Before: cases absent.
42. **Invite rollback log failures (T5).** `scripts/invite-provision.test.ts` asserts rollback delete exceptions log expected labels and original Prisma/send errors rethrow. Before: untested.

## Verification commands

- `pnpm test:auth-url` (all origin/link tests including new normalization/malformed/missing-host).
- `pnpm test:auth-helpers` (sign-up/password/invite helper tests including invite races/rollback logs).
- `pnpm test:user-lookup` with `.env` DB; script uses `--env-file-if-exists=.env` and test skips gracefully without `BOS_DATABASE_URL` (verified by running with `.env` absent).
- `pnpm build` exit 0; `pnpm typecheck` baseline 110 with zero errors in touched/new/scripts files.
- Cypress dev server port 3100: `pnpm exec cypress run --spec cypress/e2e/auth-recovery.cy.ts --config baseUrl=http://localhost:3100` all passing (14 tests; fieldErrors assertion updated).
- Existing local API curls unchanged.

## Rollback and stop points

- Revert review-2 commit; prior review-1 spec/implementation remains active base.
- Stop if explicit page-local `:errors="errors.email"` binding cannot render `.text-error` under the email input, invite race behavior conflicts with contract, or tests/typecheck/build fail.
- External slice gates remain release checks (Mailjet/Gmail, Google OAuth setup, production inventory, Node 22).

## Open gaps

None.
