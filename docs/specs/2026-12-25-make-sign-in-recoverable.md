---
title: Make sign-in recoverable (2026-12-25 resume spec)
status: active
date: 2026-12-25
Supersedes: docs/specs/2026-12-21-make-sign-in-recoverable-review-3.md
---

# Make sign-in recoverable (2026-12-25 resume spec)

## Source

- Plan: `docs/plans/2026-12-25-make-sign-in-recoverable.md`
- Ticket: https://github.com/dierkens-dev/basement-of-stinkology/issues/300
- Baseline: main `94bc968` (includes #340 invite-only access, #314 email fixes, #307 public shell, Nuxt 4, sidebase auth 1.5, Vitest)

## Code touchpoints

- `src/utils/email-address.util.ts`: new pure `normalizeEmail` (trim + lowercase).
- `src/server/utils/existing-user.server.ts`: add case-insensitive `findUserByEmail`; update `findExistingUserForSignIn` to use it and preserve `emailVerified: true`.
- `src/utils/email.util.ts`: add `getSafeErrorLabel`, `sendSignInLink`, `sendPasswordReset`, using existing `resolveEmailOrigin`/`applyEmailOrigin`/`sendAuthEmail`.
- `src/features/auth/sign-in-link.post.schema.ts`: Zod schema for `email` + optional safe local `callbackUrl`; export types from `src/features/auth/index.ts`.
- `src/server/api/auth/sign-in-link.post.ts`: neutral 204 endpoint, existing-user lookup, Mailjet send, safe error logging.
- `src/server/api/auth/password-reset.post.ts`: neutral 204 endpoint using `sendPasswordReset` with safe logging.
- `src/server/api/auth/[...].ts`: add Google provider conditional on `BOS_GOOGLE_CLIENT_ID`/`BOS_GOOGLE_CLIENT_SECRET`; add `signIn` and `jwt` callbacks; normalize credentials/email inputs.
- `src/pages/sign-in.vue`: fetch providers client-side, add Google button and error copy, add "Email me a sign-in link", keep invite-only note/links.
- `src/pages/sign-in-with-email.vue`: request/resend form, neutral confirmation, link completion with invalid/expired/reused handling.
- `src/pages/password-reset.vue`: neutral confirmation copy.
- `src/features/forms/config/component-binds.config.ts`: vee-validate 4.15 lazy config mapping `props.errors`.
- `infrastructure/app/compute/web-cloud-run.ts`, `infrastructure/app/Pulumi.dev.yaml`, `infrastructure/app/Pulumi.production.yaml`, `README.md`: Google OAuth secrets/env.
- Tests: `test/unit/existing-user.spec.ts`, `test/unit/email.util.spec.ts`, `test/unit/auth-providers.spec.ts`, `test/unit/auth-google.spec.ts`, `test/unit/auth-endpoints.spec.ts`, `cypress/e2e/auth-recovery.cy.ts`, `cypress/e2e/public-shell.cy.ts`.

## Test cases

- `findExistingUserForSignIn`: exact case-insensitive lookup, normalized input, preserve verified state, missing user returns null with no writes.
- Auth providers: credentials and email providers normalize input, reject unknowns with no Prisma create/upsert.
- Google provider: registered only with secrets; unverified/missing email rejected; unknown email no write; existing user gets verified + missing profile fields; existing fields preserved; non-Google passes through; JWT subject set to Prisma id.
- Email helpers: sign-in link and password reset normalize recipient, rewrite action origin/path, append safe `email`/`callbackUrl`, omit unsafe callback, use loopback for localhost; `getSafeErrorLabel` only exposes code/name.
- Endpoints: sign-in-link existing sends and returns 204; unknown returns 204 with no send; send failure logs safe label and returns 204; password-reset send success/failure returns 204 with safe logging.
- Cypress: `/sign-in` Google button visibility by provider response; email-link entry; request/resend flow; generic/form/field errors; neutral reset copy; invalid/missing link params; safe/unsafe callback forwarding; existing public shell route checks.

## Verification commands

- `pnpm test` (vitest)
- `pnpm typecheck`
- `pnpm lint`
- `pnpm build`
- `pnpm exec cypress run --config baseUrl=http://localhost:<port> --spec cypress/e2e/auth-recovery.cy.ts`
- `pnpm exec cypress run --config baseUrl=http://localhost:<port> --spec cypress/e2e/public-shell.cy.ts`
- Local built-server curl checks: `/api/auth/providers` lists google; `POST /api/auth/sign-in-link` unknown 204 and invalid 400; `POST /api/auth/password-reset` unknown 204; `/users/profile/action?mode=signIn&oobCode=test` 302; `POST /api/auth/sign-up` 403.

## Rollback and stop points

- Rollback is a revert of the feature commit; no schema or data migration.
- Stop if any path creates Prisma users outside admin invite, Google accepts unverified profiles or unknown rows, links target `/__/auth/action`, providers lacks google after deploy, or logs expose action links or tokens.
- Live email delivery, Google OAuth redirect URI configuration, and phone/desktop link completion stay in deployed manual QA.
