# #309 phase 1 inherited audit record (2026-12-25)

Scope: the five inherited discovery audits tracked from `docs/discoveries/2026-12-24-post-modernization-next-work.md` for #309 phase 1. No secrets, emails, tokens, or member PII are recorded here; temporary users/data were removed after checks.

## 1. Signed-in authorization and PII audit (staging/local)

Ran against the built branch server (`.output/server/index.mjs`, port 3011, `AUTH_ORIGIN=http://localhost:3011/api/auth`, `NODE_ENV=production`) with temporary Prisma users in the dev database and NextAuth session cookies; cleaned up afterward.

- Unverified viewer: `GET /api/users/me` 200; `GET /api/watch-lists/movies` 400; `GET /api/events/active` 400; `GET /api/users/[id]` 400.
- Verified editor: `GET /api/watch-lists/movies` 200 with `email` key count 0; `GET /api/users/[id]` 400; `GET /api/admin/users` 400; `PATCH /api/movie-viewings/[id]` 200 on unlocked event; real DB checks below.
- Verified admin: `GET /api/users/[id]` 200 with exactly keys `email,id,name,role`; `GET /api/admin/users` 200.
- Movie-viewing real middleware/DB checks: no-cookie PATCH 403; editor PATCH 200; locked event PATCH 403 and DELETE 403; malformed DELETE 400; unlocked DELETE 200; missing DELETE 404.
- Full Cypress suite 118/118 passed across all 14 specs (temporary Firebase/Prisma ADMIN + EDITOR cleanup); unit 53/53; typecheck/lint/build exit 0. Review round 2 test gaps closed: upload-avatar mounted transition, malformed/undefined-id no-Prisma assertions, and HomeHub error-clear assertion after layout recovery. Validation round 3 found and fixed the unverified banner/resend button overlap with the fixed navbar, and added a 1280x800 and 390x844 geometry plus non-forced click Cypress test. Built-server real unverified-account checks confirmed the banner starts at navbar bottom and normal resend click shows the success toast; verification-link refresh and recovery remain green.
- Production signed-in smoke for the new release remains a post-deploy validation step; production currently serves `v1.5.20`.

## 2. Member account and role inventory

Read-only aggregate SQL queries by role/verification/mixed-case; no member emails printed.

- Production database: total 8 users. Roles: `ADMIN` 2, `EDITOR` 5, `VIEWER` 1. Email verified: true 6, false 2. Mixed-case emails: 0. Blank/null emails: 0.
- Development database: total 17 users. Roles: `ADMIN` 2, `EDITOR` 3, `VIEWER` 12. Email verified: true 10, false 7. Mixed-case emails: 0.
- Phase 2 access-path policy (keep open sign-up, invite/request, or allowlist/approval) remains an explicit deferred human product decision from the phase 1 selection; no policy change was made.

## 3. IAM runtime role usage audit

Live policies read with read-only `gcloud`; code call sites and 7-day service-account audit logs inspected.

- Live service-account bindings on both dev and production `web-service-account-*`: service-account-level `roles/iam.serviceAccountUser` for `allUsers`; project-level `roles/cloudsql.client`, `roles/firebaseauth.admin`, `roles/iam.serviceAccountTokenCreator`, `roles/identityplatform.admin`; bucket `roles/storage.objectUser`; Cloud Run `roles/run.invoker` for `allUsers` (public app).
- Code call sites: Cloud SQL via Prisma/pg (`cloudsql.client`); Firebase Admin tenant auth (`authForTenant`, `generateEmailVerificationLink`, `generateSignInWithEmailLink`, `listUsers`, `getUserByEmail`, `deleteUser`); Cloud Storage uploads for avatar/backdrop (`storage.objectUser`). No code calls `iam.serviceAccounts.actAs`, `signBlob`, `signJwt`, `getAccessToken`, or tenant create/delete/update APIs.
- 7-day audit logs for production/dev service accounts show `cloudsql.instances.connect` and dev `identitytoolkit...AccountManagementService.GetOobCode`; no observed token-creator/actAs/tenant-management activity.
- Role permission comparison: `roles/identityplatform.admin` is a superset of `roles/firebaseauth.admin` plus tenant create/delete/get/list/IAM/update permissions, while `roles/firebaseauth.admin` adds project/client read permissions; app appears to need Firebase Auth user/OOB operations, not tenant administration or service-account impersonation.
- Audit conclusion: `roles/cloudsql.client`, Firebase Auth user/OOB permissions, and storage object writes are required; `roles/iam.serviceAccountUser` (`allUsers`), `roles/iam.serviceAccountTokenCreator`, and possibly tenant-management-only permissions are overbroad/remove candidates. Actual least-privilege mutation remains #324 with dev preview and runtime verification.

## 4. Independent Letterboxd verification

- Live fetches on 2026-12-25 via `webfetch`, `curl` (multiple browser UA/paths), `r.jina.ai`, and headless Chrome all returned HTTP 403 / Cloudflare challenge (`Just a moment...`), so live automated verification is blocked by the site.
- Wayback Machine archived snapshot `https://web.archive.org/web/2026id_/https://letterboxd.com/` returned HTTP 200 (233,177 bytes) and independently confirmed the discovery observations: title `Letterboxd • Social film discovery.`, `Track films you’ve watched.`, `Save those you want to see.`, `Tell your friends what’s good.`, `Get started — it‘s free!`, and Help/Privacy notice/Terms of use links.
- Conclusion: discovery content verified from an independent archived snapshot; live site blocks automated fetching, recorded as an external limitation, not a code issue.

## 5. Pulumi state backup and restore validation

Read-only exports and isolated restore test; no production/dev/shared state or Pulumi stack config was modified.

- `pulumi stack export` succeeded for `dev` (19 resources, version 3), `production` (19 resources, version 3), and `shared` (9 resources, version 3); backups stored only in temporary paths and checked for valid JSON, top-level keys `deployment,version`, and `deployment.secrets_providers` type `cloud` using `gcpkms://projects/basement-of-stinkology/locations/us-east5/keyRings/bos-key-ring/cryptoKeys/bos-key`.
- Restore validation in an isolated `file://` backend with fresh `PULUMI_HOME` and temporary project directories imported each backup successfully (`Import complete.`) and re-exported matching resource counts: dev 19, production 19, shared 9. Temporary restore state removed.
- Current CLI is 3.262.0; workflows remain pinned at 3.274.1 with `PULUMI_DIY_BACKEND_IGNORE_DEPRECATION_ERROR=1` and legacy `gs://bos-pulumi-state-bucket`. Actual legacy DIY to project-mode state migration/CLI upgrade was not performed against live state (would mutate state and is tracked in #334); backup and restore validation is complete.
