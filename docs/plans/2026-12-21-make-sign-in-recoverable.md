---
title: Make sign-in recoverable
status: superseded
date: 2026-12-21
---

# Make sign-in recoverable

## Ticket

GitHub issue [#300](https://github.com/dierkens-dev/basement-of-stinkology/issues/300), selected from `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 1.

**Problem:** Friends reported access friction. Bryan asked how to access and Dave had to recover how to log in. The sign-in page only offers email/password even though an email-link provider and `/sign-in-with-email` page already exist. Password-reset email arrived in Gmail spam from Firebase's default `firebaseapp.com` sender. Google sign-in is not implemented and is tracked in #193.

**Intended outcome:** Returning members can sign in with Google or an emailed sign-in link without remembering a password. Invited members land on a working sign-in path. Existing password accounts keep working. Invite, password-reset, and email-link flows are tested end to end before relying on them.

**Done criteria:**

- Invite link, password reset, email-link sign-in, and Google sign-in each work in the deployed environment.
- Existing email/password sign-in still works.
- Auth emails come from the app's own domain sender and are not spam-filtered in normal Gmail testing.
- Only existing accounts can use Google or email-link sign-in.
- Google sign-in sets `emailVerified` and fills missing profile fields without overwriting existing values.

## Scope and non-goals

**In scope:**

- Route password-reset, sign-in-link, verification, and invite emails through the existing Mailjet transport from `noreply@basementofstinkology.app`. Firebase Admin still generates action links.
- Add a DMARC `p=none` TXT record for `basementofstinkology.app`.
- Make `/api/auth/password-reset` return a neutral status/body response for unknown emails and log failures without leaking tokens.
- Create the Prisma user row during sign-up so "signed up" accounts exist before first Google or email-link sign-in. Preserve any existing Prisma row (role, profile) if it already exists.
- Make the email-link credentials provider reject emails without an existing Prisma user and update only existing rows. Keep the password credentials provider's legacy upsert for Firebase-only accounts created before this change.
- Add email-link sign-in request UI and endpoint, reusing `/sign-in-with-email` for request, resend, and completion.
- Add NextAuth Google OAuth sign-in for existing Prisma accounts on `/sign-in` only.
- Add `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET` to Pulumi dev/production config, Cloud Run env, and README.

**Non-goals:**

- Apple sign-in. Deferred follow-up unless Chris asks later.
- Auto-creating new Prisma accounts through Google or email-link sign-in. Sign-up stays email/password and is the only public self-service creation path.
- Changing `/sign-up` UI, validation, rate rules, or public self-service rules. The backend-only Prisma row creation at sign-up is in scope as noted above. Admin invitation UI/flow stays unchanged, while backend email normalization, lowercase storage, case-insensitive duplicate rejection, and preserving existing rows are in scope.
- Major dependency upgrades (Nuxt 4, `@sidebase/nuxt-auth` 1.x, Firebase 13, `firebase-admin` 14, `next-auth` 4.24, Zod 4.6). The current packages are old, and updating might fix the auth library behavior or introduce new auth regressions. Keep #300 working on current versions and evaluate dependency upgrades in a separate follow-up candidate/ticket.
- Changing role rules or fixing PATCH/DELETE authorization gaps from unselected candidate 4.
- PWA, home page, or help docs from #301 and other unselected discovery candidates.
- Rate-limit infrastructure for link-request endpoints. Accepted risk for a private group; failures will be logged.
- Moving existing password or email-link auth off Firebase.
- Changing the password-update flow or `/users/profile/action` redirect destinations. The verify-email branch's case-insensitive user lookup and update-by-id change is in scope.

## Behavior and systems model

**Actors:** unauthenticated member, signed-in member, admin inviting a member, Mailjet email sender, Google OAuth provider.

**Email action links:**

- All auth emails use one server helper that takes an email address, subject, text/html body, and action link, and sends via `src/services/nodemailer.ts` from `Basement of Stinkology <noreply@basementofstinkology.app>`.
- One origin helper normalizes `AUTH_ORIGIN`: trim whitespace; if it has no scheme prepend `https://`; allow `http://` only when the hostname is `localhost`; reject non-http(s) schemes, paths, query strings, or malformed URLs. Return an origin without trailing slash. `basementofstinkology.app` becomes `https://basementofstinkology.app`; `dev.basementofstinkology.app` becomes `https://dev.basementofstinkology.app`.
- If `AUTH_ORIGIN` is unset, allow fallback only when the request host is `localhost` (optionally with port); use `http://` in that case. Any deployed request without `AUTH_ORIGIN`, malformed origin, or non-local missing-origin case fails closed with a configuration error: log it without secrets and send no email; public endpoints still return neutral 204. Never trust a spoofed Host header when `AUTH_ORIGIN` is set.
- Links use the normalized origin: `${origin}/` for Firebase action-code URL setting, then Firebase's `/users/profile/action` path is preserved when rewriting host/origin.
- Firebase action links keep their `/users/profile/action` path. Existing route handling redirects `mode=signIn` to `/sign-in-with-email`, `mode=resetPassword` to `/password-update`, and `mode=verifyEmail` to `/email-verified`.

**Account lifecycle, email normalization, and eligibility:**

- One shared email helper defines `normalizeEmail(email)` (trim plus lowercase) for all new writes and request input, and `findUserByEmail(email)` using Prisma case-insensitive matching. Apply it across admin invite creation, sign-up row creation, email-link request/provider, Google provider, password provider, and verify-email action route.
- Admin invite creation checks email case-insensitively before creating, stores normalized lowercase email, and rejects a case-variant duplicate instead of creating another row. Sign-up creation also stores normalized lowercase and preserves any existing row found by case-insensitive lookup. Verify-email action route finds user case-insensitively and updates by id.
- Invited accounts already have a Prisma row from admin invite creation.
- Sign-up (`POST /api/auth/sign-up`) creates the Firebase user and then creates the Prisma user row if absent, with normalized email, default VIEWER role, and `emailVerified: false`; if a row already exists for that email, preserve its role and profile fields and do not recreate or overwrite it. This also makes the existing verify-email action route's Prisma update valid for self-signed-up accounts.
- Password credentials sign-in keeps its upsert for legacy Firebase-only accounts created before this change, so first password sign-in creates the Prisma row; normalize email before Firebase and Prisma lookup. For existing rows, preserve a true `emailVerified` value when Firebase reports false, so Google-verified members do not lose verified status on later password sign-in. Email-link credentials provider and Google sign-in both require an existing Prisma row found case-insensitively; neither creates one. Legacy Firebase-only accounts can still recover via password reset and password sign-in, then become Prisma accounts; until then they get the same no-account response on Google and no email-link send (the sign-in copy points them to password sign-in or asking for an invite).
- Existing mixed-case Prisma rows are not migrated; they remain valid through case-insensitive lookup, and new writes are lowercase so no case-variant duplicate is created.

**Email/password sign-in:**

- `/sign-in` posts email and password to the existing `credentials` provider. Existing sessions and errors stay as they are. Legacy Firebase-only accounts still work and populate their Prisma row on password sign-in.

**Email-link sign-in request:**

- `/sign-in` gains a "Email me a sign-in link" link to `/sign-in-with-email`.
- Opening `/sign-in-with-email` with no `oobCode` shows a request form with the existing email validation schema.
- Submitting posts to a new `POST /api/auth/sign-in-link` endpoint (exempt from server auth middleware like `/api/auth/*`).
- Server looks up an existing Prisma user by email case-insensitively.
  - Unknown email: respond 204 with the same neutral confirmation; send nothing.
  - Existing account: generate the Firebase sign-in link with `adminAuth.generateSignInWithEmailLink(email, { url: `${origin}/`, handleCodeInApp: false })`, rewrite to the configured app origin, append the `email` query parameter, and send through the Mailjet helper.
  - Any Firebase or Mailjet failure is logged without action-link tokens or oobCodes; response stays neutral 204 for valid email input.
- The `/sign-in-with-email` page shows neutral confirmation copy: check email, including spam, and retry if needed. The confirmation view includes an explicit "Resend link" button (or a prefilled request link) that calls the same endpoint again and shows the same neutral confirmation.

**Email-link sign-in completion:**

- Opening the email link hits `/users/profile/action?mode=signIn...` and redirects to `/sign-in-with-email?...&email=...`.
- With link parameters, the page completes `signIn("email", { email, emailLink, callbackUrl, redirect: false })` inside a try/catch and handles the result on `/sign-in-with-email` so errors stay on that page. `emailLink` must be an absolute URL (`window.location.href` or equivalent) rather than the current relative `fullPath` (`src/pages/sign-in-with-email.vue:37`), so Firebase can parse the action code reliably.
- Installed `@sidebase/nuxt-auth` 0.6.7 behavior: failed email callback returns HTTP 401; `useAuth.signIn` catches the callback error and returns a structured `{ error: "CredentialsSignin", status: 200, ok: true, url: null }` result, while `_fetch` can still throw on network or malformed responses because it returns `$fetch(...)` without awaiting. On `redirect: false` success, `signIn` returns `{ error: null, status: 200, ok: true, url }` and does not navigate; the page must navigate to `result.url ?? callbackUrl ?? "/"` (or use `window.location.href`) after success. Keep try/catch for thrown/network/malformed errors, and treat thrown errors, `result.error`, or `result.url === null` as invalid/expired link with the same friendly error.
- On success, the existing email provider calls `signInWithEmailLink`, verifies the existing Prisma user, updates `emailVerified`, and redirects to `callbackUrl` or `/`.
- The email provider must look up the Prisma user by normalized/case-insensitive email and return null if no row exists. It must update only existing rows by id, never `upsert` with a create branch (`src/server/api/auth/[...].ts:121-130`).
- Invalid, expired, or reused links show a clear error and a retry/resend path on `/sign-in-with-email` with no uncaught error or redirect to `/sign-in?error=CredentialsSignin`. Existing invite links use the same action route and link shape.
- Invitations continue to create the Prisma user first, then email a sign-in link through the same Mailjet helper. First sign-in sets `emailVerified` and preserves the role assigned at invitation.
- Identity Platform tenants `development-41vl2` and `production-i8tyq` both have `enableEmailLinkSignin: true` as observed read-only on 2026-12-21. If that flag is ever disabled, stop and enable it before releasing email-link slices.

**Password reset:**

- `/password-reset` submits email to `POST /api/auth/password-reset`.
- Reset eligibility uses the Firebase account, not the Prisma roster: server calls `adminAuth.generatePasswordResetLink(email)` directly. If no Firebase user exists or Firebase cannot generate a link, log internally (no action URL/oobCode) and return neutral 204. This lets pre-change Firebase-only accounts recover by resetting their password and signing in, which then creates their Prisma row through the password provider upsert.
- For an existing Firebase account, send the reset link via Mailjet from the domain sender. The link points at `/users/profile/action?mode=resetPassword...`, which redirects to `/password-update` as today. Prisma-only invited users with no Firebase account get the same neutral 204 and no email.
- `/password-reset` success copy becomes neutral: if an account exists for that email, a link was sent. Invalid email format still returns validation errors.
- Existing `/api/auth/password-update` and `/password-update` flow stay unchanged.

**Google sign-in:**

- `/sign-in` shows a "Sign in with Google" button above the email/password form. `/sign-up` stays email/password only.
- NextAuth config adds `GoogleProvider` reading `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET`. Callback URLs are `http://localhost:3000/api/auth/callback/google`, `https://dev.basementofstinkology.app/api/auth/callback/google`, and `https://basementofstinkology.app/api/auth/callback/google`.
- On Google OAuth callback, the auth handler requires the raw NextAuth Google `profile.email_verified === true` before reading the email or touching Prisma. Profiles with false, missing, or non-boolean `email_verified` are rejected with the same no-account error message and zero Prisma writes.
  - Verified email missing from Prisma after case-insensitive lookup: deny sign-in and redirect to `/sign-in?error=GoogleNoAccount` with a clear "No account found for that Google email. Ask for an invite or sign in with your password." message. Create nothing in Prisma or Firebase.
  - Existing Prisma user found case-insensitively (including mixed-case legacy rows): set `emailVerified = true`; fill `name` from Google only if Prisma name is null/empty; fill `avatar` from Google only if Prisma avatar is null/empty; preserve `role`, `nickname`, existing email spelling, and existing values.
  - Set the NextAuth JWT `sub` to the Prisma user id so the existing session callback (`prisma.user.findFirstOrThrow({ where: { id: token.sub } })`) and role checks keep working.
- OAuth cancellation/denial, callback errors, and missing config show a clear sign-in error on `/sign-in`.
- Google sign-in does not require a Firebase Google provider and does not touch Firebase accounts, so existing password users with the same email are matched by Prisma email instead of hitting Firebase's account-exists collision.

**Security and privacy behavior:**

- Valid email shape but unknown account returns the same 204 status and body as an existing account for reset and sign-in-link requests. Timing can still differ because existing-account requests wait on Firebase/Mailjet; this is accepted and not described as a timing-safe enumeration defense.
- No new rate limiter. Endpoints only send to existing accounts: email-link sign-in requires an existing Prisma account, while password reset uses existing Firebase accounts including legacy Firebase-only accounts. Mailbox/account list is tiny and failures are logged. This is an accepted small-group risk.
- Never log action URLs, oobCodes, API keys, or email bodies.
- Auth emails use domain sender `noreply@basementofstinkology.app`. SPF includes Mailjet and Mailjet DKIM records already exist in `bos-zone`; DMARC `v=DMARC1; p=none;` is added for `_dmarc.basementofstinkology.app`.

## Approach and tradeoffs

**Chosen approach:**

1. Consolidate auth email generation/sending in a shared server helper using Mailjet, then move password reset and sign-in-link requests onto it.
2. Make Prisma account lifecycle and email matching consistent: sign-up creates the Prisma row with normalized lowercase email; email-link and Google require an existing row found case-insensitively and never create one; password sign-in keeps legacy upsert; existing mixed-case rows remain valid via case-insensitive lookup.
3. Reuse `/sign-in-with-email` as link-request, resend, and link-completion page. Wrap `useAuth().signIn` with `redirect: false` in try/catch and handle `result.error`/null URL plus thrown network/malformed errors because `@sidebase/nuxt-auth` 0.6.7 returns a structured error result for callback 401 and can throw from `_fetch` without await; navigate to the returned URL on success.
4. Add NextAuth Google OAuth with Prisma email mapping per ADR `docs/adr/0001-google-sign-in-via-nextauth-oauth.md`; require raw `profile.email_verified === true`.

**Tradeoffs:**

- Mailjet over Firebase default email costs a small server change and custom templates, but fixes the observed Gmail spam issue and keeps one sender/domain across invite, verification, reset, and sign-in emails.
- NextAuth Google OAuth requires a Google OAuth client, consent screen setup, and two Pulumi secrets per environment, but avoids Firebase account-exists collisions and requires no change to Firebase Google provider or link handling.
- Restricting sign-in to existing Prisma accounts means sign-up must create the Prisma row immediately and email-link provider must stop using create branches; that is a small auth backend change but keeps account lifecycle consistent and blocks accidental accounts.
- Email normalization plus case-insensitive lookup avoids a data migration for existing mixed-case rows, at the cost of every lookup needing the shared matcher and a test for mixed-case rows.
- Working around `@sidebase/nuxt-auth` 0.6.7 error behavior in page code is small and keeps #300 independent. Updating `@sidebase/nuxt-auth` 0.6.7 -> 1.5.0 or NextAuth could change or fix this behavior, but is a major auth/Nuxt upgrade with regression risk; keep it as a separate dependency-refresh candidate.
- No rate limiting keeps this small and dependency-free; accepted risk is email spam/abuse against known accounts only.

**Rejected alternatives:**

- Keep Firebase default email service for reset and sign-in emails. Rejected because a real reset test on 2026-12-21 landed in Gmail spam.
- Firebase client Google popup plus server ID token exchange. Rejected because of account-exists conflicts with existing password users and extra Firebase provider wiring.
- Auto-create Viewer accounts on Google or email-link sign-in. Rejected to keep the group private and avoid duplicate/stranger accounts.
- New standalone request page for email-link sign-in. Rejected because `/sign-in-with-email` already handles completion and can branch on link params.
- Upgrade Nuxt/auth/Firebase dependencies as part of #300. Rejected for this ticket because current versions are multiple majors behind (`@sidebase/nuxt-auth` 0.6.7 -> 1.5.0, `nuxt` 3.19.2 -> 4.7.1, `firebase` 10.14.1 -> 13.5.1, `firebase-admin` 11.11.0 -> 14.7.0, `next-auth` 4.21.1 -> 4.24.15, `zod` 4.1.9 -> 4.6.7); an upgrade might fix or create auth issues and should be evaluated separately. The plan handles the installed library behavior locally and avoids bundling a major upgrade.
- Add rate limiter/store now. Rejected for scope; accepted risk recorded.

## Decisions

Human-confirmed in grilling round 1 on 2026-12-21:

- Send password-reset and email-link sign-in emails via Mailjet from `noreply@basementofstinkology.app`; add DMARC `p=none`.
- Use NextAuth Google OAuth mapped to existing Prisma user by verified email (ADR 0001).
- Only existing Prisma accounts (invited or signed up) can use Google or email-link sign-in; unknown emails get a neutral message and no account.
- Password reset always gives the same success response for valid email input and logs failures server-side.
- Ship Google only; leave Apple as follow-up. Existing email/password stays.

Human-confirmed in grilling round 2 on 2026-12-21:

- Google sign-in sets `emailVerified = true` and fills `name`/`avatar` only when empty; never overwrites existing profile values.
- Add Google button to `/sign-in` only; keep `/sign-up` email/password; reuse `/sign-in-with-email` for request and completion.
- No rate-limit infrastructure in this ticket; log failures and accept the small-group risk.

Agent-recorded routine decisions:

- Normalize `AUTH_ORIGIN` with one origin helper: prepend `https://` for host-only values, allow `http://` only for localhost, reject malformed or non-http(s) values, allow request-host fallback only for localhost when unset, and fail closed in deployed environments to avoid Host header injection on public endpoints.
- Use `noreply@basementofstinkology.app` display name `Basement of Stinkology` for all auth emails; do not log tokens or action links.
- Introduce shared `normalizeEmail` (trim + lowercase) for all new writes/request inputs and `findUserByEmail` with Prisma case-insensitive matching across invite, sign-up, email-link, Google, password provider, and verify-email paths. Existing mixed-case rows are not migrated; new writes are lowercase and duplicates are rejected case-insensitively.
- Create the Prisma user row during sign-up, preserving any existing row; update email-link provider to reject missing Prisma rows and update existing rows only; keep password provider legacy upsert so pre-change Firebase-only accounts recover by password reset and password sign-in (reset eligibility uses Firebase account existence).
- Reject Google profiles unless raw `profile.email_verified === true`; reject with same no-account error and no writes.
- Use neutral status/body copy for reset and sign-in-link requests; accept a timing difference for existing accounts rather than inventing a delay or async queue.
- Add explicit Resend link control on `/sign-in-with-email` confirmation view. Wrap `signIn("email", ..., { redirect: false })` in try/catch, map thrown `@sidebase/nuxt-auth` 0.6.7 network/malformed errors and structured `result.error`/null URL to invalid-link copy, and navigate to `result.url ?? callbackUrl ?? "/"` on success.
- Keep `/users/profile/action` redirect destinations and password-update handler unchanged; action-route changes are limited to verify-email case-insensitive lookup and update by id, alongside link generation/sending and page emailLink URL handling.
- Update README env list for Google OAuth variables; keep existing env names for Mailjet/Firebase.
- Keep major dependency upgrades out of #300; note the outdated package list and dependency refresh as a follow-up candidate.
- Amendment 2026-12-21 (human approved after spec check): local fallback allows `localhost` only, not `127.0.0.1`, because Identity Platform authorizedDomains omits `127.0.0.1`. Password sign-in preserves an existing true `emailVerified` value when Firebase reports false (superseded by review-fix amendment: attaching an existing Prisma row now requires Firebase `emailVerified === true`).
- Amendment 2026-12-21 review fix loop (human approved recommendations after review round 1): close invited-role claim path by rejecting public sign-up for emails that already have a Prisma row, creating the Firebase user during admin invitation, rejecting invite when an existing Firebase account is unverified, and requiring verified email ownership before password sign-in attaches an existing Prisma row; invited people use their invitation email link. Admin invite and sign-up provisioning compensate failed writes, and deterministic helper tests cover provisioning and retry paths. Email matching uses exact case-insensitive equality (no unescaped ILIKE wildcard matching) and asserts normalized email equality before attaching a session or updating a row. Sign-up compensates Firebase user creation if Prisma provisioning fails; password provider handles concurrent create with conflict retry; email URL/identity helpers split into shared pure and server user modules; request form surfaces non-validation failures; Google provider fetch is client-side for Cypress provider-conditional tests; safe callback/link helpers and origin tests are shared/automated; missing ADR is copied into the branch.

## Rejected alternatives

See Approach and tradeoffs for rejected approaches and reasons. Additional rejected option: adding a new user/account-linking table or Firebase account linking flow for Google. Rejected because NextAuth maps Google email to existing Prisma user without schema migration.

## Repo facts

- `src/pages/sign-in.vue:42-48` submits only `credentials`; `:77-85` links Sign Up and Reset Password.
- `src/pages/sign-in-with-email.vue:34-40` calls `signIn("email", { emailLink: fullPath })`; `fullPath` is relative, which needs checking/fixing for Firebase action-code parsing, and the call lacks `redirect: false` or error handling. Installed `@sidebase/nuxt-auth` 0.6.7 `useAuth.signIn` calls `_fetch` (which returns `$fetch(...)` without `await`, so network/malformed rejects can bypass its catch) and catches callback failures in `fetchSignIn` by using `error.data`; with `redirect: false` it returns a structured `{ error, status: 200, ok: true, url: null }` for a failed callback and `{ error: null, status: 200, ok: true, url }` on success, without navigating.
- `src/server/api/auth/[...].ts:34-142` has only `credentials` and `email` CredentialsProviders; both `authorize` functions currently upsert Prisma users with create branches (`:64-73`, `:121-130`); session callback reads Prisma user by `token.sub` (`:24-31`). Email provider must be changed to existing-row-only; password provider can keep legacy upsert.
- `src/server/api/auth/sign-up.post.ts:14-25` only calls Firebase `createUserWithEmailAndPassword` and sends verification; it does not create a Prisma user row. The verify-email route (`src/server/routes/users/profile/action.get.ts:31-43`) then updates Prisma by email, which fails for a self-signed-up account that has never password-logged-in. Admin invite receives raw email input and Prisma `email` is a case-sensitive unique text column (`prisma/schema.prisma:20-30`); legacy rows may contain mixed case.
- `pnpm outdated` on 2026-12-21: `@sidebase/nuxt-auth` 0.6.7 -> 1.5.0, `next-auth` 4.21.1 -> 4.24.15, `firebase` 10.14.1 -> 13.5.1, `firebase-admin` 11.11.0 -> 14.7.0, `nuxt` 3.19.2 -> 4.7.1, `zod` 4.1.9 -> 4.6.7. Repo has not updated dependencies broadly in a long time; updates might fix or introduce auth issues and are recorded as a separate follow-up candidate, not part of #300.
- `src/server/api/auth/password-reset.post.ts` calls Firebase `sendPasswordResetEmail` directly; production test on 2026-12-21 delivered via Firebase default sender `noreply@basement-of-stinkology.firebaseapp.com` to Gmail spam and surfaced "no user record" errors for unknown email.
- `src/server/api/auth/password-update.post.ts` calls Firebase `confirmPasswordReset`; `/users/profile/action` route (`src/server/routes/users/profile/action.get.ts:18-27`) redirects reset to `/password-update` and signIn to `/sign-in-with-email`.
- `src/utils/email.util.ts:4-46` has Mailjet-backed `sendEmailVerification` and `sendEmailInvitation`; both rewrite Firebase action link host and send from `noreply@basementofstinkology.app`. `src/services/nodemailer.ts:4-12` configures Mailjet SMTP `in.mailjet.com:2525` with `BOS_MAILJET_API_KEY`/`SECRET`.
- `src/features/auth/lib/firebase-admin.lib.server.ts` uses Firebase Admin tenant auth for `BOS_TENANT_ID`; `src/features/auth/lib/firebase.lib.ts` sets client tenant id.
- Production Firebase config observed read-only 2026-12-21: email provider enabled, `passwordRequired: true`, no Google provider; `callbackUri` `https://basementofstinkology.app/users/profile/action`; authorized domains include localhost, firebaseapp.com, web.app, dev.basementofstinkology.app, basementofstinkology.app. Identity Toolkit v2 tenants list on 2026-12-21 showed both `development-41vl2` and `production-i8tyq` have `allowPasswordSignup: true` and `enableEmailLinkSignin: true`.
- Cloud DNS `bos-zone` is readable with `gcloud --configuration=bos` (read-only list and earlier TXT update verified on 2026-12-21). It has A/AAAA, MX, SPF TXT including Mailjet, `firebase=basement-of-stinkology` TXT, Mailjet DKIM/SPF records; no `_dmarc` record was found on 2026-12-21.
- Cloud Run production domain mapping `basementofstinkology.app` -> `bos-web-service-a1b0a08`; dev -> `bos-web-service-180a962`; `AUTH_ORIGIN` env set per stack in `infrastructure/app/compute/web-cloud-run.ts:145-150`; Mailjet secrets wired at `:171-178`.
- `nuxt.config.ts:23-26` has `auth.baseUrl: "http://localhost:3000"`, while production `/api/auth/providers` URLs use `https://basementofstinkology.app`; verify NextAuth callback origin resolution per environment during slice 3.
- `src/server/middleware/auth.ts:9-12` exempts `/api/auth/*` from session checks; new auth endpoints under `/api/auth` need their own validation and no session requirement.
- `prisma/schema.prisma:20-30` User has `email` unique, `emailVerified` default false, optional `name`, `nickname`, `avatar`, `role` default VIEWER. No Account/session tables are used (JWT sessions).
- `src/next-auth.d.ts` types `Session.user` as Prisma User.
- Test baseline on 2026-12-21 with local Node v26.5.0 (engine wants 22.20.0):
  - `pnpm build` passed with existing warnings (browser externalized modules, chunk size, Role type warnings).
  - `pnpm typecheck` failed with pre-existing errors across Vue TSX components, Zod `required_error` schemas, generated MovieDB types, and event slug union types. Do not treat typecheck as a new gate until separately fixed.
  - No unit test runner is configured; Cypress has one auth spec (`cypress/e2e/auth.cy.ts`) and password login command, not run in baseline.
- ADR: `docs/adr/0001-google-sign-in-via-nextauth-oauth.md` accepted 2026-12-21.
- Release contract: `.github/workflows/main.yml` deploys dev on push to main; `.github/workflows/version_tag.yml` runs production migration then deploy on version tags; Pulumi stack config lives in `infrastructure/app/Pulumi.dev.yaml` and `infrastructure/app/Pulumi.production.yaml` and Cloud Run env is defined in `infrastructure/app/compute/web-cloud-run.ts`.

## Slices

### Slice 1: Shared Mailjet auth email pipeline, password-reset deliverability, and account lifecycle

- **Value:** Password-reset and other auth emails come from the app domain with DMARC in place; sign-up creates the Prisma account so existing-account eligibility is real; unknown emails get the same status/body without leaking account existence.
- **Scope:**
  - Add a shared auth email helper in `src/utils/email.util.ts` or adjacent server util that builds configured-origin action links, renders text/HTML, and sends via existing Mailjet transport from `Basement of Stinkology <noreply@basementofstinkology.app>`. Origin helper uses `AUTH_ORIGIN`; localhost fallback only; fails closed otherwise.
  - Migrate `sendEmailVerification` and `sendEmailInvitation` to use the shared helper without changing their link shape.
  - Change `src/server/api/auth/password-reset.post.ts` to generate `adminAuth.generatePasswordResetLink(email)`, send Mailjet email, catch unknown account/Firebase/Mailjet errors, log without token/action-link values, and return neutral 204 status/body for valid email input.
  - Update `src/pages/password-reset.vue` success copy to neutral wording with spam-folder hint.
  - Change `src/server/api/auth/sign-up.post.ts` to create the Prisma user row after Firebase user creation if absent (email, default VIEWER, `emailVerified: false`); preserve any existing row's role/profile. This fixes the verify-email Prisma update path for self-signed-up accounts.
  - Add shared email helpers `normalizeEmail` (trim + lowercase) and `findUserByEmail` (Prisma case-insensitive) and apply them across admin invite creation, sign-up row creation, email credentials provider, password credentials provider, email-link request, and verify-email action route. Admin invite rejects case-variant duplicates and stores lowercase; existing mixed-case rows stay valid and are updated by id.
  - Change email credentials provider in `src/server/api/auth/[...].ts` to look up existing Prisma user by normalized/case-insensitive email, return null if missing, and update only `emailVerified`; no create branch. Keep password credentials provider upsert for legacy Firebase-only accounts.
  - Add DMARC TXT record `v=DMARC1; p=none;` at `_dmarc.basementofstinkology.app` in Cloud DNS zone `bos-zone` (ops step, TTL 300).
- **Behavior and failure paths:**
  - Invalid email payload still returns 400 validation errors.
  - Existing account receives reset email from domain sender; link hits `/users/profile/action` then `/password-update`.
  - Unknown or Prisma-only account returns same 204 status/body; no email sent. Timing can differ; accepted.
  - Firebase link generation or Mailjet send failure logs a safe error and returns neutral 204 for valid payload.
  - Sign-up creates one Prisma row, preserves an existing invited row, and first password sign-in works.
  - Pre-change Firebase-only account: password reset uses Firebase account existence and sends email; after reset, password sign-in creates its Prisma row.
  - Email-link provider rejects a Firebase link whose email has no Prisma row and never creates a Prisma account.
  - Origin helper fails closed for deployed missing/malformed `AUTH_ORIGIN`, allows localhost fallback only for localhost, and ignores spoofed Host header when `AUTH_ORIGIN` is set.
  - Existing verification/invite emails preserve their action route and `email` query behavior.
- **Acceptance criteria:**
  - Reset request for registered Firebase account delivers to inbox, not spam, in Gmail test; headers show SPF/DKIM/DMARC pass for `basementofstinkology.app` sender.
  - Reset link opens `/password-update` with valid code; completing a reset works.
  - Unknown email returns same status/body as existing email and sends no email; Prisma-only invited email gets same neutral 204.
  - `dig TXT _dmarc.basementofstinkology.app` shows DMARC record.
  - New sign-up creates a Prisma row; existing invited row role/profile is preserved; verification link works.
  - Mixed-case invited email (e.g. `Friend@Example.com`) matches case-insensitively for sign-in-link, email-link, Google, password, sign-up preservation, and verify-email without creating a duplicate row; new writes store lowercase.
  - Pre-change Firebase-only account can reset password and sign in, creating its Prisma row.
  - Email-link provider does not create a Prisma row for a non-existing account.
  - Origin cases pass: host-only `AUTH_ORIGIN` normalizes to `https://`; localhost fallback works; unset origin on non-local host fails closed and sends no email; spoofed Host with `AUTH_ORIGIN` set does not change email link origin.
  - Admin invite and verification emails still send and links route to `/sign-in-with-email` and `/email-verified`.
- **Verification:** `pnpm build`; deploy dev then production; `curl` reset endpoint for invalid, unknown, existing Firebase, and Prisma-only accounts checking status/body; inspect `.eml`/headers from real delivery; `dig` DMARC; scripted or manual checks for sign-up row creation, mixed-case invite/login paths, non-Prisma email-link rejection, legacy Firebase-only reset plus password sign-in, and origin helper cases (unset origin, localhost fallback, host-only normalization, spoofed Host with origin set); manual invite/verification smoke with test account.
- **Docs updates:** Note DMARC record in plan/release handoff if needed; no README change unless sender env docs.
- **Depends on:** None.
- **Rollback or stop:** Revert slice code to restore Firebase default reset sender and previous sign-up/provider behavior; remove `_dmarc` TXT if it causes mail issues. Stop if Mailjet delivery still lands in spam after DMARC and header checks, and report headers for diagnosis.

### Slice 2: Email-link sign-in request, resend, and completion

- **Value:** A member can request or resend a sign-in link from `/sign-in` and sign in by opening the email on any device without a password, with link errors handled on the email page.
- **Scope:**
  - Add `POST /api/auth/sign-in-link` validating email, looking up existing Prisma user case-insensitively, generating Firebase email sign-in link with configured origin, appending `email` query param, and sending via shared Mailjet helper. Always return neutral 204 status/body for valid email input; log failures without tokens.
  - Update `/sign-in` to add "Email me a sign-in link" link to `/sign-in-with-email`; keep Google button work for slice 3 separate.
  - Update `/sign-in-with-email` to show request form when no `oobCode`/link params are present, and show neutral confirmation after submit with an explicit "Resend link" control that calls the same endpoint and keeps the neutral confirmation.
  - With link params, complete sign-in using `signIn("email", { email, emailLink, callbackUrl, redirect: false })` inside try/catch so expired, reused, or invalid links show a friendly error and retry/resend link on `/sign-in-with-email` instead of redirecting to `/sign-in?error=CredentialsSignin` or throwing uncaught error. Treat structured `result.error`/null URL and any thrown network/malformed error as invalid-link. On success, navigate client-side to `result.url ?? callbackUrl ?? "/"`. Use an absolute `emailLink` URL.
  - Ensure invite links generated by `sendEmailInvitation` still include `email` query param and complete through same page.
- **Behavior and failure paths:**
  - Existing account request or resend sends one email from domain sender; unknown email gets identical confirmation and no email.
  - Link opened in another browser/device completes sign-in with correct Prisma user and redirects to callback URL or `/`.
  - Expired/reused/invalid link renders inline error on `/sign-in-with-email` with retry/resend path; no partial session.
  - Missing `email` query on link page: display error/prompt to request a new link rather than crashing.
  - Invited user with preassigned role signs in for first time and keeps role; `emailVerified` updates on existing Prisma row only.
- **Acceptance criteria:**
  - Request and resend from `/sign-in-with-email` for existing account deliver link; opening link signs in and reaches `/` or callback URL.
  - Unknown email shows same status/body confirmation, sends no email.
  - Invalid/expired/reused link stays on `/sign-in-with-email` with friendly message and retry/resend path; no uncaught error or redirect to sign-in error page.
  - Success with `redirect: false` navigates client-side to the returned URL.
  - Existing invite flow and password sign-in still work.
- **Verification:** `pnpm build`; deploy; curl endpoint for valid existing, unknown, invalid emails; manual browser end-to-end with real delivered email on desktop and mobile/other browser; exercise resend, expired/reused/invalid link confirming error stays on `/sign-in-with-email` and no uncaught exception, verify structured error result maps to friendly copy, verify success client navigation, and confirm action link routes through `/users/profile/action` to `/sign-in-with-email`; mixed-case sign-in-link request resolves same Prisma row.
- **Docs updates:** Update README sign-in flow if it mentions sign-in options; otherwise none.
- **Depends on:** Slice 1 shared email helper and account lifecycle.
- **Rollback or stop:** Remove `/sign-in` link and `/sign-in-with-email` request form; existing invite links continue using action route and old page completion behavior. Stop if existing invite links regress or link completion fails in production.

### Slice 3: Google sign-in for existing accounts

- **Value:** Existing members can click "Sign in with Google" on `/sign-in` and reach their existing account without a password or email round trip.
- **Scope:**
  - Add `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET` config reads in `infrastructure/app/compute/web-cloud-run.ts`, Pulumi dev/production stack configs, README env documentation, and local `.env` notes.
  - Add NextAuth `GoogleProvider` in `src/server/api/auth/[...].ts` with `signIn`/`jwt` callbacks requiring raw `profile.email_verified === true`, mapping Google email to existing Prisma user via shared case-insensitive matcher, rejecting unknown emails, updating `emailVerified = true`, filling empty `name`/`avatar` only, and setting `token.sub` to Prisma user id.
  - Add "Sign in with Google" button on `/sign-in`; add error alert mappings for no account, cancelled/denied, and OAuth error.
  - Verify/auth callback origin handling in dev/prod, including `nuxt.config.ts` `auth.baseUrl` if needed for redirect URIs.
  - Prerequisite human step: in Google Cloud project `basement-of-stinkology`, configure the OAuth consent screen (app name/logo/support email, scopes `openid email profile`, publishing status; if in Testing mode add all member Gmail addresses as test users or publish when ready), create a Web OAuth client with authorized JavaScript origins and redirect URIs for `http://localhost:3000`, `https://dev.basementofstinkology.app`, and `https://basementofstinkology.app` (callback path `/api/auth/callback/google`), and store client id/secret in Pulumi dev and production stacks. Do this before implementation reaches this slice; stop if consent screen/test users block member login.
- **Behavior and failure paths:**
  - Existing Prisma user signs in with Google: session user has same Prisma id/role, `emailVerified` true, empty profile fields filled, existing values untouched.
  - Google profile with `email_verified` not exactly `true`: rejected with same no-account error; zero Prisma writes and no session.
  - Unknown Google email: clear no-account message; no Prisma/Firebase record created.
  - OAuth denial/cancellation or callback error: clear alert on `/sign-in`; no session.
  - Existing password/email-link users with same email still work through their existing paths.
  - Missing or invalid Google env config: clear error/alert in environment; do not break email/password pages; stop before release if secrets missing.
- **Acceptance criteria:**
  - `/api/auth/providers` in dev and production lists `google` alongside `credentials` and `email`.
  - Existing invited/user account signs in with Google on production, sessions persist, and app loads with correct role.
  - Unknown Google account and `email_verified !== true` profile are rejected with message and no new/write changes.
  - Mixed-case existing Prisma email matches Google's lowercase verified email without creating a duplicate row and preserves stored email spelling.
  - Existing email/password and email-link sign-in still pass.
- **Verification:** `pnpm build`; curl `/api/auth/providers` on dev/prod; manual Google sign-in test with existing account, mixed-case existing row, and separate unknown Google account; exercise/stub the `email_verified !== true` rejection path and confirm no Prisma writes; inspect Prisma/profile for updated `emailVerified` and empty-only profile fills; check Cloud Run logs for callback errors.
- **Docs updates:** README env list adds `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET`; document OAuth consent screen setup, scopes, test users/publishing, and redirect URIs.
- **Depends on:** Human-created OAuth client, consent screen/test users, and Pulumi secrets; Slice 1 account lifecycle not strictly but shares auth handler context.
- **Rollback or stop:** Remove GoogleProvider, sign-in button, and env wiring; existing password and email-link auth unaffected. Stop if OAuth callback origin mismatch, consent screen publishing, or test-user setup blocks member login.

## Risks and stop points

- **Email deliverability:** DMARC plus existing SPF/DKIM should improve Gmail placement, but reputation is external. Stop if test reset still lands in spam; collect headers and revisit Mailjet domain authentication or sender config.
- **Host header poisoning and origin normalization:** Public reset/sign-in endpoints build action links from normalized `AUTH_ORIGIN`; host-only values become `https://`, only localhost may fall back to request host when unset, malformed or deployed missing-origin cases fail closed with no email sent, and spoofed Host with `AUTH_ORIGIN` set must not change links.
- **Legacy Firebase-only accounts:** Accounts created before Slice 1 can remain outside Prisma. They recover through Firebase password reset and password sign-in (which creates their Prisma row), then can use email-link/Google; until then email-link sends nothing and Google shows no-account message. No backfill is planned; test legacy flow explicitly.
- **Token leakage:** Action links contain oobCode/apiKey. Logs and issue comments must not include them.
- **Existing typecheck failures:** Local `pnpm typecheck` already fails on unrelated files. Do not block this ticket on the full typecheck baseline; use `pnpm build` and targeted verification, and avoid adding new errors in touched files.
- **Node version mismatch:** Local Node v26.5.0 warns against engine 22.20.0; CI/deploy uses repo version, but reproduce with Node 22 when possible.
- **OAuth consent and client prerequisite:** Google slice cannot complete without consent screen setup, test-user/publishing decision, OAuth client/secrets, and correct authorized redirect URIs. This is a stop point until the human provides/sets them; do not invent credentials.
- **Sign-up lifecycle change:** Creating the Prisma row at sign-up must preserve existing invited roles/profile; test invited-user sign-up and verification links.
- **Email-link completion errors:** Installed `@sidebase/nuxt-auth` 0.6.7 returns a structured error result for callback 401 (`{ error: "CredentialsSignin", url: null }`) and can throw from `_fetch` on network/malformed responses; success with `redirect: false` returns a URL without navigating. Page code must handle thrown and structured errors and navigate on success; test expired, reused, and invalid links and confirm no uncaught error.
- **Mixed-case email rows:** Invite input can contain mixed case and Prisma `email` is case-sensitive unique. Shared lowercase write plus case-insensitive matcher must cover invite, sign-up, email-link, Google, password, and verify-email paths; test `Friend@Example.com` across all of them. No data migration is planned; watch for duplicate case-variant rows in verification.
- **Dependency freshness:** Packages are multiple majors behind (Nuxt 3 -> 4, `@sidebase/nuxt-auth` 0.6 -> 1.5, Firebase 10 -> 13, `firebase-admin` 11 -> 14, `next-auth` 4.21 -> 4.24, Zod 4.1 -> 4.6). Upgrades might fix the library error bug or create new auth issues; keep #300 on current versions and record a separate dependency-refresh follow-up candidate.
- **Enable email-link sign-in:** Both current tenants have `enableEmailLinkSignin: true` as of 2026-12-21 (verified read-only with `gcloud --configuration=bos`). Recheck dev/prod before releasing slice 2; stop and enable in Identity Platform if either is false.
- **NextAuth JWT mapping:** Setting `token.sub` is critical. Existing password sessions rely on Prisma user id; verify Google session does not fall through to Google provider sub or crash session callback.
- **Google email verification:** Require raw `profile.email_verified === true`; reject other values before any Prisma read/write or session creation.
- **Invite/verification regression:** Both existing flows use Mailjet and action routes; test them after shared helper change.
- **No rate limiting:** Accepted small-group risk; endpoints only send to existing accounts (Prisma for email-link sign-in, Firebase for password reset including legacy Firebase-only accounts). If abuse appears in logs, stop and add throttling separately.
- **Timing difference:** Existing-account email requests wait on Firebase/Mailjet while unknown-account requests return immediately; status/body stay neutral and timing difference is accepted.
- **Rollback:** No database migration; slices are additive and reversible.

## Open questions

None blocking.
