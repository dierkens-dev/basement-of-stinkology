---
title: Implement invite-only private-group access for #340 (phase 2)
status: active
date: 2026-12-25
---

# Implement invite-only private-group access for #340 (phase 2)

## Source

- Ticket: [#340](https://github.com/dierkens-dev/basement-of-stinkology/issues/340) (stage:spec)
- Plan: `docs/plans/2026-12-25-private-group-access-phase-2.md` (status: active, approved 2026-12-25)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-25-private-group-access-phase-2-round-3.report.json` (pass/proceed, confidence 88; pre-release parity audit and dev invite-link sign-in remain recorded stop points)
- Glossary and ADRs: `GLOSSARY.md` retains only Installed mode; no glossary or ADR changes (plan D6)
- Worktree: branch `feat/340-access-hardening-phase-2`, worktree `/Users/chris/.local/share/opencode/worktree/5180d9/340-access-hardening-phase-2`

## Change summary

Translate the approved three-slice plan mechanically:

1. Rewrite generated Firebase verification and invitation email links from `/__/auth/action` to `/users/profile/action` in `src/utils/email.util.ts`, preserving query parameters and origin rules.
2. Gate account creation server-side: add an existing-user sign-in helper, update both auth providers to reject unknown users without creating Prisma rows, make `POST /api/auth/sign-up` return 403 without Firebase/email side effects, reorder verify-email to find an existing row before `applyActionCode` and remove its create branch, and treat missing Firebase users as already removed when deleting pending invites.
3. Replace the sign-up form with an invite-only card, remove Sign Up links from auth pages, add invite-only and invite-required copy, add the admin invite modal helper note, and update Cypress public-shell coverage.

No Prisma schema, migration, generated client, infrastructure, authorization matrix, PII projection, or unrelated UI changes.

## Code touchpoints

### Slice 1: Action link path rewrite in `src/utils/email.util.ts`

In `applyEmailOrigin` (`src/utils/email.util.ts:43-50`), after setting `url.protocol` and `url.host`, add:

```ts
if (url.pathname === "/__/auth/action") {
  url.pathname = "/users/profile/action";
}
```

This single function serves both `sendEmailVerification` (`:97-113`) and `sendEmailInvitation` (`:115-135`). Keep origin resolution, loopback handling, `AUTH_ORIGIN` path stripping, email query append at `:125`, SMTP behavior, logging, and message text unchanged. Non-`/__/auth/action` pathnames remain unchanged.

Update `test/unit/email.util.spec.ts` expected URLs from `/__/auth/action` to `/users/profile/action` for all existing verification and invitation cases:

- Verification configured origin: `https://app.example.com/users/profile/action?mode=verifyEmail&token=abc`.
- Verification `AUTH_ORIGIN` with path: `https://app.example.com/users/profile/action?mode=verifyEmail&token=abc`, still no `/api/auth` in text.
- Verification no-protocol origin: `https://app.example.com/users/profile/action?mode=verifyEmail&token=abc`.
- Loopback: `http://localhost:3001/users/profile/action?mode=verifyEmail&token=abc`; IPv4/IPv6 cases use `http://<host>/users/profile/action?mode=verifyEmail&token=abc`.
- Redacted-local log link with `BOS_EMAIL_LOG_LINK=true`: `http://localhost:3000/users/profile/action?mode=verifyEmail&token=abc`.
- Invitation configured origin: `https://app.example.com/users/profile/action?mode=signIn&oobCode=xyz&email=invitee%40example.com`.
- Invitation loopback origin: `http://localhost:3001/users/profile/action?mode=signIn&oobCode=xyz&email=invitee%40example.com`.

Add one test in `sendEmailVerification` where `generateEmailVerificationLink` resolves `https://firebase.example/custom/action?mode=verifyEmail&oobCode=abc` and assert the sent text contains `/custom/action?mode=verifyEmail&oobCode=abc` and does not contain `/users/profile/action`.

### Slice 2: Existing-user provider helper and auth providers

Create `src/server/utils/existing-user.server.ts`:

```ts
import { prisma } from "~/services/prisma.server";

export async function findExistingUserForSignIn(
  email: string,
  emailVerified: boolean,
) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    return null;
  }

  return prisma.user.update({
    where: { id: user.id },
    data: { emailVerified },
  });
}
```

No create, upsert, or other write when `findUnique` returns null.

In `src/server/api/auth/[...].ts`:

- Import `findExistingUserForSignIn` from `~/server/utils/existing-user.server`; keep the existing `prisma` import because session callback uses `prisma.user.findFirstOrThrow`.
- Credentials provider `authorize` (`:40-86`): replace the `prisma.user.upsert` block at `:63-72` with:
  ```ts
  return findExistingUserForSignIn(
    userCredential.user.email,
    userCredential.user.emailVerified,
  );
  ```
- Email-link provider `authorize` (`:94-140`): replace the `prisma.user.upsert` block at `:117-126` with the same `findExistingUserForSignIn(userCredential.user.email, userCredential.user.emailVerified)` return.
- Keep `invariant` checks, Firebase error logging/return-null behavior, callbacks, provider ids/credentials, and session callback unchanged.

### Slice 2: Sign-up endpoint, verify-email action, and admin delete

`src/server/api/auth/sign-up.post.ts`:

- Final handler after Slice 3:
  ```ts
  export default defineEventHandler(() => {
    throw createError({
      statusCode: 403,
      statusMessage: "Invite Only",
      data: {
        fieldErrors: {},
        formErrors: [
          "Accounts are invite-only. Ask a group admin for an invitation.",
        ],
      },
    });
  });
  ```
- Remove `createUserWithEmailAndPassword`, `auth`, `sendEmailVerification`, schema validation, and `defineValidatedEventHandler` imports/usage.
- Slice 2 keeps the `z`/`zod`, `emailSchema`, `passwordSchema` imports, `const schema = z.object({ email: emailSchema, password: passwordSchema });`, and `export type SignUpErrors = z.inferFlattenedErrors<typeof schema>;` until Slice 3 replaces `src/pages/sign-up.vue` and removes that import. Slice 3 removes the temporary schema/type export and form imports.

`src/server/routes/users/profile/action.get.ts` verify-email branch (`:28-70`) becomes:

```ts
case "verifyEmail": {
  try {
    const { data } = await checkActionCode(auth, code);
    const email = data.email?.trim().toLowerCase();

    if (!email) {
      return sendRedirect(event, "/sign-in?error=InviteRequired");
    }

    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });

    if (!existingUser) {
      return sendRedirect(event, "/sign-in?error=InviteRequired");
    }

    await applyActionCode(auth, code);
    await prisma.user.update({
      where: { id: existingUser.id },
      data: { emailVerified: true },
    });

    const verifiedParams = new URLSearchParams();
    verifiedParams.set("email", email);

    return sendRedirect(event, `/email-verified?${verifiedParams.toString()}`);
  } catch (error) {
    if (error instanceof FirebaseError) {
      throw createError({
        statusMessage: getErrorMessage(error.code),
        statusCode: 400,
      });
    }

    throw error;
  }
}
```

Remove the `prisma.user.create` branch. Keep `resetPassword`, `signIn`, missing `code`/`mode` 400, default 400, and Firebase error mapping unchanged.

`src/server/api/admin/users/[id].delete.ts`:

- Import `{ FirebaseError } from "firebase-admin/app"`.
- After `await prisma.$transaction([deletePosts, deleteUser]);` (`:29`), wrap the Firebase calls at `:31-32`:
  ```ts
  try {
    const providerUser = await adminAuth.getUserByEmail(user.email);
    await adminAuth.deleteUser(providerUser.uid);
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      error.code === "auth/user-not-found"
    ) {
      return;
    }

    throw error;
  }
  ```
- Keep self-delete 400 guard, Prisma transaction shape, and all other error behavior unchanged.

### Slice 2: Test harness changes

`test/unit/stubs/auth.ts` adds a NuxtAuthHandler capture export alongside `getServerSession`:

```ts
import { vi } from "vitest";

export const getServerSession = vi.fn();
export const NuxtAuthHandler = <T>(config: T) => config;
```

`vitest.config.ts` already aliases `#auth` to `test/unit/stubs/auth.ts`; do not change the alias. Provider tests import `~/server/api/auth/[...]` and cast the returned config to inspect `providers` by id.

### Slice 3: Auth page copy and admin invite modal

`src/pages/sign-up.vue` becomes:

```vue
<script setup lang="ts">
useHead({
  title: () => "Invite Only - Basement of Stinkology",
});

definePageMeta({
  auth: {
    unauthenticatedOnly: true,
  },
});
</script>

<template>
  <AuthCard>
    <AuthCardBody>
      <AuthCardTitle>Invite Only</AuthCardTitle>

      <p class="mb-3">
        Basement of Stinkology is a private group. Ask a group admin for an
        invitation.
      </p>

      <div class="flex justify-end">
        <NuxtLink
          class="btn btn-primary"
          to="/sign-in"
          data-cy="sign-up-sign-in-link"
        >
          Sign In
        </NuxtLink>
      </div>
    </AuthCardBody>
  </AuthCard>
</template>
```

Remove all form, validation, toast, FetchError, `$fetch`, and `SignUpErrors` code from the page. No network request occurs on visit.

`src/pages/sign-in.vue`:

- Remove the Sign Up `NuxtLink` from `AuthCardLinks`, including the `or` that separated it from Reset Password; keep Reset Password and the conditional install link with its `or` separator.
- After the `CredentialsSignin` alert, add:
  ```vue
  <P
    v-if="query.error === 'InviteRequired'"
    class="alert alert-warning shadow-lg mb-3"
  >
    This account hasn't been invited. Ask a group admin for an invitation.
  </P>
  ```
- Before `AuthCardActions`, add:
  ```vue
  <p class="text-sm text-base-content/70" data-cy="invite-only-note">
    Accounts are invite-only. Ask a group admin for an invitation.
  </p>
  ```
- Keep heading, email/password fields, submit handler, and install link behavior unchanged.

`src/pages/sign-in-with-email.vue`: remove the Sign Up `NuxtLink` and its `or`; keep only the Reset Password link in `AuthCardLinks` and keep the existing heading/email/submit/error behavior.

`src/pages/password-reset.vue`: remove both Sign Up `NuxtLink`s and their `or` separators in the sent state (`:64-72`) and form state (`:94-102`); keep Sign In links in both states and all form behavior unchanged.

`src/pages/admin/users/invite-user.vue`: after `<h2>Invite User</h2>`, add:

```vue
<p class="text-sm text-base-content/70" data-cy="invite-user-sign-in-note">
  They'll receive a sign-in link by email.
</p>
```

Keep the form fields, role select, submit handler, and modal links unchanged.

### Slice 3: Cypress public-shell updates

In `cypress/e2e/public-shell.cy.ts`:

- Replace the `/sign-up` route entry content assertions:
  ```ts
  cy.get("h1.card-title").should("contain", "Invite Only");
  cy.contains(
    "Basement of Stinkology is a private group. Ask a group admin for an invitation.",
  ).should("be.visible");
  cy.get('[data-cy="sign-up-sign-in-link"]')
    .should("be.visible")
    .and("have.attr", "href", "/sign-in");
  cy.get("form").should("not.exist");
  cy.get('input[name="email"]').should("not.exist");
  cy.get('input[name="password"]').should("not.exist");
  ```
- In `/sign-in` route content add:
  ```ts
  cy.contains(
    "Accounts are invite-only. Ask a group admin for an invitation.",
  ).should("be.visible");
  cy.get('[data-cy="invite-only-note"]')
    .should("be.visible")
    .and(
      "contain",
      "Accounts are invite-only. Ask a group admin for an invitation.",
    );
  cy.get('a[href="/sign-up"]').should("not.exist");
  cy.get('a[href="/password-reset"]').should("exist");
  ```
- In `/sign-in-with-email` route content add `cy.get('a[href="/sign-up"]').should("not.exist");` and `cy.get('a[href="/password-reset"]').should("exist");`.
- In `/password-reset` route content add `cy.get('a[href="/sign-up"]').should("not.exist");` and `cy.get('a[href="/sign-in"]').should("exist");`.
- Add a test `shows the invite-required alert on sign-in` that visits `/sign-in?error=InviteRequired`, asserts exact alert text `This account hasn't been invited. Ask a group admin for an invitation.` is visible, assert email/password inputs exist, and assert no `a[href="/sign-up"]`.
- Add a test `keeps password-reset sent state invite-only` that intercepts `POST /api/auth/password-reset` with status 204, visits `/password-reset`, types `person@example.com` into `input[name="email"]`, clicks `button[type="submit"]`, waits for the request, asserts `Please check your email for a reset password link.` is visible, asserts `a[href="/sign-in"]` exists, and asserts no `a[href="/sign-up"]`.
- Keep the existing public landing invite-only wording guard (`:517-522`), exact header/footer link assertions, hydration/console checks, and route loop unchanged.

## Data and interface shapes

- `User` Prisma model unchanged: `email` unique, `emailVerified` default false, `role` default `VIEWER`; no schema/migration change.
- Generated action link shape: `http(s)://<app host>/users/profile/action` plus original Firebase query params (`mode`, `oobCode`/`token`, etc.); invitation adds `email=<normalized invitee email>`; loopback uses `http`, non-local requires `AUTH_ORIGIN`, and other pathnames are preserved.
- `findExistingUserForSignIn(email, emailVerified)` returns the updated Prisma `User` for an existing email or `null`; it never creates or upserts.
- Provider `authorize` returns the existing updated user or `null`; unknown emails produce no Prisma writes.
- `POST /api/auth/sign-up` always throws 403 with `{ statusCode: 403, statusMessage: "Invite Only", data: { fieldErrors: {}, formErrors: ["Accounts are invite-only. Ask a group admin for an invitation."] } }` and no Firebase/email side effects.
- `GET /users/profile/action` verify-email outcomes: existing row -> `applyActionCode`, update row `emailVerified: true`, 302 `/email-verified?email=<url-encoded lowercased email>`; missing email or missing row -> 302 `/sign-in?error=InviteRequired` without `applyActionCode`, update, or create; invalid Firebase code -> 400 with `getErrorMessage(error.code)`; missing `oobCode`/`mode` still 400.
- `GET /users/profile/action?mode=signIn&...` still 302 `/sign-in-with-email?...` preserving query params; `mode=resetPassword` still redirects `/password-update?...`.
- Admin delete of a pending invite with no Firebase account resolves successfully after deleting Prisma rows, does not call `deleteUser`, and other errors still throw; delete of an existing Firebase account still deletes both.
- UI copy and markers: `/sign-up` heading `Invite Only`, sign-in link `data-cy="sign-up-sign-in-link"`, no form; `/sign-in` note `data-cy="invite-only-note"` and InviteRequired alert text; `/sign-in-with-email` and `/password-reset` have no Sign Up links; invite modal note `data-cy="invite-user-sign-in-note"`.

## Test cases

Unit tests use Vitest. T2-T3 fail before the helper exists. T4-T9 fail before implementation because provider gating, sign-up denial, and verify-email ordering/create removal do not exist; T7 asserts `findFirst` runs before `applyActionCode`, which current `action.get.ts:30-51` fails. T11 fails before the pending-invite delete guard exists. T1 fails before implementation on the updated `/users/profile/action` expectations; its non-Firebase custom-path half is regression coverage for preserved behavior. T10 invalid-code mapping and signIn redirect and T12 other-Firebase-error propagation are regression tests for preserved behavior. T13-T15 fail before the UI copy, link removal, alert, and sent-state changes. T16 is built-server and signed-in manual verification. Existing regression tests (email origin rules, admin invite rollback, admin edit/delete existing user, phase 1 suites) stay green.

1. **T1 `test/unit/email.util.spec.ts` path rewrite:** update all existing verification and invitation URL expectations to `/users/profile/action` covering configured origin, `AUTH_ORIGIN` with path, no-protocol origin, loopback localhost, IPv4 `127.0.0.1`, IPv6 `[::1]`, redacted-log local link, and invitation query email append. Add the non-Firebase custom-path preservation test. Assert query strings and email parameter are unchanged and paths are exact.
2. **T2 `test/unit/existing-user.spec.ts` existing user:** mock `~/services/prisma.server` with `user.findUnique`, `user.update`, `user.create`, `user.upsert`; `findUnique` resolves `{ id: "user-1", email: "person@example.com" }`, `update` resolves updated user. Call `findExistingUserForSignIn("person@example.com", true)`; assert returns updated user, `findUnique` called with `{ where: { email: "person@example.com" } }`, `update` called with `{ where: { id: "user-1" }, data: { emailVerified: true } }`, and create/upsert not called.
3. **T3 `test/unit/existing-user.spec.ts` missing user:** `findUnique` resolves null; assert returns null and update/create/upsert not called.
4. **T4 `test/unit/auth-providers.spec.ts` credentials provider:** mock `firebase/auth` `signInWithEmailAndPassword` to resolve `{ user: { email: "person@example.com", tenantId: "tenant-1", emailVerified: true } }`, mock `~/features/auth` `{ auth: {} }`, mock `~/server/utils/existing-user.server` `findExistingUserForSignIn`, mock prisma. Capture provider config via `NuxtAuthHandler` stub; call `credentials` provider `authorize({ email: "person@example.com", password: "password123" })`. Existing case: helper resolves user -> returns that user and helper called with `("person@example.com", true)`. Missing case: helper resolves null -> returns null. Assert prisma create/upsert not called in either case and `signInWithEmailAndPassword` called with auth/email/password.
5. **T5 `test/unit/auth-providers.spec.ts` email-link provider:** mock `signInWithEmailLink` similarly; call `email` provider `authorize({ email: "person@example.com", emailLink: "/sign-in-with-email?mode=signIn&oobCode=abc" })`. Existing and missing cases return the helper result; assert helper called with email/emailVerified, `signInWithEmailLink` called with auth/email/link, and no prisma create/upsert.
6. **T6 `test/unit/auth-sign-up.spec.ts` denial:** mock `firebase/auth` `createUserWithEmailAndPassword` and `~/utils/email.util` `sendEmailVerification` as spies; stub `defineEventHandler` pass-through and `createError` Error factory; import `~/server/api/auth/sign-up.post`; invoke default handler with `{}`. Assert rejects matching `{ statusCode: 403, statusMessage: "Invite Only", data: { fieldErrors: {}, formErrors: ["Accounts are invite-only. Ask a group admin for an invitation."] } }` and assert both Firebase and email spies were not called.
7. **T7 `test/unit/verify-email-action.spec.ts` existing verification:** mock `firebase/auth` `checkActionCode` resolving `{ data: { email: "Person@Example.com" } }` and `applyActionCode`, mock `~/features/auth` `{ auth: {}, getErrorMessage }`, mock prisma with `user.findFirst` resolving `{ id: "user-1" }`, `user.update`, `user.create`, stub globals `defineEventHandler`, `createError`, `sendRedirect` spy. Invoke handler with event path `/users/profile/action?oobCode=abc&mode=verifyEmail`. Assert `checkActionCode` called before `applyActionCode`, `findFirst` called before `applyActionCode` (using `invocationCallOrder`), and `applyActionCode` called before `update`; assert `findFirst` arguments are `{ where: { email: { equals: "person@example.com", mode: "insensitive" } }, select: { id: true } }`, `update` called with `{ where: { id: "user-1" }, data: { emailVerified: true } }`, `create` not called, and redirect `/email-verified?email=person%40example.com`.
8. **T8 `test/unit/verify-email-action.spec.ts` missing row:** `findFirst` resolves null; assert `applyActionCode`, `update`, and `create` not called, and redirect is `/sign-in?error=InviteRequired`.
9. **T9 `test/unit/verify-email-action.spec.ts` missing email:** `checkActionCode` resolves `{ data: {} }`; assert `checkActionCode` called, `applyActionCode`, `findFirst`, `update`, and `create` not called, and redirect is `/sign-in?error=InviteRequired`.
10. **T10 `test/unit/verify-email-action.spec.ts` invalid code and signIn mode (regression):** `checkActionCode` rejects a FirebaseError -> handler rejects with createError 400 statusMessage from mocked `getErrorMessage`, and `applyActionCode`/`update`/`create` not called; a separate handler call with path `?oobCode=xyz&mode=signIn` redirects to `/sign-in-with-email?oobCode=xyz&mode=signIn` without calling Firebase or Prisma.
11. **T11 `test/unit/admin-users.spec.ts` pending invite delete:** existing admin delete mocks; `findFirstOrThrow` returns `{ id: "user-2", email: "person@example.com" }`, `getUserByEmail` rejects `new FirebaseError({ code: "auth/user-not-found", message: "missing" })`; assert handler resolves undefined, Prisma transaction ran deleting watch-list rows and user, `getUserByEmail` called with email, and `deleteUser` not called.
12. **T12 `test/unit/admin-users.spec.ts` other Firebase delete error (regression):** `getUserByEmail` rejects `new FirebaseError({ code: "auth/internal-error", message: "boom" })`; assert handler rejects with that error and `deleteUser` not called. Existing admin invite success/rollback, edit, existing-user delete, and send-verification tests stay green.
13. **T13 `cypress/e2e/public-shell.cy.ts` sign-up and auth page copy:** updated route assertions from Code touchpoints pass inside the existing public-shell loop: `/sign-up` shows `Invite Only`, exact private-group copy, visible Sign In link to `/sign-in`, no form/email/password inputs; `/sign-in` shows exact invite-only note, no `/sign-up` link, Reset Password link exists; `/sign-in-with-email` and `/password-reset` have no `/sign-up` links and keep Reset Password/Sign In links. Header/footer exact links, landing no-invite copy guard, and 200/404 shell behavior remain green.
14. **T14 `cypress/e2e/public-shell.cy.ts` invite-required alert:** visit `/sign-in?error=InviteRequired`; assert exact alert `This account hasn't been invited. Ask a group admin for an invitation.` is visible, email/password inputs present, and no `a[href="/sign-up"]`.
15. **T15 `cypress/e2e/public-shell.cy.ts` password-reset sent state:** intercept POST `/api/auth/password-reset` 204; submit `person@example.com`; assert info `Please check your email for a reset password link.` visible, Sign In link exists, and no `a[href="/sign-up"]` in either sent state or form state.
16. **T16 built-server and signed-in manual QA flow:** built server `GET /users/profile/action?mode=signIn&oobCode=test` returns 302 to `/sign-in-with-email?mode=signIn&oobCode=test`; missing params returns 400; `POST /api/auth/sign-up` returns 403; a temporary uninvited Firebase credentials user with no Prisma row is rejected at `/sign-in` with the generic credentials error and leaves no Prisma row; a temporary uninvited email-link attempt through `/users/profile/action` redirects to `/sign-in-with-email` and is rejected without creating a Prisma row; verified-admin `POST /api/admin/users` creates a temp invite row with normalized email/role and invite link on `/users/profile/action`; the real dev invite link opens `/users/profile/action`, redirects to `/sign-in-with-email`, signs in the invited member with preserved role; admin invite modal shows helper copy; admin can delete a pending Prisma invite with no Firebase account and gets success; existing verified/unverified users sign in and verify; `/sign-up`, `/sign-in?error=InviteRequired`, `/password-reset` sent state copy matches; production host `/users/profile/action?mode=signIn&oobCode=test` returns 302 to `/sign-in-with-email?mode=signIn&oobCode=test` before cutover.

## Verification commands

Run from `/Users/chris/.local/share/opencode/worktree/5180d9/340-access-hardening-phase-2`; never print secrets. Record baseline before edits: `pnpm test` 53/53 passing.

1. Unit, typecheck, lint, build:

   ```bash
   pnpm test
   pnpm typecheck
   pnpm lint
   pnpm build
   ```

   Expected: `pnpm test` exits 0 with existing 53 tests plus all new unit tests passing; `pnpm typecheck` exits 0; `pnpm lint` exits 0; `pnpm build` exits 0.

2. Built-server route and API checks (source ignored local `.env` from the main checkout without printing secrets; run `.output/server/index.mjs` on free port 3011 with `PORT=3011 NODE_ENV=production AUTH_ORIGIN=http://localhost:3011/api/auth`):

   ```bash
   curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' \
     "http://localhost:3011/users/profile/action?mode=signIn&oobCode=test"
   curl -sS -o /dev/null -w '%{http_code}\n' \
     "http://localhost:3011/users/profile/action"
   curl -sS -o /dev/null -w '%{http_code}\n' -X POST \
     -H 'content-type: application/json' \
     --data '{"email":"temp-invite-check@example.com","password":"password123"}' \
     "http://localhost:3011/api/auth/sign-up"
   ```

   Expected: first returns `302 http://localhost:3011/sign-in-with-email?mode=signIn&oobCode=test`; second returns `400`; third returns `403` and no Prisma row is created for the temp email.

   Then run built-server real-account checks against the dev database/Firebase with temporary records and cleanup (never print secrets, emails, or tokens in output):
   - Uninvited credentials denial: create a temporary Firebase Auth user with a password and no Prisma row; attempt sign-in at `/sign-in` with that email/password; expect generic `Incorrect sign in credentials.`/`CredentialsSignin`, no Prisma row created for the temp email, and clean up the temp Firebase user.
   - Uninvited email-link denial: generate a Firebase sign-in link for the same uninvited temp email targeting `http://localhost:3011/users/profile/action`; open it; expect redirect to `/sign-in-with-email`, generic credential failure when submitting the link, no Prisma row created, and clean up.
   - Admin invite endpoint behavior: with a verified admin session, POST `/api/admin/users` for a temp email and role; expect a Prisma row with normalized email and requested role and invite delivery/logged link on `/users/profile/action`; open the real invite link, expect redirect to `/sign-in-with-email` and successful sign-in with role preserved; clean up the temp Prisma/Firebase user. Also create a temp Prisma invite row with no Firebase account, delete it through the admin delete handler/UI, and expect success with no 500; clean up.

3. Targeted Cypress public shell against built server on port 3011:

   ```bash
   pnpm exec cypress run --config baseUrl=http://localhost:3011 --spec cypress/e2e/public-shell.cy.ts
   ```

   Expected: all public-shell tests pass including new copy/alert/sent-state checks. Then run full Cypress with temp dev credentials/session token if available; expected all pre-existing 118 tests plus new tests pass (record skipped credential-gated specs if env is absent). Clean up any temp accounts/data.

4. Signed-in manual QA in dev (record results on #340, no emails/secrets in public output):
   - Verified admin: invite a new temp email; confirm modal helper copy; open real invite email; confirm link hits `/users/profile/action`, redirects to `/sign-in-with-email`, completes sign-in, and preserves invited role; delete a pending invited row that never signed in and confirm success; existing admin list/edit/delete/send-verification still works.
   - Existing verified viewer and unverified member: credentials sign-in works; unverified banner/resend works; verification email link lands `/users/profile/action`, applies once, and redirects `/email-verified`; phase 1 profile/event/watch-list flows unchanged.
   - Signed-out copy: `/sign-up` invite-only card, `/sign-in` note and no Sign Up link, `/sign-in?error=InviteRequired` alert, `/sign-in-with-email` and `/password-reset` no Sign Up links, landing/header/footer unchanged.
   - Pre-release production parity audit: authorized operator compares production Firebase and Prisma emails case-sensitively, separately counts lowercase-only matches, records only counts/domains in release report/audit, and sends any missing or case-mismatched addresses privately to admin; stop if any case mismatch (route #323) or unresolved legitimate missing account remains.
   - Pre-release production action-route check: run `curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "https://basementofstinkology.app/users/profile/action?mode=signIn&oobCode=test"` and expect `302 https://basementofstinkology.app/sign-in-with-email?mode=signIn&oobCode=test`; record only status and redirect URL in the release report, no PII or secrets. Stop cutover if it is not a 302 with that redirect.

## Docs and generated updates

- Update #340 with spec link, challenge verdict/confidence, decision overview, approval record, and report link as `write-spec` runs.
- Write `docs/specs/2026-12-25-private-group-access-phase-2.md` and report `docs/reports/write-spec-2026-12-25-private-group-access-phase-2.report.json`; challenge reports under `docs/reports/`.
- Release report/audit records parity audit counts/domains only, built-server uninvited provider/admin invite checks, dev invite verification, and production action-route redirect status; no emails or secrets.
- No glossary, ADR, Prisma schema, migration, generated client, infrastructure, README, or release-contract updates. Do not rewrite historical discovery/audit/plan records.

## Rollback and stop points

- **Rollback:** revert each slice's source/test files; no schema, migration, or data rollback. Reverting Slice 1 restores known-broken `/__/auth/action` links, and reverting Slice 2 reopens account creation; revert only with owner awareness. Slice 2 keeps the temporary `SignUpErrors` export until Slice 3 replaces the page and removes import/export together.
- **Stop and return to planning if:** a generated Firebase action path is not `/__/auth/action` in actual invites; preserving query params breaks action behavior; `/users/profile/action` does not redirect as expected; production `GET /users/profile/action?mode=signIn&oobCode=test` does not return 302 to `/sign-in-with-email?mode=signIn&oobCode=test` before cutover; a real dev invite link cannot complete sign-in; built-server uninvited credentials or email-link attempts succeed or write a Prisma row; admin invite endpoint behavior or pending-invite delete fails; any provider, verify-email, or discovered path still creates a Prisma user outside admin invite; verify-email calls `applyActionCode` for a missing row; admin delete swallows errors other than `auth/user-not-found`; existing Prisma member cannot sign in; production parity audit finds an unresolved missing account or any case-mismatched pair (route #323, do not normalize/merge); copy changes conflict with landing/header/footer link assertions; or implementation needs a schema, request flow, admin UI, or behavior outside the approved plan. Do not close #300 or widen scope into Google sign-in, email-link entry, neutral responses, or console/hosting changes.

## Open gaps

None. Pre-release parity audit and real dev invite-link sign-in remain scheduled stop-point validations in the approved plan; #300 stays open for broader sign-in work.
