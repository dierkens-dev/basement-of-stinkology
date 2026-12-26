---
title: Make sign-in recoverable (2026-12-25 resume spec)
status: active
date: 2026-12-25
Supersedes: docs/specs/2026-12-21-make-sign-in-recoverable-review-3.md
---

# Make sign-in recoverable (2026-12-25 resume spec)

Status note: active after spec challenge round 3 pass/proceed at confidence 89 (zero findings) and human approval recorded on ticket #300 on 2026-12-25. Supersedes Dec 21 approved spec review-3, which is now superseded. Review-change round 6 returned revise; accepted findings S1, Auth1+A1, Auth3, Auth2, T1-T7 are addressed below (A3 advisory is follow-up; A2/A4 rejected). Fresh review round pending.

## Source

- Plan: `docs/plans/2026-12-25-make-sign-in-recoverable.md` (slices 1-3, ticket traceability, release manual QA gates at lines 211-218)
- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- ADR: `docs/adr/0001-google-sign-in-via-nextauth-oauth.md`
- Baseline: main `94bc968`, branch `feat/300-make-sign-in-recoverable` at `d612d21164c191ae146a2b27f8016a13068bf816` plus this spec's callback-url and test additions

## Plan trace

| Plan slice                                                                            | Spec touchpoints                                                                                                                                                                                                                                                                                        | Spec tests                                                                                                                                          | Verification                                                                                                                 |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Slice 1: neutral Mailjet reset + case-insensitive lookup + inline field error mapping | `src/utils/email-address.util.ts`; `src/server/utils/existing-user.server.ts`; `src/utils/email.util.ts`; `src/server/api/auth/password-reset.post.ts`; `src/pages/password-reset.vue`; provider normalization in `src/server/api/auth/[...].ts`; `src/features/forms/config/component-binds.config.ts` | existing-user, auth-providers, email util (reset), auth-endpoints (password-reset) unit specs; auth-recovery Slice 1 tests; public-shell reset copy | Unit specs, built-server curl invalid/unknown reset, auth-recovery Slice 1 tests, public-shell Cypress, deployed delivery QA |
| Slice 2: email-link request/resend/completion                                         | `src/features/auth/sign-in-link.post.schema.ts`; `src/features/auth/index.ts`; `src/server/api/auth/sign-in-link.post.ts`; `src/utils/email.util.ts`; `src/pages/sign-in.vue`; `src/pages/sign-in-with-email.vue`                                                                                       | auth-endpoints, email util (sign-in-link) unit specs; auth-recovery Slice 2 tests                                                                   | Unit specs, built-server curl sign-in-link, auth-recovery Slice 2 tests, deployed email-link QA                              |
| Slice 3: Google OAuth + config                                                        | `src/server/api/auth/[...].ts`; `src/utils/callback-url.util.ts`; `src/pages/sign-in.vue`; `infrastructure/app/compute/web-cloud-run.ts`; `infrastructure/app/Pulumi.dev.yaml`; `infrastructure/app/Pulumi.production.yaml`; `README.md`                                                                | auth-google, auth-providers, callback-url unit specs; auth-recovery Slice 3 tests                                                                   | Unit specs, built-server providers curl, auth-recovery Slice 3 tests, deployed Google QA                                     |

## Data and interface shapes

### Lookup and normalization

- `normalizeEmail(email: string): string` returns `email.trim().toLowerCase()`.
- `findUserByEmail(email: string): Promise<User | null>` normalizes input, escapes `\`, `%`, and `_` in the pattern, calls `prisma.user.findFirst({ where: { email: { equals: escapeLikePattern(normalized), mode: "insensitive" } } })`, then enforces `normalizeEmail(user.email) === normalized` and returns null on mismatch. It preserves stored email spelling and never creates. `src/server/routes/users/profile/action.get.ts` uses this shared lookup instead of an inline insensitive query.
- `findExistingUserForSignIn(email: string, emailVerified: boolean): Promise<User | null>` calls `findUserByEmail`; if missing returns null; otherwise `prisma.user.update({ where: { id: user.id }, data: { emailVerified: user.emailVerified || emailVerified } })`.

### Email helper signatures and copy

- `getSafeErrorLabel(error: unknown): string`: returns `error.code` when non-null object has string `code`; else `error.name` for Error with name; else `"unknown"`.
- `sendPasswordReset(email: string, requestHost?: string): Promise<void>`: normalizes email; resolves origin via existing `resolveEmailOrigin(requestHost)`; calls `adminAuth.generatePasswordResetLink(normalizedEmail, { url: `${origin.protocol}//${origin.host}/`, handleCodeInApp: false })`; applies `applyEmailOrigin(link, requestHost)` (rewrites `/__/auth/action` to `/users/profile/action`); sends via existing `sendAuthEmail` with `to: normalizedEmail`, subject `"Reset your password for Basement of Stinkology"`, text containing the rewritten link and account email. Does not append `email` or `callbackUrl` params.
- `sendSignInLink(email: string, requestHost?: string, callbackUrl?: string): Promise<void>`: normalizes email; resolves origin; calls `adminAuth.generateSignInWithEmailLink(normalizedEmail, { url: `${origin.protocol}//${origin.host}/`, handleCodeInApp: false })`; applies `applyEmailOrigin`; sets `url.searchParams.set("email", normalizedEmail)`; if `callbackUrl` starts with `/` and not `//`, sets `url.searchParams.set("callbackUrl", callbackUrl)`; sends via `sendAuthEmail` with subject `"Sign in to Basement of Stinkology"`, body noting one use/expiry and ignore if unrequested.
- `sendEmailVerification` and `sendEmailInvitation` stay unchanged from main `94bc968` (`src/utils/email.util.ts:101-139`): existing sender `"Basement of Stinkology noreply@basementofstinkology.app"`, existing subjects/bodies and action-path rewrite.

### Endpoint request/response shapes

- `signInLinkPostSchema`: `z.object({ email: emailSchema, callbackUrl: z.string().refine((value) => value.startsWith("/") && !value.startsWith("//"), { message: "Must be a local path." }).optional() })`; exports `SignInLinkPostBody`, `SignInLinkPostErrors = z.inferFlattenedErrors<typeof signInLinkPostSchema>` via `src/features/auth/index.ts`.
- `POST /api/auth/sign-in-link`: body shape above. `findUserByEmail` runs before the send try/catch: a Prisma lookup failure propagates as a 500, not a 204. For valid payloads where lookup succeeds, `sendNoContent(event)` returns 204 with empty body for unknown email (no match, no send), existing account send, and send failure. Send failure logs `console.error("sign-in-link send failed", getSafeErrorLabel(error))` and still returns 204. Invalid schema returns 400 via `defineValidatedEventHandler` with `data` flattened `{ formErrors, fieldErrors }`; for `callbackUrl: "//evil.example"`, `data.fieldErrors.callbackUrl` exists. No session requirement because `/api/auth/*` is exempt in `src/server/middleware/auth.ts`.
- `POST /api/auth/password-reset`: body `{ email: emailSchema }`. Invalid schema -> 400 flattened validation data. Valid payload calls `sendPasswordReset(email, getRequestHost(event))` inside try/catch; any thrown error logs `console.error("password-reset send failed", getSafeErrorLabel(error))` and returns 204 with empty body. No token/action URL/body logging.

### Callback-url helper and sign-in handlers

- `safeLocalCallbackUrl(value: unknown, origin?: string): string | undefined` in `src/utils/callback-url.util.ts`: rejects non-strings, empty values, any value containing `\`, and ASCII control characters (0x00-0x1f, 0x7f); returns local paths starting `/` not `//`; parses same-origin absolute http(s) URLs and converts them to path; resolves final path against origin (or dummy origin when none) with `new URL`, rejects origin mismatch, leading `//`, backslashes, control chars, or credentials, and returns canonical `pathname + search + hash`.
- `/sign-in` computes `safeCallbackUrl = safeLocalCallbackUrl(query.callbackUrl, requestUrl.origin)` via `useRequestURL()`. Both credentials submit and `handleGoogleSignIn` use `safeCallbackUrl ?? "/"`. Safe `/movies` and same-origin absolute callback URLs forward as local paths; `//evil.example`, cross-origin, relative `movies`, and non-string/undefined become `/`. The email-link entry link targets `/sign-in-with-email` with `?callbackUrl=<safe path>` when a safe callback exists, otherwise bare `/sign-in-with-email`.
- `/sign-in-with-email` computes `safeCallbackPath = safeLocalCallbackUrl(route.query.callbackUrl, requestUrl.origin)` and `safeCallbackUrl = safeCallbackPath ?? "/"`. Request/resend callbackUrl is sent only when `safeCallbackPath` exists (omitted otherwise). Completion calls `signIn("email", { email, emailLink: window.location.href, callbackUrl: "/", redirect: false })` and navigates to `window.location.href = safeCallbackUrl` on success so a callback URL with its own `?error=` parameter cannot abort successful completion; retry link includes `?callbackUrl=<safe path>` when safe.

### Google provider and callbacks

- `GoogleProvider` registered only when both `process.env.BOS_GOOGLE_CLIENT_ID` and `process.env.BOS_GOOGLE_CLIENT_SECRET` are set; call `GoogleProvider({ clientId, clientSecret })`. When either/both are missing, providers list has only credentials and email.
- `callbacks.signIn`: if `account?.provider !== "google"` return true. Otherwise require `profile.email_verified === true` and `typeof profile.email === "string"`; failures return `"/sign-in?error=GoogleNoAccount"` before any Prisma lookup/write. Normalize Google email; `findUserByEmail`; if missing or normalized stored email differs -> same redirect. Build update payload: add `emailVerified: true` only when existing is false; add `name` only when existing name empty and profile.name non-empty string; add `avatar` only when existing avatar empty and profile.picture non-empty string. If payload non-empty call `prisma.user.update({ where: { id: existing.id }, data })` else use existing; set `user.id = updated.id`; return true. Preserve `role`, nickname, existing name/avatar, and stored email spelling; update payload contains no `email`/`role`/`nickname` keys.
- `callbacks.jwt`: when `account?.provider === "google"` and `user?.id`, set `token.sub = user.id`; return token. Existing session callback still loads Prisma user by `token.sub`.

### Credentials/email provider normalization

- Credentials provider authorizes `signInWithEmailAndPassword(auth, normalizeEmail(email), password)`; email provider uses `signInWithEmailLink(auth, normalizeEmail(email), emailLink)`. Both call `findExistingUserForSignIn(userCredential.user.email, userCredential.user.emailVerified)`; unknown returns null; no `prisma.user.create`/`upsert` in either provider.

### Page copy and behavior shapes

- `/sign-in` error mapping: `CredentialsSignin` -> `"Incorrect sign in credentials."`; `GoogleNoAccount` -> `"No account found for that Google email. Ask for an invite or sign in with your password."`; other non-empty string except `undefined` and `InviteRequired` -> `"Sign in could not be completed. Try again."`; `InviteRequired` keeps warning `"This account hasn't been invited. Ask a group admin for an invitation."`; invite-only note `"Accounts are invite-only. Ask a group admin for an invitation."`; Google button label `"Sign in with Google"` shown only when `providers?.google`; link text `"Email me a sign-in link"` -> `/sign-in-with-email`; existing Reset Password/Add to Home Screen links and no Sign Up link.
- `/sign-in-with-email`: link mode only when `oobCode` and `mode === "signIn"` query strings; safe callbackUrl is route query string starting `/` not `//` else `/`. Call `signIn("email", { email: linkEmail, emailLink: window.location.href, callbackUrl: safeCallbackUrl, redirect: false })`; on success with `result.url` set `window.location.href = result.url`; if no result, `result.error`, `!result.url`, missing link email, or thrown error -> message `"This sign-in link is invalid or expired. Request a new link."` and link `"Request a new link"` to `/sign-in-with-email`; while completing show `"Signing you in..."`. Request form title `"Sign In with Email"`, email field, button `"Send sign-in link"`, links `"Sign In"` and `"Reset Password"`. Submit calls `/api/auth/sign-in-link` with email and callbackUrl only when route query callbackUrl is safe local path; confirmation alert `"If an account exists for that email, check your inbox for a sign-in link. It may take a minute, and check spam too."` and `"Resend link"` button reuses submitted lowercased email and same safe callbackUrl. `readFetchError` errors set `formErrors` and `setErrors(fieldErrors)`; missing error payload or non-FetchError shows `"Could not send link. Try again."`. `formErrors` may render as alert `.alert-error`; field errors inline via `componentBindsConfig`.
- `/password-reset` success copy: `"If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder."`; only Sign In link, no Sign Up link.
- `componentBindsConfig(state)` returns `{ model: "value", props: { errors: state.errors } }`; vee-validate 4.15.1 callable config applies `props`; `TextField.tsx` renders `<div class="text-sm text-error py-2">` when errors non-empty.

## Code touchpoints

- `src/utils/email-address.util.ts`: new pure `normalizeEmail`.
- `src/utils/callback-url.util.ts`: new pure `safeLocalCallbackUrl`.
- `src/server/utils/existing-user.server.ts`: case-insensitive `findUserByEmail`; `findExistingUserForSignIn` use it and preserve verified state.
- `src/utils/email.util.ts`: import `normalizeEmail`; add `getSafeErrorLabel`, `sendSignInLink`, `sendPasswordReset` using existing origin/Mailjet helpers; leave verification/invitation functions unchanged.
- `src/features/auth/sign-in-link.post.schema.ts`: new schema; export types from `src/features/auth/index.ts`.
- `src/server/api/auth/sign-in-link.post.ts`: new endpoint.
- `src/server/api/auth/password-reset.post.ts`: switch to neutral `sendPasswordReset` + safe logging + `sendNoContent`.
- `src/server/api/auth/[...].ts`: Google provider/callbacks; normalize credential/email inputs; existing-row lookup unchanged gate.
- `src/pages/sign-in.vue`: client `useFetch("/api/auth/providers", { server: false })`; Google button/handler with `safeLocalCallbackUrl`; error copy; email-link entry.
- `src/pages/sign-in-with-email.vue`: request/resend/completion modes, errors, safe callback, window location navigation.
- `src/pages/password-reset.vue`: neutral sent copy.
- `src/features/forms/config/component-binds.config.ts`: lazy callable config with `props.errors`.
- `infrastructure/app/compute/web-cloud-run.ts`: read `BOS_GOOGLE_CLIENT_ID`/`BOS_GOOGLE_CLIENT_SECRET` secrets and add envs.
- `infrastructure/app/Pulumi.dev.yaml`, `infrastructure/app/Pulumi.production.yaml`: add encrypted Google client config entries.
- `README.md`: add `BOS_GOOGLE_CLIENT_ID=<bos-google-client-id>` and `BOS_GOOGLE_CLIENT_SECRET=<bos-google-client-secret>` to env list.
- Tests: see below.

## Test cases

Labels: `existing` means present on branch commit `d612d21`; `new` means added by this resume spec revision. Tests should fail before their slice implementation; on this resume branch the fail-before criterion is evidenced by prior d612d21 test runs and the specific new assertions listed.

### Unit tests (`pnpm test`, Vitest; 16 files, 103 tests currently)

1. `test/unit/existing-user.spec.ts > findExistingUserForSignIn` (existing, 4 tests): case-insensitive normalized lookup, existing row updates by id with no create/upsert, preserve verified true when Firebase false, missing row null with no write.
2. `test/unit/auth-providers.spec.ts` (existing, 2 tests): credentials and email provider normalize mixed-case/whitespace input, return existing row or null, never Prisma create/upsert.
3. `test/unit/auth-google.spec.ts` (12 tests):
   - existing (8 cases plus updated assertions): registers Google only with both secrets; omits with both missing; rejects `email_verified: false` with zero lookup/write; rejects unknown normalized email with no update; existing empty profile update payload exactly `{ emailVerified: true, name, avatar }` and update data has no email/role/nickname; existing populated profile skips update and preserves `email` spelling and `role`; non-Google passes through; JWT sets `token.sub` for Google only.
   - new (4 cases): omits provider when only one secret is set; rejects missing `email_verified`; rejects missing `email`; rejects non-string `email`, each with zero lookup/write.
4. `test/unit/callback-url.spec.ts` (new, 3 tests): keeps `/movies` and `/`; rejects `//evil.example`, absolute `https://evil.example`, relative `movies`; rejects undefined/null/array.
5. `test/unit/email.util.spec.ts` (existing): `sendPasswordReset` normalizes recipient, calls `generatePasswordResetLink` with origin URL and `handleCodeInApp: false`, rewrites `/users/profile/action?mode=resetPassword...`, subject `"Reset your password for Basement of Stinkology"`, sender `"Basement of Stinkology noreply@basementofstinkology.app"`, does not append email/callback; `sendSignInLink` normalizes, rewrites, appends `email=friend%40example.com`, appends safe `callbackUrl=%2Fmovies`, omits unsafe callback, supports loopback origin, subject `"Sign in to Basement of Stinkology"`; verification/invitation regressions unchanged; `getSafeErrorLabel` returns code/name/unknown only.
6. `test/unit/auth-endpoints.spec.ts` (existing, 5 tests): sign-in-link existing sends with existing email/host/callback and 204; unknown no send 204; send failure logs `"sign-in-link send failed"` + label and 204; password-reset calls `sendPasswordReset(email, host)` and 204; failure logs `"password-reset send failed"` + label and 204.

### Cypress tests (`cypress/e2e/auth-recovery.cy.ts`, built server baseUrl `http://localhost:3101`; 22 tests currently)

Slice 1 (4 tests):

1. `shows neutral password-reset confirmation copy with spam hint` (existing): intercept POST reset 204; visit `/password-reset`; submit valid email; assert neutral copy and no Sign Up link.
2. `returns neutral 204 for unknown password-reset emails` (existing): request POST `/api/auth/password-reset` unknown email returns 204 empty body.
3. `rejects invalid password-reset payloads` (new): request POST with `not-an-email` returns 400.
4. `renders password-reset fieldErrors from a 400 response` (new): intercept POST reset 400 `{ data: { formErrors: [], fieldErrors: { email: ["Email is invalid."] } } }`; submit valid email; assert `input[name=email]` ancestor `.text-error` contains `"Email is invalid."` and no `.alert-error`.

Slice 2 (11 tests): 5. `shows the email-link entry on /sign-in` (existing): link text `"Email me a sign-in link"` href `/sign-in-with-email`. 6. `shows the email-link request form on /sign-in-with-email without link params` (existing): email input and `"Send sign-in link"` button visible. 7. `shows an invalid-link message for an invalid email-link code` (existing): exact URL `/sign-in-with-email?mode=signIn&oobCode=invalid&email=friend%40example.com`; live invalid oobCode exercises the same failure path as expired/reused links; assert message `"This sign-in link is invalid or expired. Request a new link."` and link href `/sign-in-with-email`. 8. `shows an invalid-link message when email param is missing` (existing): URL `/sign-in-with-email?mode=signIn&oobCode=valid-without-email`; assert invalid-link message. 9. `shows the request form when mode or oobCode is missing` (new): visit `/sign-in-with-email?mode=signIn` and `/sign-in-with-email?oobCode=abc`; both show email input and `"Send sign-in link"`. 10. `accepts sign-in-link requests with neutral 204 and validates input` (existing): POST unknown 204; invalid email 400; safe callback 204; `callbackUrl: "//evil.example"` 400 with `data.fieldErrors.callbackUrl`. 11. `submits, confirms, and resends an email sign-in link` (existing): intercept 204; submit `friend@example.com`; request body `{ email }`; neutral confirmation; Resend sends same email. 12. `renders formErrors from a 400 response` (existing): intercept 400 formErrors `["Bad email."]`; assert `.alert-error` contains Bad email. 13. `renders fieldErrors from a 400 response` (existing): intercept 400 fieldErrors email `["Email is invalid."]`; assert inline `.text-error` contains and no `.alert-error`. 14. `shows a generic error for 500 and network failures` (existing): intercept 500 then forceNetworkError; assert `"Could not send link. Try again."`. 15. `forwards safe callbackUrl and omits unsafe values` (existing): request with `?callbackUrl=/movies` sends `/movies`; `?callbackUrl=%2F%2Fevil.example` omits callbackUrl.

Slice 3 (4 tests): 16. `hides the Google button when the provider is not configured` (existing): intercept providers without google; button absent. 17. `shows the Google button when the provider is configured` (existing): intercept providers with google; button visible. 18. `shows known sign-in error copy on /sign-in` (new): credentials error shows `"Incorrect sign in credentials."`; GoogleNoAccount shows no-account copy; InviteRequired shows warning; unexpected shows `"Sign in could not be completed. Try again."`. 19. `forwards safe Google callbackUrl and normalizes unsafe values` (new): intercept providers with google and POST `/api/auth/signin/google*` reply `{ url: "/sign-in?googleIntercepted=1" }`; visit `?callbackUrl=/movies`, click button, request body callbackUrl equals `/movies`; visit `?callbackUrl=%2F%2Fevil.example`, request body callbackUrl equals `/`.

Public shell: `cypress/e2e/public-shell.cy.ts` (existing, 18 tests; 17 passing, 1 pre-existing pending): updated password-reset copy assertion, no Sign Up link, signed-out shell routes/hydration.

Slice verification boundaries: Slice 1 acceptance runs Slice 1 unit specs and Slice 1 Cypress tests (1-4) plus public-shell; Slice 2 acceptance runs Slice 2 unit specs and Slice 2 Cypress tests (5-15); Slice 3 acceptance runs Slice 3 unit specs and Slice 3 Cypress tests (16-19). The full auth-recovery and public-shell files run as regression in review/validation after all three slices.

## Verification commands and expected outcomes

Run from `/Users/chris/Code/Personal/basement-of-stinkology-300` with `.env` containing Mailjet/Firebase DB/Google vars; Node 24.24.0 preferred (local v26.5.0 emits engine warning only).

- `pnpm install --frozen-lockfile` -> exit 0.
- `pnpm test` -> exit 0, 16 files and 103 tests pass, 0 failures.
- `pnpm typecheck` -> exit 0.
- `pnpm lint` -> exit 0.
- `pnpm build` -> exit 0.
- Built server start (needs `AUTH_ORIGIN` for auth, both Google secrets for providers google, Mailjet keys or local redaction):
  `PORT=3101 HOST=127.0.0.1 AUTH_ORIGIN=http://localhost:3101/api/auth node --env-file=.env .output/server/index.mjs` (background; wait until `curl -sf http://localhost:3101/sign-in >/dev/null` succeeds).
- Curl checks with `BASE=http://localhost:3101`:
  - `curl -s $BASE/api/auth/providers` -> 200 JSON containing `credentials`, `email`, `google` keys when both Google secrets present; without secrets -> `credentials`,`email` only.
  - `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' --data '{"email":"missing@example.com"}' $BASE/api/auth/sign-in-link` -> `204`, empty body.
  - same with `{"email":"not-an-email"}` -> `400`; same with `{"email":"missing@example.com","callbackUrl":"//evil.example"}` -> `400` and JSON `data.fieldErrors.callbackUrl`.
  - `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' --data '{"email":"missing@example.com"}' $BASE/api/auth/password-reset` -> `204`, empty body; invalid email -> `400`.
  - `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$BASE/users/profile/action?mode=signIn&oobCode=test"` -> `302` to `http://localhost:3101/sign-in-with-email?mode=signIn&oobCode=test`.
  - `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' --data '{"email":"a@b.com","password":"password123"}' $BASE/api/auth/sign-up` -> `403`.
- Cypress:
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/auth-recovery.cy.ts` -> exit 0, 22 passing, 0 failing.
  - `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/public-shell.cy.ts` -> exit 0, 17 passing, 1 pending (pre-existing), 0 failing.
  - Note: dev server (`pnpm exec nuxt dev --port 3100`) can be timing-flaky for public-shell hydration tests; use built server on 3101 for acceptance evidence.
- Deployed manual QA gates (plan lines 211-218): live invite flow, password reset delivery/headers SPF/DKIM/DMARC, email-link request/resend on desktop and phone, Google sign-in dev/prod with role/emailVerified preservation and unknown/unverified denial, existing password sign-in, Cloud Run logs free of action URLs/oobCodes/tokens, 5xx/errors. These are release-change gates and not completed by local commands.

## Docs and generated updates

- Plan/spec traceability updates; README env additions for Google (`README.md:28-29`).
- No Prisma schema or migration changes; no generated API client changes; no new glossary terms; ADR 0001 remains accepted unchanged.
- Rollback per slice: Slice 1 revert lookup/reset/email-helper/form-config/provider-normalization files; Slice 2 remove `/sign-in` link, endpoint/schema, page changes, helper, and Slice 2 tests; Slice 3 remove Google provider/callbacks/button/env/callback-helper/test cases and Google Pulumi config entries. Release rollback: revert feature commit on main, redeploy dev/prod; no data migration.

## Review fix round 1 (review-change round 6)

- S1 critical: `findUserByEmail` now escapes ILIKE wildcards `\`, `%`, `_` and enforces normalized exact equality before return; `action.get.ts` uses the shared lookup; tests cover wildcard escaping and mismatched-row rejection. HTTP lookup failures still propagate as 500.
- Auth1+A1: `safeLocalCallbackUrl(value, origin)` centralizes local/same-origin absolute callback handling; credentials and Google handlers both use it; schema, email-link helper, page request/resend/retry links use the shared helper. Malformed `callbackUrl=movies` normalizes to `/` before credentials submit.
- Auth3: email-link completion signs in with `callbackUrl: "/"` and then navigates to safeCallbackUrl so valid completion is not misread as invalid when callback URL carries an error query param.
- Auth2: email-link entry and invalid-link retry links preserve safe callbackUrl query; original destination survives email-link sign-in.
- T1-T7 tests added: reset URL no email/callback params; sign-in-link lookup rejection 500; resend lowercased email with callbackUrl preserved; absolute/relative unsafe callback cases at helper endpoint/page; Google mismatched row, partial update, empty profile strings; InviteRequired generic alert absence. New tests: unit 100 tests across 16 files; Cypress auth-recovery 21 tests; public-shell 17 pass/1 pending.
- A3 advisory (Google Prisma id handoff mutation across signIn/jwt) left as follow-up for NextAuth upgrade; no current failure on pinned 4.21.1.

## Review fix round 2 (review-change round 7)

- F1 high/block: `safeLocalCallbackUrl` rejects ASCII control chars everywhere, rejects same-origin parsed paths starting `//`, and canonicalizes final paths through `new URL` with origin/leading-slash checks; unit tests cover `	`, `
`, `
`, NUL, same-origin `//`/`///`; endpoint rejects control-char callbackUrl with 400; page omission tests cover encoded control and same-origin double-slash callbackUrl.
- F2 low: added Cypress `completes a valid email-link sign-in and keeps the callback destination` test intercepting POST `/api/auth/callback/email*`, asserting request callbackUrl `/` and email, navigation to `/privacy?error=old`, and no invalid-link copy.
- F3 low: added verify-email action route test for wildcard email escaping (`A_b@Example.com` -> `a\_b@example.com` escaped lookup) and mismatched row rejection (`InviteRequired`, no apply/update).
- Updated checks: pnpm test 16 files/103 tests; typecheck/lint/build exit 0; built-server Cypress auth-recovery 22/22; public-shell 17 pass + 1 pending.

## Open gaps

None requiring planning. Remaining unknowns are deployed manual QA gates: live Mailjet/Gmail delivery and headers, Google OAuth client redirect URI confirmation for localhost/dev/prod, and phone/desktop email-link completion.

## Fix-forward: Mailjet HTTP API transport (2026-12-25)

- Dev verification showed Mailjet SMTP sends failing with `ESOCKET` from the deployed Cloud Run service while local delivered and a same-network Cloud Run job `nodemailer.verify()` succeeded. Fix forward replaces nodemailer SMTP with Mailjet HTTP API v3.1.
- Add `src/services/mailjet.server.ts` `sendMailjetEmail({ to, subject, text })`: reads existing `BOS_MAILJET_API_KEY`/`BOS_MAILJET_API_SECRET`; POSTs `https://api.mailjet.com/v3.1/send` with Basic auth and `Messages[0]` `{ From: { Email: "noreply@basementofstinkology.app", Name: "Basement of Stinkology" }, To: [{ Email: to }], Subject, TextPart }`; throws safe coded errors `mailjet/not-configured`, `mailjet/http-<status>`, or `mailjet/message-<status>` without logging response bodies; accepts only `Messages[0].Status === "success"`.
- `src/utils/email.util.ts` uses `sendMailjetEmail` in `sendAuthEmail`; local unconfigured behavior remains redacted logging (message updated to Mailjet); remove `src/services/nodemailer.ts` unused module. Keep package dependency cleanup as follow-up (no lockfile churn).
- Tests: `test/unit/mailjet.server.spec.ts` covers credentials missing, request URL/headers/payload, HTTP error code, message status error/unknown; existing email util tests run against mocked `sendMailjetEmail`. Local built-server password reset to a temp `@example.com` Firebase user returned 204 with no error log.
- Verification: `pnpm test` 17 files/108 tests, `pnpm typecheck`/`pnpm lint`/`pnpm build` exit 0.
