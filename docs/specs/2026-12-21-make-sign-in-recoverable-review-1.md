---
title: Make sign-in recoverable (review fix revision 1)
status: superseded
date: 2026-12-21
Supersedes: docs/specs/2026-12-21-make-sign-in-recoverable.md
---

# Make sign-in recoverable (review fix revision 1)

## Source

- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- Plan: `docs/plans/2026-12-21-make-sign-in-recoverable.md` (active, approved 2026-12-21, amended after review round 1 with human approval)
- Original spec superseded by this revision: `docs/specs/2026-12-21-make-sign-in-recoverable.md`
- Review report driving this revision: `docs/reports/review-change-300-make-sign-in-recoverable-round-1.report.json`
- ADR: `docs/adr/0001-google-sign-in-via-nextauth-oauth.md` (copy into branch)

## Change summary

Apply review-round-1 accepted findings S1, S2, F1, F2, A2, A3, A4, A5, T3, T4, T5 to the approved implementation without changing approved product behavior except the human-approved S2 policy: reject public sign-up for emails that already have a Prisma row so invited accounts are claimed only through their invitation email link.

- S1: exact case-insensitive email lookup plus normalized-email assertions to prevent `jane_doe` vs `jane.doe` ILIKE wildcard cross-account matches.
- S2: reject public sign-up when `findUserByEmail` finds an existing Prisma row; admin invite ensures Firebase user exists only when absent and rejects existing unverified Firebase accounts; password sign-in requires verified email ownership before attaching an existing Prisma row; invited accounts are claimed only through the invitation email link. Residual pre-created verified Firebase account + invite is accepted as mailbox-ownership equivalent; unverified accounts are rejected/reset. Also add invite provisioning failure compensation.
- F1: request form surfaces generic error on non-validation FetchError.
- F2: Google provider Cypress test works against client-side provider fetch with both present and absent provider stubs.
- A2: split pure auth URL/identity helpers into a client-safe module and Prisma user lookup into a server-only module.
- A3: password provider handles concurrent legacy account creation with unique-conflict retry.
- A4: sign-up compensates by deleting the new Firebase user if Prisma provisioning fails.
- A5: share safe-local-callback validation and action-link builder.
- T3/T4/T5: add submit/resend/callbackUrl/provider and pure helper tests.
- Copy missing ADR into the branch.

## Code touchpoints

### 1. `src/utils/auth-url.util.ts` (new, pure client-safe)

No imports from server modules, `~/` aliases, or Prisma. Export:

- `normalizeEmail(email: string): string` - `email.trim().toLowerCase()`.
- `isSafeLocalCallback(value: unknown): value is string` - true only for a string starting with `/` and not `//`.
- `getSafeErrorLabel(error: unknown): string` - string `code` property when present, else `error instanceof Error ? error.name : "unknown"`.
- `resolveAppOrigin(requestHost?: string): string` - exact rules from original spec: `AUTH_ORIGIN` trimmed, host-only prepends `https://`, reject credentials/path/query/hash/non-http(s), http allowed only hostname `localhost`, reject hostname `127.0.0.1`; unset origin allows `http://${requestHost}` only when port-stripped lowercase host is `localhost`; otherwise throw `Error("AUTH_ORIGIN is required outside localhost")`.
- `replaceActionOrigin(link: string, origin: string): URL` - copy protocol/host only, preserve pathname/query/hash.
- `buildSignInActionUrl(actionLink: string, origin: string, email: string, callbackUrl?: string): URL` - parse actionLink, replace origin, set normalized `email` query param, set `callbackUrl` only when `isSafeLocalCallback(callbackUrl)`, preserve action path/query.

### 2. `src/server/utils/user-lookup.util.ts` (new, pure no-alias) and `src/server/utils/user.server.ts` (wrapper)

`src/server/utils/user-lookup.util.ts` has no imports and exports:

```ts
type RawQuery = <T = unknown>(
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<T>;

export async function findUserByEmailWith<TUser>(
  prismaLike: { $queryRaw: RawQuery },
  email: string,
): Promise<TUser | null> {
  const rows = await prismaLike.$queryRaw<TUser[]>`
    SELECT * FROM "User" WHERE LOWER("email") = LOWER(${email.trim().toLowerCase()}) LIMIT 1
  `;
  return rows[0] ?? null;
}
```

`src/server/utils/user.server.ts` imports `type User` from `@prisma/client`, `prisma` via `~/services/prisma.server`, and `normalizeEmail` via `~/utils/auth-url.util`; exports `export function findUserByEmail(email: string): Promise<User | null> { return findUserByEmailWith<User>(prisma, normalizeEmail(email)); }`. Node tests import `user-lookup.util.ts` directly (relative path), avoiding `~` aliases and extension resolution issues.

### 3. `src/utils/email.util.ts`

- Remove Prisma import, `findUserByEmail`, and pure helpers. Import `normalizeEmail`, `isSafeLocalCallback`, `getSafeErrorLabel`, `resolveAppOrigin`, `replaceActionOrigin` from `~/utils/auth-url.util`.
- Move pure action-link rewriting helpers into `src/utils/auth-url.util.ts`: export `buildSignInActionUrl(actionLink: string, origin: string, email: string, callbackUrl?: string): URL` that parses link, replaces origin, sets `email` normalized, sets `callbackUrl` only when `isSafeLocalCallback(callbackUrl)`, and preserves action path/query. Use it from both `sendEmailInvitation` and `sendSignInLink` after each function generates the Firebase link with `{ url: `${origin}/`, handleCodeInApp: false }`.
- Keep `sendEmailVerification`, `sendPasswordReset`, `sendAuthEmail` behavior and copy unchanged; re-export no pure helpers needed by routes (routes import from auth-url/user.server directly).

### 4. `src/features/auth/sign-in-link.post.schema.ts`

- Import `isSafeLocalCallback` from `~/utils/auth-url.util` and use `.refine(isSafeLocalCallback, { message: "Must be a local path." })`.

### 5. `src/server/api/auth/[...].ts`

- Import `findUserByEmail` from `~/server/utils/user.server`, `normalizeEmail` from `~/utils/auth-url.util`, `sendEmailVerification` from `~/utils/email.util`.
- Password provider:
  - After Firebase password sign-in, `const firebaseEmail = normalizeEmail(userCredential.user.email)`.
  - Call `resolvePasswordUser` from `~/server/utils/password-provision.server` with deps `{ findUserByEmail, updateUser: (id, data) => prisma.user.update({ where: { id }, data }), createUser: (data) => prisma.user.create({ data }) }` and `{ firebaseEmail, emailVerified: userCredential.user.emailVerified }`.
  - `resolvePasswordUser` contract: returns `null` if matched user's normalized email differs OR if an existing row exists and Firebase `emailVerified` is not exactly `true` (strict Firebase verification gate even when Prisma row says true, closing Google-only/verified-row pre-created unverified Firebase bypass); when Firebase emailVerified true and existing row exists, updates/returns row with `emailVerified: true`; if no existing row creates `{ email: firebaseEmail, emailVerified }`; on structural Prisma code `P2002` re-fetches via `findUserByEmail`, re-validates normalized email and strict Firebase verified gate, updates/returns existing; if still missing throws original error.
  - Keep `sendEmailVerification` only when final returned user `emailVerified` false.
- Google `signIn` callback:
  - After `const existing = await findUserByEmail(googleProfile.email)`, if `!existing || normalizeEmail(existing.email) !== normalizeEmail(googleProfile.email)` return `"/sign-in?error=GoogleNoAccount"`.
- Email provider:
  - Use `findUserByEmail(normalizedEmail)`; keep existing-only behavior and normalized email assertion. No `upsert`.
- All other callbacks/providers unchanged from original spec.

### 6. `src/server/utils/sign-up.server.ts` (new, pure no-alias), `src/server/utils/password-provision.server.ts` (new, pure no-alias), and `src/server/api/auth/sign-up.post.ts`

`sign-up.server.ts` contract:

- Export type `SignUpProvisionResult = { ok: true } | { ok: false; reason: "existing-account" }`.
- Export `async function provisionSignUpUser(args: { email: string; firebaseUid: string; createUser: (email: string) => Promise<unknown>; deleteFirebaseUser: (uid: string) => Promise<unknown>; logError?: (label: string, error: unknown) => void }): Promise<SignUpProvisionResult>`.
- Calls `createUser(email)`; on success returns `{ ok: true }`; on error tries `deleteFirebaseUser(firebaseUid)` (catch calls `logError("sign-up compensation failed", error)`), returns `{ ok:false, reason:"existing-account" }` when structural `code === "P2002"`, otherwise rethrows original error.

`password-provision.server.ts` contract:

- Export type `PasswordProvisionUser = { id: string; email: string; emailVerified: boolean }`.
- Export `async function resolvePasswordUser(args: { firebaseEmail: string; emailVerified: boolean; findUserByEmail: (email: string) => Promise<PasswordProvisionUser | null>; updateUser: (id: string, data: { emailVerified: boolean }) => Promise<PasswordProvisionUser>; createUser: (data: { email: string; emailVerified: boolean }) => Promise<PasswordProvisionUser> }): Promise<PasswordProvisionUser | null>` with exact behavior in touchpoint 5 (normalized-email check; existing row requires Firebase `emailVerified === true`; P2002 re-fetch/retry).

`src/server/api/auth/sign-up.post.ts`:

- Import `adminAuth`, `findUserByEmail`, `normalizeEmail`, `getSafeErrorLabel`, `provisionSignUpUser`, `sendEmailVerification`, Prisma.
- After normalizing email, before Firebase creation: `const existing = await findUserByEmail(email)`; if existing throw 400 existing-account error (`formErrors: ["An account already exists for this email. Sign in or use your invitation link."]`, `fieldErrors: { email: ["An account already exists for this email."] }`). No Firebase user created.
- Create Firebase user with `createUserWithEmailAndPassword(auth, email, password)`.
- Call `provisionSignUpUser({ email, firebaseUid: userCredential.user.uid, createUser: (value) => prisma.user.create({ data: { email: value } }), deleteFirebaseUser: (uid) => adminAuth.deleteUser(uid), logError: (label, error) => console.error(label, getSafeErrorLabel(error)) })`.
- If result `ok: false`, throw the same 400 existing-account error. Otherwise send verification and `sendNoContent(event)`.

### 7. `src/server/utils/invite.server.ts` (new, pure no-alias), `src/server/api/admin/users/index.post.ts`, `src/server/routes/users/profile/action.get.ts`, `src/server/api/auth/sign-in-link.post.ts`, `src/server/api/auth/password-reset.post.ts`

`invite.server.ts` contract:

- Export type `InviteProvisionResult = { ok: true; user: { id: string } } | { ok: false; reason: "prisma-exists" | "firebase-unverified" }`.
- Export `async function provisionInviteUser(args: { email: string; role?: string; findPrismaUserByEmail: (email: string) => Promise<{ id: string } | null>; createPrismaUser: (email: string, role?: string) => Promise<{ id: string }>; deletePrismaUser: (id: string) => Promise<unknown>; getFirebaseUserByEmail: (email: string) => Promise<{ uid: string; emailVerified?: boolean }>; createFirebaseUser: (email: string) => Promise<{ uid: string }>; deleteFirebaseUser: (uid: string) => Promise<unknown>; sendInvite: (email: string) => Promise<unknown>; logError?: (label: string, error: unknown) => void }): Promise<InviteProvisionResult>`.
- Flow: if Prisma exists return `prisma-exists`; call `getFirebaseUserByEmail` inside try/catch: structural error `code === "auth/user-not-found"` treated as no Firebase user; other errors rethrow. If Firebase user exists with `emailVerified !== true` return `firebase-unverified` (and do not delete it); if absent call `createFirebaseUser(email)` and track `createdFirebase=true` and returned uid; create Prisma row and track id; on Prisma failure delete newly created Firebase user only if `createdFirebase` true (best effort log) and rethrow; send invite; on send failure delete created Prisma row and delete newly created Firebase user only if `createdFirebase` true (pre-existing verified Firebase user must remain); best-effort cleanup logs safe labels; return `{ ok:true, user }`.
- `admin/users/index.post.ts`: normalize email; call `provisionInviteUser` with explicit wrappers:
  - `findPrismaUserByEmail: (value) => findUserByEmail(value)`
  - `createPrismaUser: (value, role) => prisma.user.create({ data: { email: value, role: role as Role | undefined } })` (pass `body.role`)
  - `deletePrismaUser: (id) => prisma.user.delete({ where: { id } })`
  - `getFirebaseUserByEmail: (value) => adminAuth.getUserByEmail(value)` (throws structural not-found handled by helper)
  - `createFirebaseUser: (value) => adminAuth.createUser({ email: value })`
  - `deleteFirebaseUser: (uid) => adminAuth.deleteUser(uid)`
  - `sendInvite: (value) => sendEmailInvitation(value, getRequestHost(event))`
  - `logError: (label, error) => console.error(label, getSafeErrorLabel(error))`
  - Map `prisma-exists` to 400 `formErrors: ["A user with this email already exists."]`, `fieldErrors: { email: ["A user with this email already exists."] }`; map `firebase-unverified` to 400 `formErrors: ["An unverified Firebase account already exists for this email."]`, `fieldErrors: { email: ["An unverified Firebase account already exists for this email."] }`. Assert exact payload in dev verification.
- Update imports in remaining routes to `findUserByEmail` from `~/server/utils/user.server` and pure helpers from `~/utils/auth-url.util`; other behavior unchanged.

### 8. `src/pages/sign-in-with-email.vue`

- Import `isSafeLocalCallback` and `normalizeEmail` from `~/utils/auth-url.util`. Replace inline callback checks in `safeCallbackUrl`, request body, and `submittedEmail` normalization with shared helpers.
- In `onSubmit` FetchError catch: read errors; map/set only when `errors?.formErrors?.length || Object.keys(errors?.fieldErrors || {}).length > 0`; otherwise set `formErrors.value = ["Could not send link. Try again."]`. Non-FetchError unchanged generic message. Keep `handleResend` generic catch.

### 9. `src/pages/sign-in.vue`

- Replace SSR `await useFetch("/api/auth/providers")` with client-side fetch so Cypress can stub it and provider visibility is testable:
  - `const providers = ref<Record<string, { id?: string }> | null>(null);`
  - `onMounted(async () => { try { providers.value = await $fetch("/api/auth/providers"); } catch { providers.value = null; } });`
  - Template still `v-if="providers?.google"`.
- Keep error mapping and Google submit behavior unchanged.

### 10. `cypress/e2e/auth-recovery.cy.ts`

Keep existing 8 passing tests and add/update:

- Google provider tests: alias intercept `cy.intercept("GET", "/api/auth/providers", ...).as("providers")`; visit `/sign-in`; `cy.wait("@providers")`; assert button not present for credentials/email stub; separate test with `google: { id: "google" }` stub, wait, assert button visible with text "Sign in with Google".
- Request form success: intercept POST `/api/auth/sign-in-link` status 204; visit `/sign-in-with-email`; type email, click "Send sign-in link"; assert request body has email and no callbackUrl; assert neutral confirmation text; click "Resend link"; assert second POST with same email.
- Request form safe/unsafe callback: visit `/sign-in-with-email?callbackUrl=/movies`, intercept and assert posted `callbackUrl === "/movies"`; visit `?callbackUrl=//evil.example`, submit, assert posted body has no `callbackUrl` key/undefined.
- Request form validation error: two cases: (a) intercept POST status 400 with `{ data: { formErrors: ["Bad email."], fieldErrors: {} } }`; submit; assert text "Bad email." visible; (b) intercept 400 with `{ data: { formErrors: [], fieldErrors: { email: ["Email is invalid."] } } }`; submit; assert text "Email is invalid." rendered under email field (`setErrors` path).
- Request form server/network error: intercept POST status 500 body `{ statusMessage: "Server Error" }`; submit; assert text "Could not send link. Try again." visible; second test uses `cy.intercept("POST", "/api/auth/sign-in-link", { forceNetworkError: true })`, submit, assert same generic copy (these fail before F1 fix).
- API safe callback regression coverage: POST `/api/auth/sign-in-link` with `{ email: "missing@example.com", callbackUrl: "/movies" }` via `cy.request` returns 204; existing `//evil` 400 test stays.

### 11. `scripts/auth-url.test.ts` (new) and `package.json`

- Add `"test:auth-url": "node --experimental-strip-types --test scripts/auth-url.test.ts"` to package scripts.
- Test file uses `node:test` and `node:assert/strict`, imports from `../src/utils/auth-url.util.ts`, and asserts:
  - `normalizeEmail("  Friend@Example.COM ") === "friend@example.com"`.
  - `isSafeLocalCallback("/movies") === true`, `isSafeLocalCallback("//evil.example") === false`, `isSafeLocalCallback("https://evil.example") === false`, non-string false.
  - `resolveAppOrigin` with `AUTH_ORIGIN=basementofstinkology.app` -> `https://basementofstinkology.app`; with `AUTH_ORIGIN=http://localhost:3000` -> `http://localhost:3000`; with malformed/credential/path/query/hash/http non-local/http-or-https 127.0.0.1 values throws; with unset env and `requestHost=localhost:3000` -> `http://localhost:3000`; with unset env and `127.0.0.1:3000` or `basementofstinkology.app` throws. Save/restore `process.env.AUTH_ORIGIN` per test.
  - `replaceActionOrigin` preserves `/users/profile/action` and query while changing protocol/host.
  - `buildSignInActionUrl("https://firebase.example/users/profile/action?mode=signIn&oobCode=x", "https://basementofstinkology.app", "Friend@Example.com", "/movies")` returns origin basementofstinkology.app, path `/users/profile/action`, `email=friend%40example.com`, `callbackUrl=%2Fmovies`; with `//evil.example` callbackUrl key is omitted.
  - `getSafeErrorLabel({ code: "auth/user-not-found" }) === "auth/user-not-found"`, Error name, unknown.
- New `scripts/user-lookup.test.ts` using `node:test`/PrismaClient from `@prisma/client` (run with `node --env-file=.env --experimental-strip-types --test scripts/user-lookup.test.ts`) imports `findUserByEmailWith` from `../src/server/utils/user-lookup.util.ts` (pure no-alias module) and `normalizeEmail` from `../src/utils/auth-url.util.ts`; creates temporary `jane.doe.<uuid>@example.com`/`jane_doe.<uuid>@example.com` rows, asserts underscore input does not match dot row, exact dot matches, `%` literal does not wildcard-match, and deletes temp rows in `after`.
- New `scripts/sign-up-provision.test.ts` imports `provisionSignUpUser` from `../src/server/utils/sign-up.server.ts` with stub deps; asserts create success, non-P2002 Prisma error rethrows after compensation, P2002 returns `{ok:false, reason:"existing-account"}` after compensation, and compensation failure logs safe label.
- New `scripts/password-provision.test.ts` imports `resolvePasswordUser` from `../src/server/utils/password-provision.server.ts`; asserts: normalized mismatch returns null; existing row with Firebase emailVerified false returns null even when existing.emailVerified true (strict gate); existing row with Firebase emailVerified true updates/returns with emailVerified true preserving true; missing row creates; P2002 re-fetch with mismatched email returns null; P2002 re-fetch unverified returns null; P2002 re-fetch verified updates/returns; P2002 with still no row rethrows original error.
- New `scripts/invite-provision.test.ts` imports `provisionInviteUser` from `../src/server/utils/invite.server.ts`; asserts prisma-exists, firebase-unverified rejection (existing unverified user not deleted), pre-existing verified Firebase account invite success without createFirebaseUser, create success, Prisma failure deletes newly created Firebase user, send failure after newly created Firebase rolls back both, send failure with pre-existing verified Firebase deletes created Prisma row but does NOT delete existing Firebase user, structural `auth/user-not-found` handled by helper as no user, other Firebase errors rethrow.
- These helper modules have no `~/` alias imports so Node `--experimental-strip-types --test` can import them via relative `.ts` paths; tests run against `.env` only where needed.
- Add `"allowImportingTsExtensions": true` and `"types": ["node"]` to root `tsconfig.json` `compilerOptions` (inherits `noEmit: true` from `.nuxt/tsconfig.json`) so `.ts` script imports and `node:test`/`node:assert/strict` typecheck without TS5097/TS2307; verify `pnpm typecheck` reports no new errors in touched/new/scripts files versus baseline.
- These tests fail before implementation because new modules/helpers do not exist.

### 12. Docs/ADR

- Add `docs/adr/0001-google-sign-in-via-nextauth-oauth.md` to branch using `git add -f docs/adr/0001-google-sign-in-via-nextauth-oauth.md` because local `.git/info/exclude` ignores that path; verify with `git ls-files docs/adr/0001-google-sign-in-via-nextauth-oauth.md`.

## Data and interface shapes

- No Prisma schema migration; `findUserByEmail` uses exact `LOWER(email) = LOWER($1)` query and returns `User | null`.
- Sign-up existing-account error: 400 with `data.formErrors = ["An account already exists for this email. Sign in or use your invitation link."]` and `data.fieldErrors.email = ["An account already exists for this email."]`.
- Helper signatures in `src/utils/auth-url.util.ts` as listed above; server `findUserByEmail` returns `Promise<User | null>`.
- `package.json` script `test:auth-url`.

## Test cases

Original spec tests 1-26 remain in force except as superseded here: original Test 9 (invited row preservation at sign-up) and the invite-preservation part of Test 10 are superseded by Test 28 (sign-up rejects existing Prisma email and preserves no invited role); original Test 25 (Google-then-password preserving true emailVerified) is superseded by Test 30 strict gate: Google-verified Prisma row with unverified Firebase password account is blocked by password sign-in until Firebase emailVerified true, then updates preserving true; original verification wording that expects sign-up preservation or Google-then-password without Firebase verification is superseded accordingly. Mixed-case lookup coverage in Test 10 remains for sign-in-link/email-link/Google/password/verify-email. Original Test 2/24/26 origin cases remain; new helper script automates them. New/updated tests:

27. **Exact case-insensitive email match (S1).** `findUserByEmailWith` / `findUserByEmail("jane_doe@example.com")` returns null when only `jane.doe@example.com` exists, and returns row for `jane.doe@example.com`; `%`/`_` literal. Before: Prisma ILIKE matches dot row.
28. **Invited-row sign-up rejection and invite-time Firebase user (S2).** Admin invite creates Prisma row and Firebase user for invited email and sends link; public sign-up for that email returns 400 existing-account message and creates no new Firebase user/row; direct Firebase password signup fails with email-already-in-use; invited user signs in via invitation link. Pre-existing unverified Firebase account is rejected by invite (`firebase-unverified` 400); pre-existing verified Firebase account is invited without creating new Firebase user. Before: sign-up preserves existing role; invite accepts unverified Firebase account.
29. **Sign-up compensation (A4).** `scripts/sign-up-provision.test.ts` stubs Prisma create failure, asserts `deleteFirebaseUser(uid)` called, compensation failure safely logged, P2002 maps to existing-account conflict, non-P2002 error rethrows after compensation, successful create returns ok. Before: no helper/compensation path.
30. **Password provisioning strict verified gate and conflict retry (A3/S2).** `scripts/password-provision.test.ts` asserts: normalized mismatch returns null; existing unverified Prisma row returns null even with Firebase emailVerified false; existing Prisma row with `emailVerified: true` returns null when Firebase `emailVerified` false (strict Firebase gate); existing row updates true when Firebase emailVerified true preserving true; missing row creates; P2002 create conflict re-fetches, re-validates normalized email and strict gate, updates/returns existing without uncaught error. Before: no helper; unverified existing rows attached; race 500.
31. **Invite provisioning compensation and verified branch (F3/F4/F6).** `scripts/invite-provision.test.ts` covers prisma-exists, firebase-unverified rejection without deleting existing user, verified pre-existing Firebase success without create, create success, Prisma failure deleting new Firebase user, invite-email failure rolling back Prisma + new Firebase user, send failure with pre-existing verified Firebase deleting only Prisma row (not existing Firebase user), structural auth/user-not-found handled by helper, and other Firebase errors rethrowing. Before: no helper/ordering/test.
32. **Request form error mapping and submit/resend flow (F1/T3/F7).** Cypress tests: POST 500 shows "Could not send link. Try again."; `forceNetworkError` shows same; success 204 shows neutral confirmation and Resend posts same email; 400 formErrors renders "Bad email."; 400 fieldErrors email renders "Email is invalid." via setErrors. Before: non-validation errors swallowed; no submit/resend tests.
33. **Callback safety UI/API (T4).** UI forwards `/movies` callbackUrl and omits `//evil.example`; API accepts `/movies` 204 and rejects `//evil.example` 400; helper link test asserts `callbackUrl=%2Fmovies` propagation. Before: untested propagation/acceptance.
34. **Origin helper automation (T5).** `pnpm test:auth-url` passes normalization/fail-closed/fallback/127.0.0.1/malformed/replaceActionOrigin/link builder cases; before module/test absent.
35. **Provider visibility testability (F2/F8).** Cypress intercept for GET `/api/auth/providers` is aliased and awaited in absent and google-present cases; absent hides button after response, google present shows button; client-side onMounted fetch. Before: SSR fetch bypassed intercept and non-existence check raced.
36. **Email helper split (A2/A5), ADR copy, typecheck setup.** Shared helpers in `~/utils/auth-url.util`, exact lookup in `~/server/utils/user.server`/pure `user-lookup.util`, `provisionSignUpUser`/`provisionInviteUser`/`resolvePasswordUser` pure helpers, adr tracked via git add -f, tsconfig allowImportingTsExtensions true. Before: helpers mixed/duplicated, ADR ignored, TS extension imports fail typecheck.

## Verification commands

- `pnpm test:auth-url` - expected all helper/link tests pass (includes callbackUrl link propagation and origin cases).
- `node --env-file=.env --experimental-strip-types --test scripts/user-lookup.test.ts` - expected exact lookup/underscore/percent tests pass; imports pure `user-lookup.util.ts` relative path and PrismaClient directly.
- `node --experimental-strip-types --test scripts/sign-up-provision.test.ts` - expected compensation/conflict tests pass.
- `node --experimental-strip-types --test scripts/password-provision.test.ts` - expected verified-gate/conflict retry tests pass.
- `node --experimental-strip-types --test scripts/invite-provision.test.ts` - expected invite unverified rejection/success/compensation/rollback tests pass.
- Admin invite live verification (dev, with admin session): invite `invited-test-<ts>@example.com` via `/admin/users/invite-user`; assert Prisma row plus Firebase user exist; invite duplicate again and assert 400 exact payload `formErrors: ["A user with this email already exists."]` and `fieldErrors: { email: ["A user with this email already exists."] }`; invite email with pre-existing unverified Firebase user and assert 400 exact `An unverified Firebase account already exists for this email.` copy; `curl -i -X POST http://localhost:3100/api/auth/sign-up -d '{"email":"invited-test-<ts>@example.com","password":"password123"}'` expected 400 existing-account; attempt direct Firebase password creation for that email expected `email-already-in-use`; follow invite email link and confirm `/sign-in-with-email` completes. Unit helper tests cover error branches deterministically.
- Password provisioning integration check: `scripts/password-provision.test.ts` deterministically covers P2002 retry and verified gate; optional manual concurrent dev sign-in only as sanity check.
- `pnpm build` - expected exit 0.
- `pnpm typecheck` - baseline 110 pre-existing errors; expect exactly 110 and zero errors in touched/new/scripts files (including with allowImportingTsExtensions true).
- `pnpm exec cypress run --spec cypress/e2e/auth-recovery.cy.ts --config baseUrl=http://localhost:3100` with dev server started via `pnpm exec nuxt dev --port 3100` - expected all Cypress tests pass, including request/resend, 400 formErrors, 500 and network error mappings, provider present/absent, callbackUrl forwarding/sanitization.
- Local curl: POST `/api/auth/sign-in-link` with `{email:"missing@example.com",callbackUrl:"/movies"}` -> 204; `//evil.example` -> 400 fieldError; POST `/api/auth/password-reset` unknown -> 204 empty.
- Manual/DB checks for exact underscore mismatch and invited sign-up rejection where local DB/Firebase credentials available; record any unverified environment-dependent checks.

## Docs and generated updates

- Copy ADR into branch.
- Add `test:auth-url` script to package.json.
- Add `scripts/auth-url.test.ts`, `scripts/user-lookup.test.ts`, `scripts/sign-up-provision.test.ts`, `scripts/password-provision.test.ts`, `scripts/invite-provision.test.ts`; add `src/server/utils/user-lookup.util.ts`, `user.server.ts`, `sign-up.server.ts`, `password-provision.server.ts`, `invite.server.ts` helpers.
- Add `"allowImportingTsExtensions": true` and `"types": ["node"]` to root `tsconfig.json` compilerOptions.
- Track ADR with `git add -f` and verify `git ls-files docs/adr/0001-google-sign-in-via-nextauth-oauth.md`.
- No README change beyond original spec; no migrations/generated code.

## Rollback and stop points

- Rollback this review-fix revision: revert review-fix commit(s) on branch; original commit 6a491e8 remains base for prior behavior; keep ADR copy.
- Stop if `findUserByEmail` raw query fails against Prisma/Postgres or types; stop if sign-up rejection breaks invite flow; stop if tests expose new regressions; stop if external slice gates remain unverified for release.

## Open gaps

None.
