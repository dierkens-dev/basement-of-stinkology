---
title: Make sign-in recoverable
status: superseded
date: 2026-12-21
---

# Make sign-in recoverable

## Source

- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- Plan: `docs/plans/2026-12-21-make-sign-in-recoverable.md` (active, approved 2026-12-21)
- Glossary and ADRs: `docs/adr/0001-google-sign-in-via-nextauth-oauth.md`; no glossary terms.

## Change summary

Mechanical translation of the approved plan:

- Move auth emails for password reset, email-link sign-in, verification, and invitation to the existing Mailjet transport from `Basement of Stinkology <noreply@basementofstinkology.app>`, with one shared action-link/origin helper.
- Normalize emails to lowercase on new writes and match existing rows case-insensitively across invite, sign-up, email-link, Google, password, and verify-email paths.
- Create the Prisma user row during sign-up; make the email-link credentials provider update existing rows only; keep password provider upsert for legacy Firebase-only accounts; make password reset use Firebase account existence.
- Add email-link sign-in request/resend/completion on `/sign-in-with-email`, with structured/error handling for `@sidebase/nuxt-auth` 0.6.7 and absolute action links.
- Add NextAuth Google OAuth provider mapped to existing Prisma accounts, with raw `profile.email_verified === true` enforcement, profile fill rules, and `token.sub` mapping.
- Add `_dmarc` TXT record (ops), Google OAuth env wiring in Cloud Run/Pulumi, README env and OAuth setup docs.
- No dependency upgrades in this spec.

## Code touchpoints

### 1. `src/utils/email.util.ts`

Current file exports `sendEmailVerification(email, host)` and `sendEmailInvitation(email, host)` using `adminAuth` and `transport`. Change it to export:

- `normalizeEmail(email: string): string`
  - Return `email.trim().toLowerCase()`.
- `findUserByEmail(email: string)`
  - `prisma.user.findFirst({ where: { email: { equals: normalizeEmail(email), mode: "insensitive" } } })`.
- `resolveAppOrigin(requestHost?: string): string`
  - If `process.env.AUTH_ORIGIN` is set: trim; if no `http://` or `https://` prefix prepend `https://`; parse with `new URL`; reject username/password, search, hash, or pathname other than `/` (empty normalized); require protocol `https:` unless hostname is exactly `localhost` where `http:` is allowed; reject `127.0.0.1` as an origin because Identity Platform authorizedDomains omit it; return `${url.protocol}//${url.host}` without trailing slash.
  - If `AUTH_ORIGIN` is unset: strip port from `requestHost` (lowercase); allow only `localhost` and return `http://${requestHost}`; otherwise throw `new Error("AUTH_ORIGIN is required outside localhost")`.
- `replaceActionOrigin(link: string, origin: string): URL`
  - Parse both; copy `protocol` and `host` from origin onto the action URL, preserving `pathname`, `search`, and `hash`.
- `sendAuthEmail(input: { to: string; subject: string; text: string; html?: string }): Promise<void>`
  - `transport.sendMail({ from: "Basement of Stinkology <noreply@basementofstinkology.app>", to, subject, text, html })`.
- `getSafeErrorLabel(error: unknown): string`
  - Return a string `code` when `error` is an object with string `code` (covers firebase-admin `FirebaseAuthError` and Firebase client errors); else `error instanceof Error ? error.name : "unknown"`. Never return error message or action URL.
- `sendEmailVerification(email: string, requestHost?: string): Promise<void>`
  - Use `normalizeEmail`, `resolveAppOrigin`, `adminAuth.generateEmailVerificationLink(normalized, { url: `${origin}/`, handleCodeInApp: false })`, `replaceActionOrigin`, and `sendAuthEmail`. Preserve existing subject/body copy from current `src/utils/email.util.ts:15-20`.
- `sendEmailInvitation(email: string, requestHost?: string): Promise<void>`
  - Use `normalizeEmail`, `resolveAppOrigin`, `adminAuth.generateSignInWithEmailLink(normalized, { url: `${origin}/`, handleCodeInApp: false })`, `replaceActionOrigin`, set `email` query param to normalized email, and `sendAuthEmail`. Preserve existing subject/body copy from current `src/utils/email.util.ts:41-46`.
- `sendPasswordReset(email: string, requestHost?: string): Promise<void>`
  - Use `normalizeEmail`, `resolveAppOrigin`, `adminAuth.generatePasswordResetLink(normalized, { url: `${origin}/`, handleCodeInApp: false })`, `replaceActionOrigin`, and `sendAuthEmail`.
  - Subject: `Reset your password for Basement of Stinkology`.
  - Text: `Hello,\n\nFollow this link to reset your Basement of Stinkology password for your ${normalized} account.\n\n${url.toString()}\n\nIf you didn't ask to reset your password, you can ignore this email.\n\nThanks,\nYour Basement of Stinkology team`.
- `sendSignInLink(email: string, requestHost?: string, callbackUrl?: string): Promise<void>`
  - Use `normalizeEmail`, `resolveAppOrigin`, `adminAuth.generateSignInWithEmailLink(normalized, { url: `${origin}/`, handleCodeInApp: false })`, `replaceActionOrigin`.
  - Set `email` query param to normalized email. If `callbackUrl` is provided and starts with `/` and not `//`, set `callbackUrl` query param.
  - Subject: `Sign in to Basement of Stinkology`.
  - Text: `Hello,\n\nUse this link to sign in to Basement of Stinkology:\n\n${url.toString()}\n\nThis link can only be used once and expires soon. If you didn't request this, you can ignore this email.\n\nThanks,\nYour Basement of Stinkology team`.

### 2. `src/features/auth/sign-in-link.post.schema.ts` (new) and `src/features/auth/index.ts`

Add schema:

```ts
export const signInLinkPostSchema = z.object({
  email: emailSchema,
  callbackUrl: z
    .string()
    .refine((value) => value.startsWith("/") && !value.startsWith("//"), {
      message: "Must be a local path.",
    })
    .optional(),
});
export type SignInLinkPostBody = z.infer<typeof signInLinkPostSchema>;
export type SignInLinkPostErrors = z.inferFlattenedErrors<
  typeof signInLinkPostSchema
>;
```

Export the schema and types from `src/features/auth/index.ts`.

### 3. `src/server/api/auth/sign-in-link.post.ts` (new)

- Use `defineValidatedEventHandler(signInLinkPostSchema, async (event) => { ... })`.
- Read `{ email, callbackUrl }`; `const existing = await findUserByEmail(email)`.
- If `existing` found, call `await sendSignInLink(existing.email, getRequestHost(event), callbackUrl)` inside try/catch. Log only `getSafeErrorLabel(error)` (no client-only `instanceof FirebaseError` assumption), never the action URL, oobCode, or raw error object.
- Always call `sendNoContent(event)` (204) after valid body validation, including unknown email, origin config failure, and delivery failures.

### 4. `src/server/api/auth/password-reset.post.ts`

- Replace Firebase `sendPasswordResetEmail(auth, email)` with `sendPasswordReset(email, getRequestHost(event))`.
- Catch all errors (Firebase/Mailjet/origin plain Error), log only `getSafeErrorLabel(error)`, and return 204 via `sendNoContent(event)` for every valid email body. Invalid body still returns 400 from `defineValidatedEventHandler`.

### 5. `src/server/api/auth/sign-up.post.ts`

- Import `normalizeEmail`, `findUserByEmail`, `sendEmailVerification`, and `prisma`.
- Normalize `email` before Firebase `createUserWithEmailAndPassword(auth, normalizedEmail, password)`.
- After Firebase user creation, `const existing = await findUserByEmail(normalizedEmail)`; if absent, `await prisma.user.create({ data: { email: normalizedEmail } })`. Preserve existing row (role/profile) without update.
- Call `sendEmailVerification(normalizedEmail, getRequestHost(event))` and `sendNoContent(event)`.

### 6. `src/server/api/admin/users/index.post.ts`

- Normalize `body.email` with `normalizeEmail`.
- Check `await findUserByEmail(normalizedEmail)` before create; if found, throw `createError({ statusCode: 400, statusMessage: "Bad Request", data: { formErrors: [], fieldErrors: { email: ["A user with this email already exists."] } } })`.
- Create user with `{ ...body, email: normalizedEmail }`.
- Call `sendEmailInvitation(user.email, getRequestHost(event))`.

### 7. `src/server/routes/users/profile/action.get.ts`

- In `mode === "verifyEmail"`, preserve the existing `if (data.email)` guard, and replace `prisma.user.update({ where: { email: data.email }, ... })` with:
  - Inside `if (data.email)`: `const existing = await findUserByEmail(data.email)` (import from `~/utils/email.util`).
  - If `existing`, update by `id` with `{ emailVerified: true }` and set redirect `email` param to `existing.email`; if no existing row, skip Prisma update and still redirect with `data.email`.
  - If `data.email` is absent, skip Prisma update and redirect without `email` param as before.
- Leave `resetPassword` and `signIn` redirect destinations unchanged.

### 8. `src/server/api/auth/[...].ts`

- Import `GoogleProvider` from `next-auth/providers/google` (use the same default-interop pattern as `CredentialsProvider` if required by build/types), `normalizeEmail`, `findUserByEmail`, and `sendEmailVerification` from `~/utils/email.util`.
- Build provider list conditionally:
  - `const googleClientId = process.env.BOS_GOOGLE_CLIENT_ID;`
  - `const googleClientSecret = process.env.BOS_GOOGLE_CLIENT_SECRET;`
  - Include `GoogleProvider({ clientId: googleClientId, clientSecret: googleClientSecret })` only when both are non-empty strings.
- Add `signIn` callback:
  - If `account?.provider !== "google"`, return `true`.
  - Read raw profile as `{ email?: unknown; email_verified?: unknown; name?: unknown; picture?: unknown }`.
  - If `email_verified !== true` or `typeof email !== "string"`, return `"/sign-in?error=GoogleNoAccount"`.
  - `const existing = await findUserByEmail(email)`; if absent, return `"/sign-in?error=GoogleNoAccount"`.
  - Build update data: `emailVerified: true` if not already true; `name: profile.name` only when existing.name is null/empty and profile.name is non-empty string; `avatar: profile.picture` only when existing.avatar is null/empty and profile.picture is non-empty string.
  - If update data has keys, update existing row by `id` and use updated row; otherwise use `existing` unchanged. Set `user.id = (updated ?? existing).id`; return `true`. Repeated sign-in for a complete profile must succeed without update.
- Update `jwt` callback to set `token.sub = user.id` when `account?.provider === "google" && user?.id`; otherwise return token unchanged.
- Keep `session` callback unchanged (Prisma lookup by `token.sub`).
- Password `credentials` provider:
  - Normalize email; call Firebase password sign-in with normalized email.
  - `const firebaseEmail = normalizeEmail(userCredential.user.email)`.
  - `const existing = await findUserByEmail(firebaseEmail)`.
  - If existing, update by id `{ emailVerified: existing.emailVerified || userCredential.user.emailVerified }`; else create Prisma row with `{ email: firebaseEmail, emailVerified: userCredential.user.emailVerified }` (legacy Firebase-only compatibility). This preserves true verification set by Google when Firebase reports unverified.
  - Keep `sendEmailVerification(firebaseEmail, req?.headers?.host)` only when the updated/saved user's `emailVerified` is false.
- Email `credentials` provider:
  - Normalize email; `const existing = await findUserByEmail(normalizedEmail)`; if absent return `null`.
  - Call `signInWithEmailLink(auth, normalizedEmail, emailLink)`; verify `normalizeEmail(userCredential.user.email) === normalizeEmail(existing.email)` else return `null`.
  - Update existing row by id `{ emailVerified: userCredential.user.emailVerified }`; return updated user. Never call `prisma.user.upsert` or create.

### 9. UI pages

- `src/pages/sign-in.vue`:
  - Fetch providers with `const { data: providers } = await useFetch("/api/auth/providers")` (or equivalent) and only render Google button when `providers.value?.google` exists; missing provider config hides the button instead of producing a dead click/no-error redirect.
  - Add `handleGoogleSignIn` using `useAuth().signIn("google", { callbackUrl: typeof query.callbackUrl === "string" ? query.callbackUrl : "/" })`, with `isGoogleSubmitting` state.
  - Render a button above the credentials form when provider exists: `<button type="button" class="btn btn-outline w-full mb-3" :disabled="isGoogleSubmitting" @click="handleGoogleSignIn">Sign in with Google</button>`.
  - Add error messages in template:
    - existing `CredentialsSignin` message unchanged,
    - `GoogleNoAccount`: `No account found for that Google email. Ask for an invite or sign in with your password.`,
    - any other truthy `query.error` except literal string `"undefined"` (including NextAuth `Callback`, `OAuthSignin`, `OAuthCallback`, `OAuthCreateAccount`, `AccessDenied`, `Configuration`, `Verification`): `Sign in could not be completed. Try again.` This covers Google consent denial/cancellation which NextAuth returns as `error=Callback`.
    - ignore missing or literal string `"undefined"` error query emitted on normal sign-out/unauthenticated redirects; do not show a false error there.
  - Add link `Email me a sign-in link` to `/sign-in-with-email` in `AuthCardLinks`.
  - Do not add Google/sign-in-link changes to `/sign-up`.
- `src/pages/sign-in-with-email.vue`:
  - Determine link mode: `const linkMode = computed(() => typeof query.oobCode === "string" && query.mode === "signIn")`.
  - Request mode (no link params): show email form with existing validation schema; compute `safeCallbackUrl` only if `query.callbackUrl` starts with `/` and not `//`, otherwise omit it. Submit `$fetch("/api/auth/sign-in-link", { method: "POST", body: { email, callbackUrl: safeCallbackUrl } })`.
  - On request success, show neutral confirmation: `If an account exists for that email, check your inbox for a sign-in link. It may take a minute, and check spam too.` Store submitted email for resend and show a `Resend link` button that posts the same body again, plus a link back to `/sign-in`.
  - Map FetchError validation errors using `readFetchError` and `setErrors`; map other errors to `Could not send link. Try again.`.
  - Completion mode: on mount once when `linkMode` and `query.email` string, call `completeSignIn()` with loading state:
    - `const emailLink = window.location.href;`
    - `const result = await signIn("email", { email: query.email, emailLink, callbackUrl: typeof query.callbackUrl === "string" ? query.callbackUrl : "/", redirect: false })` inside try/catch.
    - If thrown, or `!result`, or `result.error`, or `!result.url`, show `This sign-in link is invalid or expired. Request a new link.` with a link to `/sign-in-with-email` (request form). Do not redirect to `/sign-in?error=CredentialsSignin`.
    - On success navigate with `window.location.href = result.url` (NextAuth returns an absolute URL; Nuxt `navigateTo` rejects external URLs by default without `{ external: true }`). This also supports a full browser reload into the authenticated session.
  - If `linkMode` is true but `query.email` is missing, show the invalid/expired error and request-new-link link without calling `signIn`.
  - Change visible title/head to `Sign In - Basement of Stinkology` or keep existing acceptable.
- `src/pages/password-reset.vue`:
  - Success copy becomes `If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.` Keep Sign In/Sign Up links and Reset Password form unchanged.

### 10. Infrastructure, callers, and docs

- `src/server/api/admin/users/[id]/send-verification-email.post.ts`:
  - Existing caller of `sendEmailVerification(user.email, host)`; no code change required if helper accepts optional requestHost string, but list it as caller and include regression check for sending verification email from admin users page.
- `infrastructure/app/compute/web-cloud-run.ts`:
  - Add `const BOS_GOOGLE_CLIENT_ID = config.getSecret("BOS_GOOGLE_CLIENT_ID");` and `const BOS_GOOGLE_CLIENT_SECRET = config.getSecret("BOS_GOOGLE_CLIENT_SECRET");` near existing config reads.
  - Add Cloud Run env entries `{ name: "BOS_GOOGLE_CLIENT_ID", value: BOS_GOOGLE_CLIENT_ID }` and `{ name: "BOS_GOOGLE_CLIENT_SECRET", value: BOS_GOOGLE_CLIENT_SECRET }` in the container env array.
- Pulumi stack setup steps (human prerequisite, not committed secret values):
  - `pnpm pulumi config set --secret BOS_GOOGLE_CLIENT_ID <client-id> --stack dev`
  - `pnpm pulumi config set --secret BOS_GOOGLE_CLIENT_SECRET <client-secret> --stack dev`
  - Repeat for `--stack production`.
- Google OAuth callback origin verification:
  - Do not change `nuxt.config.ts auth.baseUrl` unless verification shows wrong provider/callback origins.
  - Verify `/api/auth/providers` in dev and production uses `https://dev.basementofstinkology.app/...` and `https://basementofstinkology.app/...` provider URLs matching the Google OAuth redirect URIs. If origins are wrong, stop and route origin config back to planning before release.
- `README.md`:
  - Add `BOS_GOOGLE_CLIENT_ID=<google-oauth-client-id>` and `BOS_GOOGLE_CLIENT_SECRET=<google-oauth-client-secret>` to the `.env` block.
  - Add a short Google OAuth setup note: project `basement-of-stinkology`, OAuth consent screen app name, app logo, and support email, scopes `openid email profile`, publishing/test-user handling, web client authorized JavaScript origins:
    - `http://localhost:3000`
    - `https://dev.basementofstinkology.app`
    - `https://basementofstinkology.app`
  - And redirect URIs:
    - `http://localhost:3000/api/auth/callback/google`
    - `https://dev.basementofstinkology.app/api/auth/callback/google`
    - `https://basementofstinkology.app/api/auth/callback/google`
- DMARC ops step (Cloud DNS `bos-zone`):
  - Create if absent: `gcloud --configuration=bos dns record-sets create _dmarc.basementofstinkology.app. --zone=bos-zone --type=TXT --ttl=300 --rrdatas='"v=DMARC1; p=none;"'`.
  - If record exists, update with `record-sets update` preserving other values.

## Data and interface shapes

- Prisma schema: no migration or field change. User row has `email` unique case-sensitive text, `emailVerified` boolean default false, optional `name`, `nickname`, `avatar`, `role` default VIEWER.
- Email normalization contract:
  - New writes: admin invite, sign-up Prisma row, password provider fallback create use `normalizeEmail` lowercase.
  - Existing mixed-case rows are never rewritten by this change; all lookups use `findUserByEmail` case-insensitive and updates use row `id`.
- `POST /api/auth/sign-in-link`
  - Request JSON: `{ email: string, callbackUrl?: "/local/path" }`.
  - Validation error: 400 with validated-handler shape `{ data: { formErrors: string[], fieldErrors: Record<string, string[]> } }`. Direct API callers with `callbackUrl: "//evil.example"` get 400; UI sanitizes and omits unsafe callbackUrl before sending.
  - Valid email (existing, unknown, delivery failure, origin config failure): 204 empty body; failures log safe code/name only.
- `POST /api/auth/password-reset`
  - Request JSON: `{ email: string }`.
  - Invalid email: 400 validated-handler shape.
  - Valid email (existing Firebase, Prisma-only/unknown, delivery failure): 204 empty body. No Firebase error messages in response body.
- Google OAuth error query param:
  - Unknown or unverified Google profile: `/sign-in?error=GoogleNoAccount`.
  - NextAuth OAuth/library errors use existing query error and generic sign-in message.
- Session JWT: for Google sessions `token.sub` is the Prisma user UUID, matching existing password/email-link sessions.
- Action links:
  - Origin from normalized `AUTH_ORIGIN` or localhost request-host fallback.
  - Paths remain `/users/profile/action` with original query params; email sign-in links additionally include `email` and optional local `callbackUrl`.

## Test cases

Unless marked regression guard, each case states its assertion and how it fails before this change.

1. **Origin normalization, deployed value.** `POST /api/auth/sign-in-link` in local dev with `AUTH_ORIGIN=basementofstinkology.app` and `Host: evil.example`; resulting email link starts with `https://basementofstinkology.app/` and keeps `/users/profile/action`. Before: endpoint 404 and old helpers trust request host.
2. **Origin normalization, localhost fallback.** With `AUTH_ORIGIN` unset, `POST /api/auth/sign-in-link` via `Host: localhost:3000` produces `http://localhost:3000/...`; before: endpoint 404 (old verification/invite helpers alone would pass, so use new endpoint for regression proof).
3. **Origin fail closed and spoofed Host.** With `AUTH_ORIGIN` unset and `Host: basementofstinkology.app`, sign-in-link/reset returns 204, sends no email, logs safe `Error`/config label; with `AUTH_ORIGIN=basementofstinkology.app` and Host `evil.example`, email link uses configured origin. Before: endpoint 404 or raw host trusted.
4. **Password reset existing Firebase account.** POST `/api/auth/password-reset` for registered Firebase email returns 204; Mailjet email arrives from `Basement of Stinkology <noreply@basementofstinkology.app>` with SPF/DKIM/DMARC pass; link `/users/profile/action?mode=resetPassword...` redirects 302 to `/password-update`; completing reset works. Before: sender was `firebaseapp.com` and landed in Gmail spam.
5. **Password reset unknown and Prisma-only emails.** POST for unknown email and for a Prisma-only invited email with no Firebase user both return 204 same body, send no email; invalid email format returns 400. Before: unknown returned Firebase "no user record" error.
6. **Legacy Firebase-only recovery.** A Firebase account with no Prisma row can request reset, reset password, and sign in with password; Prisma row is created with normalized email and `emailVerified` from Firebase. Before: reset path did not create/test Prisma row on sign-in; assertions fail for new Mailjet reset and normalized row.
7. **Sign-up creates Prisma row.** POST `/api/auth/sign-up` with mixed-case `NewUser@Example.com` creates Prisma row `newuser@example.com`, default VIEWER, `emailVerified: false`; verification link updates row by id and routes `/email-verified`. Before: no Prisma row created at sign-up and verify action's update by email fails.
8. **Invite normalization and case-variant rejection.** Admin invite with `Friend@Example.com` stores `friend@example.com`; inviting `FRIEND@example.com` returns 400 field error and does not create a second row; invite email sends via Mailjet. Before: raw email stored and case-variant duplicate could create second row.
9. **Invited row preservation at sign-up (regression guard).** Sign-up with email matching an existing invited EDITOR row that has name/avatar preserves role, name, avatar, and stored email; only Firebase user is created; no duplicate Prisma row. This already passes before implementation because current sign-up does not touch Prisma; it is a regression guard for the new sign-up lookup/create path while Test 7 covers the new-row creation that fails before.
10. **Mixed-case existing row matching.** Pre-existing Prisma row `Friend@Example.com` matches `friend@example.com` across sign-in-link request, email-link completion, Google sign-in, password sign-in, sign-up preservation, and verify-email action without duplicate row or changed email spelling. Before: exact/case-sensitive lookups miss row or create duplicates.
11. **Email-link request existing account.** POST `/api/auth/sign-in-link` for existing Prisma email returns 204; Mailjet email arrives from domain sender with link containing `email` query param; `/users/profile/action?mode=signIn...` redirects to `/sign-in-with-email`. Before: endpoint 404.
12. **Email-link request unknown and resend.** Unknown email returns 204 same body, no email. On confirmation view, Resend link posts again for stored email, sends another email, and keeps neutral confirmation. Before: no request/resend UI or endpoint.
13. **Email-link invalid/expired/reused link ends.** Opening `/sign-in-with-email?mode=signIn&oobCode=invalid&email=<existing>` stays on `/sign-in-with-email`, displays `This sign-in link is invalid or expired. Request a new link.`, shows request-new-link path, does not redirect to `/sign-in?error=CredentialsSignin`, and throws no uncaught error. Reused link behaves the same. Before: completion uses default redirect and shows sign-in error page.
14. **Email-link missing email param.** Opening `/sign-in-with-email?mode=signIn&oobCode=valid-without-email` shows the invalid/expired message and request-new-link path without calling `signIn`. Before: page assumes email and has no error path.
15. **Email-link success and client navigation.** Valid link completes with `redirect: false`, receives absolute result URL, and navigates with `window.location.href = result.url` (no Nuxt external-URL error) to callback URL or `/`; Prisma `emailVerified` updates on existing row. Before: no redirect:false handling/navigation.
16. **Email provider rejects non-Prisma account.** A valid Firebase email sign-in link for an email absent from Prisma fails completion and creates no Prisma row. Before: email provider upsert created a row.
17. **Delivery failure neutral and token-free logs.** With Mailjet credentials invalid in local dev, POST reset and sign-in-link for valid email return 204 neutral body; logs show only safe code/name and contain no `/users/profile/action`, `oobCode`, `apiKey`, or action URL. Before: reset errors surfaced/returned Firebase messages and no shared safe logger.
18. **Google provider config and unknown/unverified profiles.** `/api/auth/providers` lists `google` when both envs are set and omits it when missing; `/sign-in` hides Google button when provider is missing. Google callback for unknown email, missing `email_verified`, `email_verified: false`, or non-boolean value returns `/sign-in?error=GoogleNoAccount` with message and makes zero Prisma writes. Before: Google provider absent and assertions fail.
19. **Google existing account mapping and repeat sign-in.** Existing Prisma user signs in with Google: session user role/email/id preserved, `emailVerified` becomes true, empty `name`/`avatar` filled from Google, existing values untouched, mixed-case email matched without duplicate, `token.sub` equals Prisma id. Signing in again with already-complete profile succeeds unchanged. Before: no Google provider.
20. **Google OAuth cancellation/denial alert.** Cancelling/denying the Google consent screen returns to `/sign-in?error=Callback` (NextAuth's actual denial error) and displays `Sign in could not be completed. Try again.` without session; normal sign-out `error=undefined` displays no false error. Missing provider config hides the button. Before: no Google button/error mapping and generic mapping would show false sign-out error.
21. **DMARC record and regression checks.** `dig +short TXT _dmarc.basementofstinkology.app` returns `"v=DMARC1; p=none;"`; existing email/password sign-in, invitation email, verification email from admin users page (`send-verification-email.post.ts`), and verification flow still work after shared helper changes. Before: DMARC missing.
22. **Origin/action-route callbackUrl safety.** Sign-in/reset links keep `/users/profile/action`; generated sign-in link preserves safe local `callbackUrl` (`/movies`); UI omits unsafe `//evil.example`; direct API call with `callbackUrl: "//evil.example"` returns 400 fieldError on `callbackUrl`. Before: no callbackUrl handling/helper.
23. **Sign-in entry link and neutral reset copy.** `/sign-in` displays `Email me a sign-in link` link that navigates to `/sign-in-with-email`; submitting `/password-reset` shows `If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.` with Sign In/Sign Up links. Before: `/sign-in` has no email-link entry and reset copy says `Please check your email for a reset password link.` without spam hint.
24. **Malformed/disallowed AUTH_ORIGIN values.** With `AUTH_ORIGIN` set to each of `https://user:pass@basementofstinkology.app`, `https://basementofstinkology.app/foo`, `https://basementofstinkology.app/?x=1`, `https://basementofstinkology.app/#x`, `http://basementofstinkology.app`, `http://127.0.0.1:3000`, or `https://127.0.0.1:3000`, POST sign-in-link/reset for valid email returns 204, sends no email, and logs safe Error/config label; control `AUTH_ORIGIN=http://localhost:3000` is allowed and produces a localhost link. Before: no origin validation helper exists.
25. **Google-then-password preserves verification.** Existing member with Prisma `emailVerified: true` from Google sign-in later signs in with password while Firebase reports `emailVerified: false`: Prisma stays `emailVerified: true`, no verification email is sent, and session/POST permissions remain valid. Before: password provider would write false and trigger verification email.
26. **Unset-origin 127.0.0.1 fallback fails closed.** With `AUTH_ORIGIN` unset and `Host: 127.0.0.1:3000`, POST sign-in-link/reset for valid email returns 204, sends no email, and logs safe Error/config label; before: endpoint 404/no origin helper.

## Verification commands

- `pnpm build` - expected exit 0 (existing warnings allowed).
- `pnpm typecheck` - existing baseline fails with pre-existing errors; do not use as pass gate, inspect output for new errors in touched files.
- Local API/origin smoke with `pnpm dev`:
  - `curl -i -X POST http://localhost:3000/api/auth/sign-in-link -H 'Content-Type: application/json' -d '{"email":"friend@example.com"}'` - expected 204 for valid email (tests 1, 11).
  - `curl -i -X POST http://localhost:3000/api/auth/sign-in-link -H 'Content-Type: application/json' -d '{"email":"not-an-email"}'` - expected 400 (test 1 validation).
  - `curl -i -X POST http://localhost:3000/api/auth/sign-in-link -H 'Content-Type: application/json' -d '{"email":"friend@example.com","callbackUrl":"//evil.example"}'` - expected 400 fieldError on `callbackUrl`; with `/movies` expected 204 and email link includes `callbackUrl=%2Fmovies` (test 22).
  - With `AUTH_ORIGIN` unset: `curl -i -X POST http://localhost:3000/api/auth/password-reset -H 'Host: basementofstinkology.app' -H 'Content-Type: application/json' -d '{"email":"friend@example.com"}'` - expected 204, no email, log label `Error`/config (test 3).
  - With `AUTH_ORIGIN=basementofstinkology.app`: `curl -i -X POST http://localhost:3000/api/auth/sign-in-link -H 'Host: evil.example' -H 'Content-Type: application/json' -d '{"email":"friend@example.com"}'` - expected 204; received email link uses `https://basementofstinkology.app` and `/users/profile/action` (tests 1, 3).
  - With `AUTH_ORIGIN` unset and `Host: localhost:3000`, sign-in-link email link uses `http://localhost:3000` (test 2).
  - Malformed origin loop: with `AUTH_ORIGIN` set to `https://user:pass@basementofstinkology.app`, `https://basementofstinkology.app/foo`, `https://basementofstinkology.app/?x=1`, `https://basementofstinkology.app/#x`, `http://basementofstinkology.app`, `http://127.0.0.1:3000`, and `https://127.0.0.1:3000`, POST sign-in-link/reset for a valid email each returns 204, sends no email, and logs only safe `Error`/config label; then with `AUTH_ORIGIN=http://localhost:3000` request sends a localhost link (test 24).
  - Unset-origin localhost vs 127.0.0.1: with `AUTH_ORIGIN` unset and `Host: 127.0.0.1:3000`, POST sign-in-link/reset for a valid email returns 204, sends no email, and logs safe `Error`/config label (test 26).
  - `curl -i -X POST http://localhost:3000/api/auth/password-reset -H 'Content-Type: application/json' -d '{"email":"missing@example.com"}'` - expected 204 no Firebase error body (test 5).
  - `curl -i -X POST http://localhost:3000/api/auth/sign-in-link -H 'Content-Type: application/json' -d '{"email":"missing@example.com"}'` - expected 204 same body as existing and no email arrives (test 12).
  - Password-reset existing registered Firebase account: `curl -i -X POST http://localhost:3000/api/auth/password-reset -H 'Content-Type: application/json' -d '{"email":"<registered-firebase-email>"}'` - expected 204; Mailjet email arrives in Gmail inbox (not spam); `.eml` sender is `Basement of Stinkology <noreply@basementofstinkology.app>` and SPF/DKIM/DMARC pass; link `/users/profile/action?mode=resetPassword...` returns 302 to `/password-update`; completing reset works (test 4).
  - Prisma-only invited reset: seed a Prisma row `invited-noauth@example.com` with no Firebase Auth user; POST password-reset returns 204 and no email arrives (test 5).
- Local delivery-failure smoke: run dev with invalid `BOS_MAILJET_API_KEY`/`BOS_MAILJET_API_SECRET`, POST reset and sign-in-link for valid email; expect 204 neutral and server log contains only safe code/name with no action URL/oobCode/apiKey (test 17).
- Prisma/account checks in local dev with `.env` loaded:
  - Sign up via UI or `curl -i -X POST http://localhost:3000/api/auth/sign-up -H 'Content-Type: application/json' -d '{"email":"NewUser@Example.com","password":"password123"}'`; then `node --env-file=.env -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.findMany({where:{email:{equals:'newuser@example.com',mode:'insensitive'}},select:{email:true,role:true,emailVerified:true}}).then(r=>{console.log(JSON.stringify(r));return p.\$disconnect()})"` - expected one row `newuser@example.com`, role `VIEWER`, `emailVerified:false`. Then open the verification email link from that sign-up; expected redirect to `/email-verified?email=newuser@example.com` and same DB query shows `emailVerified:true` on that row (test 7).
  - Invited row preservation: create/keep an existing Prisma row `invited@example.com` with role `EDITOR`, name, avatar; POST sign-up for same email; query with `node --env-file=.env -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.findMany({where:{email:{equals:'invited@example.com',mode:'insensitive'}},select:{email:true,role:true,name:true,avatar:true,emailVerified:true}}).then(r=>{console.log(JSON.stringify(r));return p.\$disconnect()})"` and expect one row with role `EDITOR`, name/avatar preserved, no duplicate (test 9).
  - Admin invite normalization: as admin in browser `/admin/users/invite-user`, invite `Friend@Example.com`; query row email equals `friend@example.com`; invite `FRIEND@example.com` and expect 400 field error, one row; received invite email link routes `/users/profile/action?mode=signIn...` -> 302 `/sign-in-with-email` and completing sign-in preserves assigned role (tests 8, 21).
  - Mixed-case existing row: seed or have row `Friend@Example.com`; POST sign-in-link for `friend@example.com` returns 204 and sends email; complete link from another browser; password sign-in and verify-email link work; Google sign-in matches same row; no duplicate `friend@example.com` row after all (test 10).
  - Legacy Firebase-only: in dev create a Firebase Auth user for `legacy@example.com` without a Prisma row (use dev Firebase console/admin script); POST password-reset, complete reset, sign in with password; DB query shows new normalized row with `emailVerified` from Firebase (test 6).
  - Non-Prisma email-link rejection: in dev generate an email-link for `notprisma@example.com` via dev Firebase Admin or reuse a Firebase-only user's sign-in link; complete link; expect failure page and DB query returns zero rows (test 16).
- Email-link UI browser checks:
  - Entry link and reset copy: on `/sign-in`, confirm `Email me a sign-in link` link navigates to `/sign-in-with-email`; submit `/password-reset` and confirm neutral text includes spam-folder hint and Sign In/Sign Up links (test 23).
  - Unsafe callbackUrl UI sanitation: open `/sign-in-with-email?callbackUrl=//evil.example`, submit an existing email, confirm request succeeds (no 400 fieldError) and received email link does not contain `callbackUrl` (test 22).
  - Request/resend: existing account `/sign-in-with-email` submit, check Gmail, inspect `.eml` sender `Basement of Stinkology <noreply@basementofstinkology.app>`, headers SPF/DKIM/DMARC pass, link includes `email`; click Resend and confirm second email (tests 11, 12).
  - Invalid/expired/reused link: open `/sign-in-with-email?mode=signIn&oobCode=invalid&email=<existing>` and a reused link; expect stay on page, message `This sign-in link is invalid or expired. Request a new link.`, no redirect to `/sign-in?error=CredentialsSignin`, no uncaught console error (test 13).
  - Missing email param: open `/sign-in-with-email?mode=signIn&oobCode=valid-without-email`; expect invalid/expired message and request-new-link path, no signIn call (test 14).
  - Success: open valid delivered link on desktop and another browser/device; expect client navigation to callback URL or `/`, signed in, row `emailVerified` true (test 15).
  - Regression: existing email/password sign-in and admin send-verification-email modal work and email routes `/email-verified` (test 21).
- Google OAuth checks (dev and production after human OAuth/consent setup):
  - Local dev with Google env vars unset: `/sign-in` hides Google button; `/api/auth/providers` omits `google`; clicking is impossible (test 18).
  - `curl -s https://dev.basementofstinkology.app/api/auth/providers` and `curl -s https://basementofstinkology.app/api/auth/providers` - both list `google`; `signinUrl`/`callbackUrl` for providers start with the matching `https://` host and match registered redirect origins (test 18, callback origin check).
  - Unknown Google account and unverified branch: sign in with a Google account/email absent from Prisma, expect `/sign-in?error=GoogleNoAccount` and message; exercise/stub `profile.email_verified` not `true` in dev and assert same error and zero Prisma writes (test 18).
  - Existing account: sign in with existing Prisma account; verify profile page `emailVerified`, role/name/avatar rules, mixed-case match, reload to confirm repeat sign-in works unchanged; cancel consent once and confirm redirect is `/sign-in?error=Callback` with generic error alert; confirm normal sign-out shows no error (tests 19, 20).
  - Google-then-password: sign in with Google to set `emailVerified:true`, then sign out and sign in with password while Firebase still reports unverified; DB query shows `emailVerified:true`, no verification email sent, and POST action permission remains (test 25).
- Logs: `gcloud --configuration=bos logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="bos-web-service-a1b0a08"' --limit=50 --format='value(textPayload)'` (use `bos-web-service-180a962` for dev) - expected no action URLs, oobCode, apiKey, or raw token values in failure logs (test 17).
- Ops/deployed checks:
  - Before releasing Slice 2, recheck tenant flags read-only: `TOKEN=$(gcloud --configuration=bos auth print-access-token); curl -sS -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: basement-of-stinkology" 'https://identitytoolkit.googleapis.com/v2/projects/basement-of-stinkology/tenants?alt=json' | python3 -c 'import sys,json; d=json.load(sys.stdin); print({t["displayName"]: t.get("enableEmailLinkSignin") for t in d["tenants"]})'` - expected both `development` and `production` True.
  - `dig +short TXT _dmarc.basementofstinkology.app` - expected `"v=DMARC1; p=none;"` (test 21).
  - `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' 'https://basementofstinkology.app/users/profile/action?mode=signIn&oobCode=test'` - expected 302 to `/sign-in-with-email`.
  - Non-printing Pulumi secret check after human setup: `for stack in dev production; do for key in BOS_GOOGLE_CLIENT_ID BOS_GOOGLE_CLIENT_SECRET; do pnpm pulumi config get "$key" --stack "$stack" >/dev/null 2>&1 && echo "$stack $key set" || echo "$stack $key MISSING"; done; done` - expected `set` for all four; output must not print any secret value.

## Docs and generated updates

- `README.md`: env vars `BOS_GOOGLE_CLIENT_ID`, `BOS_GOOGLE_CLIENT_SECRET`; note existing `BOS_MAILJET_API_KEY`/`BOS_MAILJET_API_SECRET` are needed for local email delivery checks; Google OAuth setup note with consent screen app name, app logo, support email, scopes `openid email profile`, test-user/publishing note, authorized JavaScript origins for localhost/dev/production, and redirect URIs for localhost/dev/production.
- Cloud DNS `bos-zone`: create `_dmarc.basementofstinkology.app.` TXT `v=DMARC1; p=none;` TTL 300.
- Pulumi dev/production stack secrets for `BOS_GOOGLE_CLIENT_ID`, `BOS_GOOGLE_CLIENT_SECRET`.
- No Prisma migration, no generated MovieDB code, no dependency lockfile change.

## Rollback and stop points

- Roll back slices in reverse order: Slice 3 first, then Slice 2, then Slice 1. Reverting Slice 1 helpers while Google or password providers still import them breaks build; do not roll back Slice 1 alone after Slice 3 ships.
- Rollback Slice 3: remove `GoogleProvider`, Google button/providers fetch/error copy, and env wiring; existing password/email-link auth remains.
- Rollback Slice 2: remove `/api/auth/sign-in-link` and request/resend/completion UI; invite links still use `/users/profile/action` and existing `/sign-in-with-email` completion.
- Rollback Slice 1: revert email helper, password-reset route, `password-reset.vue` success copy, sign-up Prisma row creation, admin invite normalization/duplicate rejection, email provider existing-row-only, password provider normalization/lookup/legacy upsert changes, verify-email action-route changes, and `_dmarc` TXT if mail is harmed.
- Stop if Mailjet delivery still lands in Gmail spam after DMARC/header checks; stop if `enableEmailLinkSignin` is false in dev/prod tenants; stop if Google OAuth consent screen/client/redirect URIs or Pulumi secrets are missing; stop if OAuth consent test users/publishing block member login; stop if callback origins from `/api/auth/providers` do not match registered redirect URIs; stop if origin config is missing/malformed in deployed environments; stop if mixed-case rows cause duplicates or invite/verification regressions.

## Open gaps

None.
