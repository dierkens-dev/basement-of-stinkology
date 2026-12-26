---
title: Make sign-in recoverable (resume on invite-only main)
status: active
date: 2026-12-25
Supersedes: docs/plans/2026-12-21-make-sign-in-recoverable.md
---

# Make sign-in recoverable

## Ticket and baseline

Ticket [#300](https://github.com/dierkens-dev/basement-of-stinkology/issues/300), selected from `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 1.

The Dec 21 branch was blocked on auth-file overlap with #309 and #340. Main now includes:

- #340 phase 2 invite-only access: `/sign-up` is an invite-only info page, `POST /api/auth/sign-up` returns 403, and both credential providers require an existing Prisma user through `findExistingUserForSignIn`.
- #314 email fixes: verification and invitation email helpers already rewrite Firebase `/__/auth/action` links to `/users/profile/action`, use `AUTH_ORIGIN` or loopback origin rules, and send Mailjet mail through `src/utils/email.util.ts`.
- Nuxt 4, `@sidebase/nuxt-auth` 1.5.x, Zod 4, Vitest unit harness, and the public signed-out shell from #307.

## Intended outcome

Returning members can sign in with an emailed sign-in link or Google without remembering a password. Password reset and email-link request responses are neutral. All sign-in paths still require an existing Prisma account created by an admin invite, and the public `/sign-up` page stays invite-only.

## Scope

- Add an email-link request endpoint and rework `/sign-in-with-email` for request, resend, and link completion with friendly invalid-link errors.
- Send password reset links through Mailjet from `noreply@basementofstinkology.app` with a neutral 204 response, and update the reset page copy.
- Add Google OAuth through NextAuth for existing Prisma users only, with verified-email, existing-account, profile-fill, role-preservation, and JWT subject rules.
- Normalize and look up sign-in emails case-insensitively without migrating legacy email spelling.
- Add Pulumi and Cloud Run config for `BOS_GOOGLE_CLIENT_ID` and `BOS_GOOGLE_CLIENT_SECRET`.
- Restore field error mapping for `defineComponentBinds` on vee-validate 4.15.1 so endpoint validation errors render inline.
- Cover the above with Vitest and Cypress tests.

## Non-goals

- Public self-service sign-up or creating Prisma users from sign-in. Sign-up stays invite-only and sign-in never creates rows.
- Schema migrations, role changes, PATCH/DELETE authorization (#309), or Apple sign-in.
- Email normalization migrations for legacy mixed-case Prisma rows (#323); lookups are case-insensitive and existing spelling is preserved.
- Full manual QA automation for live Mailjet delivery or Google OAuth client setup; those stay on the ticket manual QA checklist.

## Behavior and failure paths

- Email-link request `POST /api/auth/sign-in-link` validates `email` and optional local-path `callbackUrl`. It looks up an existing Prisma row case-insensitively; unknown emails return 204 with no send. Existing accounts receive a Mailjet email with `${origin}/users/profile/action?mode=signIn...`, `email`, and optional safe `callbackUrl`; send failures log only a safe error label and still return 204.
- `/sign-in-with-email` without link params shows the request form and resend state with neutral copy. With `mode=signIn` and `oobCode`, it completes `signIn("email", { redirect: false })` using `window.location.href`; missing email, failed sign-in, or invalid/expired/reused links stay on the page with a friendly message and retry link.
- Password reset `POST /api/auth/password-reset` generates a Firebase reset link server-side, rewrites the origin/path through the existing helper, sends through Mailjet, logs safe error labels, and returns 204 for valid input even when the account is missing or sending fails. The page shows neutral "if an account exists" copy.
- Google sign-in appears on `/sign-in` only when `/api/auth/providers` lists it. The provider is registered only when both secrets exist. Callback `signIn` requires `profile.email_verified === true` and an existing Prisma row matched case-insensitively; unknown or unverified profiles redirect to `/sign-in?error=GoogleNoAccount` with zero writes. Existing users get `emailVerified = true`, fill only missing `name`/`avatar`, keep `role` and email spelling, and JWT `sub` is the Prisma user id.
- Credential and email providers normalize the input email before Firebase calls. `findExistingUserForSignIn` uses case-insensitive lookup and preserves an already-verified state when Firebase reports false.
- `componentBindsConfig` uses the vee-validate 4.15 lazy config shape (`props: { errors }`) so inline field errors render under inputs.
- Sign-in error copy keeps `CredentialsSignin` and `InviteRequired` behavior, adds `GoogleNoAccount`, and keeps the invite-only note with no Sign Up link.

## Risks and stop points

- Stop if any sign-in path creates a Prisma user, if Google sign-in bypasses verified-email or existing-row checks, or if a generated link still targets `/__/auth/action`.
- Stop if `/api/auth/providers` lacks Google after deploy (check secrets and OAuth redirect URIs).
- Stop if Mailjet sends fail in deployed dev/prod or if logs include action URLs, oobCodes, tokens, or email bodies.
- Email-link request endpoints have no new rate limiter; accepted for the small private group and failures are logged safely.

## Open questions

- Confirm Google OAuth client redirect URIs include dev and production `/api/auth/callback/google`.
- Live delivery headers and phone/desktop email-link completion remain manual QA on deployed dev and production.
