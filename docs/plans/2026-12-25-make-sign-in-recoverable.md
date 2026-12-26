---
title: Make sign-in recoverable (resume on invite-only main)
status: active
date: 2026-12-25
Supersedes: docs/plans/2026-12-21-make-sign-in-recoverable.md
---

# Make sign-in recoverable (resume on invite-only main)

## Ticket and baseline

Ticket [#300](https://github.com/dierkens-dev/basement-of-stinkology/issues/300), selected from `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 1. The Dec 21 branch was blocked on auth-file overlap with #309 and #340. This resume starts from main `94bc968` (`v1.5.22` plus release docs) and branch head `d612d21164c191ae146a2b27f8016a13068bf816` in `/Users/chris/Code/Personal/basement-of-stinkology-300`.

Already settled on main or in accepted decisions:

- #340 made `/sign-up` an invite-only info page and `POST /api/auth/sign-up` returns 403 (`git show 94bc968:src/server/api/auth/sign-up.post.ts:1-12`); both credential providers require an existing Prisma user through `findExistingUserForSignIn` (`git show 94bc968:src/server/api/auth/[...].ts:1-128`).
- #314/#340 moved verification and invitation emails onto Mailjet and rewrite Firebase `/__/auth/action` links to `/users/profile/action` (`git show 94bc968:src/utils/email.util.ts:14-130`).
- #307 shipped the signed-out public shell; the branch keeps its header/footer and link assertions.
- ADR `docs/adr/0001-google-sign-in-via-nextauth-oauth.md:15-26` records the human-confirmed NextAuth Google approach: match verified Google email to an existing Prisma user, never create accounts, and keep password/email-link auth on Firebase. It requires a Google OAuth client and `BOS_GOOGLE_CLIENT_ID`/`BOS_GOOGLE_CLIENT_SECRET` in Pulumi/Cloud Run but does not enumerate redirect URI values; those come from the configured hosts in `infrastructure/app/compute/web-cloud-run.ts:145-152` and `nuxt.config.ts:40-43`.
- `package.json:31` uses `@sidebase/nuxt-auth ^1.5.0`, `package.json:74` `@vee-validate/zod 4.15.1`, `package.json:77-78` Firebase 13/admin 14, `package.json:82` next-auth 4.21.1, `package.json:84` Nuxt 4.7.1, `package.json:92` Zod 4.6.7, and `package.json:54` Vitest 5.1.2 with `test/unit/**/*.spec.ts` matching `vitest.config.ts`.

Ticket #300's original Firebase Google wording is superseded by accepted ADR 0001. Its invite-link routing requirement is already fixed by #314/#340 link rewriting but remains a deployed manual QA check in this plan.

## Intended outcome

Returning members can sign in with an emailed sign-in link or Google without remembering a password. Password-reset and email-link request responses are neutral. Every sign-in path still requires an existing admin-invited Prisma account. Inline field validation errors render under inputs again.

## Ticket traceability and done criteria

| Ticket criterion                                                                          | Plan coverage                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invite email link reaches a working host/path and completes sign-in                       | Link generation already rewrites `/__/auth/action` to `/users/profile/action` (`src/utils/email.util.ts:44-54`); Slice 2 completion and release manual QA verify invite link through `/sign-in-with-email` with role preserved. |
| Email-link entry on `/sign-in` with request, confirmation, resend                         | Slice 2 UI, endpoint, and tests.                                                                                                                                                                                                |
| Password reset delivered by domain sender, neutral responses                              | Slice 1 `sendPasswordReset` via existing Mailjet helper and neutral endpoint/page copy.                                                                                                                                         |
| Google OAuth provider, existing-account mapping, account-collision policy tested          | Slice 3 NextAuth provider per ADR 0001; no Firebase Google provider, so duplicate-account collision on Google is not hit; existing password/email-link paths unchanged.                                                         |
| Existing email/password sign-in keeps working                                             | Preserved provider behavior; Slice 1 only normalizes input and case-insensitive lookup; Slice 3 adds Google without changing existing providers; manual QA.                                                                     |
| Email-link, reset, invite, password-reset, Google, and password sign-in verified deployed | Slice acceptance commands plus release manual QA gates below; not deferred from the plan.                                                                                                                                       |
| Release logs safe; Mailjet headers verified                                               | Slice 1/2/3 stop conditions and release manual QA gates below.                                                                                                                                                                  |

## Scope

- Slice 1: add case-insensitive existing-user lookup and email normalization, neutral Mailjet password-reset sending/page copy, provider input normalization, and the VeeValidate `componentBindsConfig` field-error fix.
- Slice 2: add `POST /api/auth/sign-in-link` plus `/sign-in-with-email` request, resend, and completion flows and the `/sign-in` email-link entry.
- Slice 3: add Google OAuth provider wiring, `/sign-in` button/error handling, Cloud Run env, Pulumi dev/production secrets, and README env docs.
- Add Vitest and Cypress coverage per slice and run built-server/deployed verification.

## Non-goals

- Public self-service sign-up or creating Prisma users from any sign-in path. Sign-up stays invite-only from #340.
- Schema migrations, role changes, PATCH/DELETE authorization (#309), or legacy mixed-case data migration (#323); lookups are case-insensitive and stored spelling is preserved.
- Apple sign-in or rate-limit infrastructure; accepted small-group risk and follow-ups.
- New glossary terms or a new ADR; ADR 0001 remains the governing record.

## Approach and tradeoffs

Chosen approach:

1. Extend the existing Mailjet auth email helper in `src/utils/email.util.ts` (`resolveEmailOrigin`, `applyEmailOrigin`, `sendAuthEmail` at lines 14-99 on main) with `sendPasswordReset` and `sendSignInLink` instead of adding a second email path. Preserves #314/#340 origin rules and path rewrite.
2. Use one pure `normalizeEmail` helper and one case-insensitive `findUserByEmail` Prisma lookup shared by reset endpoint input, sign-in-link lookup, credential providers, and Google callbacks. Do not migrate legacy email spelling; compare normalized emails and update rows by id.
3. Reuse `/sign-in-with-email` as the single email-link screen with request/resend and completion modes instead of adding another route. Match installed `@sidebase/nuxt-auth` 1.5 behavior: `signIn("email", { redirect: false })` returns `{ error, status, ok, url }`; navigate to `url` only on success, keep errors on the page.
4. Add NextAuth `GoogleProvider` gated on both Pulumi secrets, with `signIn` and `jwt` callbacks per ADR 0001. No Firebase Google provider and no account-linking table.
5. Keep neutral 204 responses for valid email input on reset and sign-in-link endpoints, logging only safe error labels; no new rate limiter.
6. Update `componentBindsConfig` from object `mapProps` to the lazy function shape `props: { errors }` because VeeValidate 4.15.1 runtime only applies callable config props, causing server field errors to disappear.

Tradeoffs:

- Mailjet reset sends need server link generation and custom templates, but keep one sender/domain and fix Gmail spam/domain trust.
- Case-insensitive lookup without migration avoids data risk and preserves legacy spellings, but every lookup must use the shared matcher and existing duplicate-free parity is assumed.
- Neutral 204 hides account existence but also hides delivery failures from callers; failures are logged safely and stop points/manual QA cover delivery.
- Conditional Google registration keeps local/test environments usable without secrets, but a missing secret silently hides the button until deploy checks confirm `/api/auth/providers` lists `google`.
- No rate limiter keeps scope small; accepted risk is email spam against known accounts only.

Rejected alternatives:

- Firebase client Google popup + custom credentials exchange: rejected by ADR 0001 because it adds Firebase provider wiring and account-collision/linking handling for existing password users.
- Auto-create Viewer accounts on Google or email-link sign-in: rejected to keep the private group invite-only.
- Lowercase backfill migration for mixed-case Prisma emails: rejected; case-insensitive lookup plus exact normalized equality suffices and avoids touching legacy rows.
- New standalone sign-in-link page: rejected; `/sign-in-with-email` already exists and handles link params.
- Add rate limiting now: rejected for scope; endpoints only send to existing accounts, failures logged.
- Keep object `mapProps` config and ignore fieldErrors: rejected because server validation errors would remain invisible.

## Decisions

Human-confirmed earlier records carried forward:

- ADR 0001: NextAuth Google OAuth matched to existing Prisma user by verified email; no account creation; existing password/email-link flows stay on Firebase.
- 2026-12-21 approvals: Mailjet domain sender for auth emails, neutral reset/sign-in-link responses, existing-account-only email-link/Google sign-in, Google profile fill only when empty, Google button on `/sign-in` only, no rate-limit infrastructure, Apple deferred.
- #340 policy: invite-only access; sign-up page is info-only and `POST /api/auth/sign-up` returns 403; existing/admin-created Prisma users remain allowed.

Agent-recorded routine choices for this resume:

- Normalize lookup input with trim+lowercase and use Prisma `findFirst` exact case-insensitive equality; preserve existing mixed-case stored spelling and preserve `emailVerified: true` when Firebase reports false.
- Keep Firebase path rewrite and origin rules in `src/utils/email.util.ts`; new helpers append normalized `email` and only safe local `/` callbackUrl without `//`.
- Register Google only when both `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET` are set; unknown or unverified Google profiles redirect to `/sign-in?error=GoogleNoAccount` with zero writes.
- Use `useFetch("/api/auth/providers", { server: false })` on `/sign-in` so provider visibility is client-driven and testable.
- Fix shared form error binding with lazy `componentBindsConfig`, not page-local workarounds.
- Log `getSafeErrorLabel` code/name only; never action URLs, oobCodes, API keys, or email bodies.
- Required Google OAuth client redirect URIs are agent-recorded from the configured hosts (`infrastructure/app/compute/web-cloud-run.ts:145-152`, `nuxt.config.ts:40-43`): `http://localhost:3000/api/auth/callback/google`, `https://dev.basementofstinkology.app/api/auth/callback/google`, `https://basementofstinkology.app/api/auth/callback/google`. ADR 0001 requires the OAuth client/secrets but does not list these values.

## Repo facts

- `src/server/utils/existing-user.server.ts` on branch uses `findFirst` with `email.equals: normalizeEmail(email), mode: "insensitive"` and updates by id; main `94bc968` used `findUnique` exact email.
- `src/utils/email.util.ts:14-54` resolves `AUTH_ORIGIN`/loopback host and rewrites `/__/auth/action` to `/users/profile/action`; `:62-99` sends via `transport.sendMail` from `noreply@basementofstinkology.app`; `:120-...` on branch adds `getSafeErrorLabel`, `sendSignInLink`, `sendPasswordReset`.
- `src/server/api/auth/[...].ts:1-128` at main `94bc968` has only credentials/email providers and `findExistingUserForSignIn`; branch `src/server/api/auth/[...].ts:1-221` adds Google import/callback at `:6`, `:32-115`, conditional provider registration at `:117-126`, and normalizes provider emails.
- `src/features/auth/sign-in-link.post.schema.ts:1-17` defines `email` plus local-path `callbackUrl` validation; exported from `src/features/auth/index.ts:1-14`, following `src/features/auth/password-reset.post.schema.ts:1-11` and exports `:2-8`.
- `src/server/api/auth/sign-in-link.post.ts:1-25` imports schema/lookup/email helpers and sends neutral 204; `/api/auth/*` is exempt from session middleware (`src/server/middleware/auth.ts`), so endpoint validates input itself.
- `src/pages/sign-in.vue:44-46` fetches providers client-side; `:50-68` error copy covers CredentialsSignin, GoogleNoAccount, generic errors; `:79-88` Google button handler; `:97-104` conditional button; `:138-157` auth links include email-link entry.
- `src/pages/sign-in-with-email.vue` link mode at `:19-22`, safe callback at `:26-33`, completion at `:41-82`, request/resend/errors at `:102-155`, templates at `:159-225`.
- `src/pages/password-reset.vue:56-68` shows neutral sent copy; `src/server/api/auth/password-reset.post.ts:1-17` calls `sendPasswordReset` and returns neutral `sendNoContent`.
- `src/features/forms/config/component-binds.config.ts:1-11` on branch uses callable config returning `model: "value", props: { errors }`; `src/components/TextField.tsx:38-70` renders `props.errors`; VeeValidate 4.15.1 runtime reads `config.props`/callable props and ignores object `mapProps`.
- `infrastructure/app/compute/web-cloud-run.ts:25-28,145-152,171-188` reads Mailjet/Google secrets, sets `AUTH_ORIGIN` per stack, and adds Google secrets/env; Pulumi dev/prod tails carry encrypted Google client secrets; `README.md:24-35` documents env keys including new Google vars.
- Tests: `test/unit/existing-user.spec.ts`, `test/unit/email.util.spec.ts`, `test/unit/auth-providers.spec.ts`, `test/unit/auth-google.spec.ts`, `test/unit/auth-endpoints.spec.ts`, `cypress/e2e/auth-recovery.cy.ts` (14 tests), `cypress/e2e/public-shell.cy.ts` (18 tests, 1 pre-existing pending).
- Local Node v26.5.0 warns engine wants 24.24.0; `pnpm test` 86/86, `pnpm typecheck` exit 0, `pnpm lint` exit 0, `pnpm build` exit 0 on branch head d612d21.

## Planning lenses

### UI lens

- Trigger paths: `src/pages/sign-in.vue`, `src/pages/sign-in-with-email.vue`, `src/pages/password-reset.vue`, `src/components/auth/Card.tsx`, `CardBody.tsx`, `CardTitle.tsx`, `CardActions.tsx`, `CardLinks.tsx`, `src/components/TextField.tsx`, `src/components/SubmitButton.tsx`, `src/utils/read-fetch-error.util.ts`, `src/features/forms/config/component-binds.config.ts`, `src/composables/useInstalledMode.ts`, `src/layouts/default.vue`, `src/components/PublicHeader.vue`, `src/components/PublicFooter.vue`.
- Reused: `AuthCard*` components (`src/components/auth/*`), `TextField` (`src/components/TextField.tsx`), `SubmitButton` (`src/components/SubmitButton.tsx`), `readFetchError` (`src/utils/read-fetch-error.util.ts`), `componentBindsConfig` (`src/features/forms/config/component-binds.config.ts`), `useInstalledMode` (`src/composables/useInstalledMode.ts`), public shell layout/header/footer (`src/layouts/default.vue`, `src/components/PublicHeader.vue`, `src/components/PublicFooter.vue`).
- Missing: inline field error propagation through `componentBindsConfig`; Map to Slice 1 (callable config with `props.errors`), used by Slice 2 validation responses. No new shared UI components.
- Reused provider endpoint pattern: `useFetch` in pages (`src/pages/index.vue` and `sign-in.vue`); no new store.

### API lens

- Trigger paths: `src/server/api/auth/[...].ts`, `src/server/api/auth/password-reset.post.ts`, new `src/server/api/auth/sign-in-link.post.ts`, `src/features/auth/*`, `src/server/utils/existing-user.server.ts`, `src/utils/email.util.ts`, `src/server/utils/validated-handler.server.ts`.
- Reused: `defineValidatedEventHandler` pattern (`src/server/utils/validated-handler.server.ts:6-35`, auto-imported by Nitro as in `src/server/api/admin/users/index.post.ts:10-19`), `getErrorMessage` (`src/features/auth/utils/firebase-errors.util.ts`), existing Mailjet/origin helpers (`src/utils/email.util.ts:14-99`), existing-user lookup pattern (`src/server/utils/existing-user.server.ts`), `/api/auth` middleware exemption (`src/server/middleware/auth.ts`), `getRequestHost` Nitro auto-import (used at `src/server/api/admin/users/index.post.ts:18` and `src/server/api/users/me/resend-verification.post.ts:55`), schema/export pattern (`src/features/auth/password-reset.post.schema.ts:1-11`, `src/features/auth/index.ts:1-14`).
- Missing: `normalizeEmail`, `findUserByEmail`, `sendSignInLink`, `sendPasswordReset`, `getSafeErrorLabel` (Slices 1-2), `signInLinkPostSchema` and `sign-in-link.post.ts` endpoint (Slice 2), Google provider/callbacks (Slice 3). New endpoint is justified because password reset only accepts email and has no link-request surface; `signInLinkPostSchema` follows the existing `password-reset.post.schema.ts` pattern and exports from `src/features/auth/index.ts`; no new external contract beyond public `/api/auth/*` routes.

### Data lens

- Trigger paths: `prisma/schema.prisma` User model, `src/server/utils/existing-user.server.ts`, `src/server/api/auth/[...].ts`, `src/server/api/auth/sign-in-link.post.ts`.
- Reused: existing `User{id,email,emailVerified,name,avatar,role}` fields, Prisma `findFirst`/`update` by id; no schema change, no migration, no new tables.
- Missing: none needed. New pure `normalizeEmail` helper maps to Slice 1 and is used by lookup, email helpers, and providers; no data backfill. Lookup keeps stored email spelling and writes only verified/profile fields when empty.

## Behavior and failure paths

### Shared lookup and normalization

- `normalizeEmail` trims and lowercases input. `findUserByEmail` queries `email.equals: normalizeEmail(email), mode: "insensitive"`; `findExistingUserForSignIn` returns null when missing (no create/upsert) and updates by id with `emailVerified: existing.emailVerified || emailVerified`.

### Email-link request, resend, completion

- Without `mode=signIn` and `oobCode`, `/sign-in-with-email` shows the request form. Valid email posts to `/api/auth/sign-in-link`; confirmation is neutral ("If an account exists...") and Resend calls the same endpoint with preserved safe callbackUrl.
- `sign-in-link.post` validates schema: invalid email or unsafe callbackUrl -> 400 fieldErrors/formErrors (rendered inline after Slice 1); valid unknown email -> 204, no send; existing account -> send Mailjet link with rewritten origin/path, `email`, optional safe callbackUrl; send failure -> log `getSafeErrorLabel` only, still 204.
- With `mode=signIn` + `oobCode`, page requires `email` param; missing email shows invalid-link message and "Request a new link" link. Completion calls `signIn("email", { email, emailLink: window.location.href, callbackUrl: safeCallbackUrl or "/", redirect: false })` in try/catch. Success with `result.url` navigates `window.location.href = result.url`; `result.error`, missing url, thrown network/malformed error stay on page with "This sign-in link is invalid or expired. Request a new link." No uncaught error or redirect to `/sign-in?error=CredentialsSignin`.
- Existing invite links keep working through `/users/profile/action` redirect to `/sign-in-with-email`; first sign-in marks existing row verified and preserves role.

### Neutral Mailjet password reset

- `/api/auth/password-reset` validates `email` schema (invalid -> 400); valid email calls `sendPasswordReset(email, host)` which normalizes email, builds reset link with `adminAuth.generatePasswordResetLink`, rewrites origin/path, sends via Mailjet; unknown/Firebase/Mailjet errors log safe label and return 204 with empty body. Page shows neutral "If an account exists..." copy with spam hint.
- No action URL, oobCode, API key, token, or email body appears in logs.

### Google sign-in and provider behavior

- `/api/auth/providers` lists `google` only when both Google secrets are configured; `/sign-in` fetches providers client-side and renders "Sign in with Google" only when listed. `handleGoogleSignIn` calls `signIn("google", { callbackUrl: safe query callbackUrl or "/" })`; `GoogleNoAccount` error copy explains asking for an invite or using password; generic OAuth callback/deny errors show generic sign-in error; `InviteRequired` alert stays unchanged; invite-only note and no Sign Up link remain.
- Google callback `signIn`: non-google accounts pass through; `profile.email_verified !== true` or missing string email -> `/sign-in?error=GoogleNoAccount` with zero lookups/writes; existing row found case-insensitively and exact normalized equality checked; missing row -> GoogleNoAccount zero writes; existing row updates `emailVerified` if false and fills `name`/`avatar` only when empty, preserves role/email spelling; updates JWT `user.id`/`token.sub` to Prisma id. Unknown provider errors/cancel return error.
- Credentials and email providers normalize input email before Firebase calls, require existing Prisma row via `findExistingUserForSignIn`, retain verified true, and never create/upsert Prisma rows.

### Field error binding

- `componentBindsConfig(state) => ({ model: "value", props: { errors: state.errors } })`; VeeValidate 4.15.1 `defineComponentBinds` accepts callable config and returns reactive props; `TextField` renders `.text-error` when `errors` non-empty. Object `mapProps` no longer works in this runtime.

## Slices

### Slice 1: Neutral Mailjet password reset, case-insensitive lookup, and inline field error mapping

- **Value:** Members receive domain-sender reset emails with neutral responses; existing-account matching works for mixed-case addresses without migrations; server validation field errors render inline under inputs.
- **Scope:** add `src/utils/email-address.util.ts`; update `src/server/utils/existing-user.server.ts` (`findUserByEmail`, preserve verified); add `sendPasswordReset`/`getSafeErrorLabel` to `src/utils/email.util.ts`; update `src/server/api/auth/password-reset.post.ts` and `src/pages/password-reset.vue`; normalize credential/email provider inputs in `src/server/api/auth/[...].ts`; update `src/features/forms/config/component-binds.config.ts`; add unit tests in `test/unit/existing-user.spec.ts`, `test/unit/email.util.spec.ts`, `test/unit/auth-endpoints.spec.ts`, `test/unit/auth-providers.spec.ts`; create `cypress/e2e/auth-recovery.cy.ts` with password-reset neutral-copy, endpoint 204/400, and field-error (intercept POST `/api/auth/password-reset` 400 with `fieldErrors.email`) tests; update `cypress/e2e/public-shell.cy.ts` reset copy.
- **Behavior and failure paths:** invalid email 400; valid existing/unknown account 204; unknown/Firebase/Mailjet failures logged safe label and 204; reset link origin/path rewrite; no Prisma create/upsert; local loopback allowed; deployed missing `AUTH_ORIGIN` fails closed for sends; `/password-reset` field error renders `.text-error` via componentBindsConfig.
- **Acceptance criteria:** unit tests for lookup normalization, preserve verified, reset send/skip/failure safe logging; built-server curl invalid/unknown 204/400; new password-reset field-error Cypress assertion passes; public-shell reset copy test passes; logs contain no tokens.
- **Verification:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, built-server curl invalid/unknown reset, Cypress `auth-recovery.cy.ts` reset/field-error tests and `public-shell.cy.ts`; deployed dev/prod delivery manual QA gate.
- **Docs updates:** plan/spec references; no README changes.
- **Depends on:** none.
- **Rollback or stop:** revert slice files; no schema/data changes. Stop if unknown email sends mail or any sign-in path writes Prisma rows, or live reset still lands in spam after header check.

### Slice 2: Email-link request, resend, and completion

- **Value:** Members can request or resend a sign-in link and sign in from email without a password, with clear recovery for invalid links.
- **Scope:** add `src/features/auth/sign-in-link.post.schema.ts` and export from `src/features/auth/index.ts`; add `src/server/api/auth/sign-in-link.post.ts`; add `sendSignInLink` in `src/utils/email.util.ts`; add `/sign-in-with-email` request/resend/completion and `/sign-in` entry; extend `cypress/e2e/auth-recovery.cy.ts` with email-link tests (request form, submit/resend, invalid link, missing email/mode/oobCode/reused link, callback forwarding, endpoint 204/400, formErrors/fieldErrors); update `public-shell.cy.ts` if link text expectations change; unit tests `auth-endpoints.spec.ts`, `email.util.spec.ts`.
- **Behavior and failure paths:** described above; 204 unknown vs existing; 400 invalid/callbackUrl; safe callback preserved on request/resend; invalid/link missing email error state; thrown/no-url handled; success navigates result.url.
- **Acceptance criteria:** email-link tests added in this slice pass (entry link, request form, resend, invalid/missing/reused link, endpoint 204/400, callback safety); unit tests pass; endpoint curl invalid 400, unknown 204; built-server action route 302; deployed email link completes and preserves role.
- **Verification:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, built-server `cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/auth-recovery.cy.ts` (Slice 2 email-link cases), curl sign-in-link; manual QA on deployed dev/prod with real Mailjet link.
- **Docs updates:** README sign-in notes if needed; update plan/spec and ticket.
- **Depends on:** Slice 1 (field error display, lookup/email helpers).
- **Rollback or stop:** remove `/sign-in` link, endpoint/schema, page changes, and Slice 2 tests; existing invite links remain on action route and old page behavior. Stop if invite links regress, link completion errors leak, or any sign-in creates Prisma rows.

### Slice 3: Google OAuth sign-in for existing accounts

- **Value:** Existing members sign in with Google and land on their existing role with verified/profile fields filled; unknown or unverified Google accounts are denied with zero writes.
- **Scope:** add Google provider/callbacks to `src/server/api/auth/[...].ts`; add button/error copy in `src/pages/sign-in.vue`; wire `BOS_GOOGLE_CLIENT_ID`/`BOS_GOOGLE_CLIENT_SECRET` in `infrastructure/app/compute/web-cloud-run.ts`, Pulumi dev/prod YAML, README env list; add `test/unit/auth-google.spec.ts` and update `auth-providers.spec.ts`; extend `cypress/e2e/auth-recovery.cy.ts` with Google button/provider visibility and sign-in error-copy tests.
- **Behavior and failure paths:** provider only when both secrets; callback requires verified Google email and existing Prisma row; rejects unknown/missing with GoogleNoAccount and zero writes; updates verified/fills empty name/avatar; preserves role/email spelling; JWT subject set; OAuth cancel/deny shows error on `/sign-in`; missing config hides button and blocks release.
- **Acceptance criteria:** unit tests for registration/secret gating/verified/unknown/fill/JWT/role-preservation/email-spelling; providers endpoint local lists `google` when env set; Cypress Google button show/hide and sign-in error copy tests pass; deployed dev/prod manual Google sign-in with existing admin; unknown/unverified paths verified; existing password/email-link unaffected.
- **Verification:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, local curl `/api/auth/providers`, built-server Cypress auth-recovery (Slice 3 cases) and public-shell, deployed dev/prod Google sign-in manual QA and logs.
- **Docs updates:** README env list; ADR 0001 already accepted; no new glossary/ADR.
- **Depends on:** Slice 1 lookup/normalization; human-created Google OAuth client and redirect URIs plus Pulumi secrets; pre-existing provider docs.
- **Rollback or stop:** remove Google provider/callbacks/button and env reads/config (or remove both Pulumi secrets to hide provider); password/email-link auth unaffected. Stop if providers lacks google after deploy, OAuth redirect/callback errors block members, or any Google path writes Prisma rows for unknown/unverified accounts.

## Risks and rollback

- **Email delivery:** Mailjet failures return neutral 204 and may leave members without links; log safe error labels and verify delivery headers on deployed dev/prod before release. Stop if reset/email-link/invite mail lands in spam or SPF/DKIM/DMARC fails.
- **Token leakage:** Action links include oobCode/apiKey; never log or paste links/tokens/bodies. Stop if logs contain them.
- **Origin/link rewriting:** `AUTH_ORIGIN` rules and `/__/auth/action` rewrite are shared by verification/invitation/reset/sign-in link. Stop if generated link path changes to `/__/auth/action` or non-local host lacks configured origin.
- **Existing account gating:** every sign-in path must keep existing-row-only behavior; unit tests assert no `prisma.user.create/upsert` in providers and Google unknown/refused paths. Stop if any deployed sign-in creates rows.
- **Mixed-case emails:** lookup is exact case-insensitive, stored spelling preserved; no migration. Stop if deployed parity reveals duplicates or missing matches; #323 remains separate.
- **OAuth configuration:** missing/invalid Google secrets hide provider; required redirect URIs from configured hosts are agent-recorded as `http://localhost:3000/api/auth/callback/google`, `https://dev.basementofstinkology.app/api/auth/callback/google`, and `https://basementofstinkology.app/api/auth/callback/google` (ADR 0001 requires the OAuth client/secrets without listing these URIs; hosts come from `infrastructure/app/compute/web-cloud-run.ts:145-152` and `nuxt.config.ts:40-43`); stop if providers lacks google or callbacks fail.
- **Form error binding regression:** `componentBindsConfig` affects all forms; stop if public shell or auth form tests regress.
- **Per-slice rollback:** Slice 1 revert lookup/reset/email-helper/form-config/provider-normalization files (no data changes); Slice 2 remove link/endpoint/page changes/tests; Slice 3 remove provider/button/env/tests (and optionally remove Pulumi secrets). Release rollback is revert feature commit on main and redeploy dev/prod per release contract; no schema migrations.
- **Missing audits:** live Mailjet/Gmail delivery and headers, Google OAuth client redirect URI confirmation, deployed dev/prod end-to-end manual QA for invite, password-reset, email-link, Google, and password; these are release gates and not completed by local tests.

## Release manual QA gates

- Invite flow on dev/prod: invite test member, email arrives from domain sender, action route to `/sign-in-with-email`, completes sign-in, role preserved.
- Password reset on dev/prod: existing account receives domain email; link opens `/password-update` and completes; unknown email same neutral 204/no email.
- Email-link sign-in on desktop and phone/browser: request, resend, open link, reach `/` or callback; invalid/expired/reused stays with friendly error; neutral unknown response.
- Google sign-in dev/prod: `/api/auth/providers` lists `google`; existing account signs in with role preserved and `emailVerified` true; unknown and unverified Google profiles denied with no writes; cancel/deny alert.
- Existing email/password sign-in still works; legacy Firebase-only recovery and public sign-up are superseded by #340 (production parity audit 2026-12-25: 7 exact matches, 1 Prisma-only, 0 Firebase-only).
- Cloud Run logs no errors/5xx or leaked action links/oobCodes/tokens; Mailjet headers SPF/DKIM/DMARC pass.

## Open questions

- Confirm Google OAuth client ID/secret and authorized redirect URIs for localhost, dev, and production before Slice 3 release.
- Confirm Mailjet/Gmail delivery and headers during deployed manual QA.

## Fix-forward: Mailjet HTTP API transport (2026-12-25)

Dev release verification found Mailjet SMTP sends failing ESOCKET from the Cloud Run service only. Fix-forward replaces nodemailer SMTP with Mailjet HTTP API v3.1 through `src/services/mailjet.server.ts`, reusing existing Mailjet env credentials and sender identity, with safe error codes and no body/token logging. No new dependencies, schema, or infrastructure changes. Verified locally by unit tests (17 files/108 tests), typecheck/lint/build exit 0, and local built-server reset smoke to a temp `@example.com` Firebase user with no send error. Requires review/verification and dev re-release before production.
