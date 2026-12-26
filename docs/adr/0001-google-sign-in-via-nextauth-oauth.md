# 0001 Google sign-in via NextAuth OAuth

Status: accepted
Date: 2026-12-21

## Context

The app uses NextAuth with custom credentials providers backed by Firebase Auth for email/password and email-link sign-in. Production Firebase config has the email provider enabled and no Google provider. Friends reported sign-in friction, and a Google sign-in option was selected for ticket #300.

Two implementation shapes were considered:

- Add a NextAuth Google OAuth provider and map the verified Google email to the existing Prisma user.
- Enable Google in Firebase Auth, sign in with the Firebase client popup or redirect, exchange the Firebase ID token through a custom NextAuth credentials provider, and handle Firebase's account-exists collision with password accounts.

## Decision

Use NextAuth's Google OAuth provider. On successful Google sign-in, match the verified Google email to an existing Prisma account and start the normal NextAuth session. Unknown emails do not create accounts. Existing email/password and email-link sign-in stay on Firebase Auth.

The human confirmed this approach in grilling round 1 on 2026-12-21.

## Consequences

- Google sign-in needs a Google OAuth web client and `BOS_GOOGLE_CLIENT_ID` plus `BOS_GOOGLE_CLIENT_SECRET` in Pulumi for dev and production and in the Cloud Run service env.
- No Firebase Google provider is required, and password accounts do not hit Firebase's `account-exists-with-different-credential` collision on Google sign-in.
- NextAuth session callbacks must map OAuth users to the Prisma user id so existing role and session logic keeps working.
- Google sign-in and email/password remain separate identity paths for the same Prisma user; account linking settings live in the NextAuth callbacks rather than Firebase account linking.
- Reversing this later means changing the Google provider wiring and possibly adding Firebase account linking for existing password users.
