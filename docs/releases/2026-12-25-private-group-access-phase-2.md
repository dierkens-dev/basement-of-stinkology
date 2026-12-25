---
title: Release invite-only private-group access for ticket 340
status: draft
date: 2026-12-25
---

# Release invite-only private-group access for ticket 340

## Change

- Ticket: [#340 Decide and implement private-group access path (#309 phase 2)](https://github.com/dierkens-dev/basement-of-stinkology/issues/340)
- Branch: `feat/340-access-hardening-phase-2`
- Reviewed head: `bfc374a047592a656324e1bc6df15740b0f07daf`
- Docs/report commit after review/verification: `7c37847` plus release docs commit before push
- Release range: `origin/main..HEAD` (docs plan/spec/reports plus 19 source/test/cypress files)
- Contract: `docs/agents/release.md`

## Prerequisite evidence

- Plan: `docs/plans/2026-12-25-private-group-access-phase-2.md` active and approved 2026-12-25; plan challenge round 3 pass/proceed confidence 88.
- Spec: `docs/specs/2026-12-25-private-group-access-phase-2.md` active and approved 2026-12-25; spec challenge round 3 pass/proceed confidence 87.
- Review: `docs/reports/review-change-340-private-group-access-phase-2-round-1.report.json` pass/proceed confidence 88, five lenses, seven low advisories, no block/escalate.
- Verification: `docs/reports/verify-change-340-private-group-access-phase-2.report.json` pass/proceed confidence 92; manual QA confirmed by Chris on 2026-12-25.
- Local checks: `pnpm test` 65/65, `pnpm typecheck` exit 0, `pnpm lint` exit 0, `pnpm build` exit 0, targeted public-shell 18/18 (1 pre-existing pending), full Cypress 120/120, built-server route/API checks, dev temp-account invite/denial/pending-delete/verify flows with cleanup zero.
- Pre-release production checks: case-sensitive parity audit 8 Prisma vs 7 Firebase, 7 exact matches, 0 missing in Prisma, 0 case mismatches, 1 Prisma-only; production `GET /users/profile/action?mode=signIn&oobCode=test` returns 302 to `/sign-in-with-email?mode=signIn&oobCode=test`.
- Current production version: `v1.5.21`; next version tag: `v1.5.22`.

## Release contract alignment

- Development deploy: merge PR to `main` auto-deploys dev through `.github/workflows/main.yml` (`Test` then Deploy Development with Pulumi stack `dev`); URL `https://dev.basementofstinkology.app`.
- Production deploy: push annotated tag `v1.5.22` on the verified `main` release commit; `.github/workflows/version_tag.yml` runs Migrate Production (`pnpm prisma migrate deploy` via Cloud SQL proxy against `basement-of-stinkology:us-central1:bos-postgres-instance-a04d6d6`) then Deploy Production (Pulumi stack `production`); URL `https://basementofstinkology.app`.
- Migrations/data: no `prisma/` changes; schema and migrations unchanged; production migrate job is a no-op. Temporary smoke records are limited to approved dev/production checks and removed with zero readback.
- Config/secrets/permissions/flags: no `.github/`, `infrastructure/`, `nuxt.config.ts`, `package.json`, `pnpm-lock.yaml`, env, or secret changes; no feature flags or canary; existing `AUTH_ORIGIN`, Mailjet, Firebase, Cloud SQL, and storage config reused.
- Rollout: normal full Pulumi deploy to dev on merge; after dev checks pass, annotated tag `v1.5.22` deploys production. No feature flag disable path; rollback is revert.
- Rollback: dev reverts the squash merge commit on `main` and lets Main redeploy dev. Production reverts the release commit on `main` and pushes the next patch tag, or routes Cloud Run traffic to the previous production revision after owner confirmation. No migrations or data changes, so rollback loses no data.
- Observability/health: GitHub Actions Main and Version Tag job conclusions; public readbacks on dev and production (`/` 200 with working Sign in link, `/sign-in` 200, `/sign-up` 200, `/api/auth/providers` 200 with credentials+email, `/users/profile/action?mode=signIn&oobCode=test` 302 to `/sign-in-with-email`, `POST /api/auth/sign-up` 403); signed-in member reaches the home hub; Cloud Run dev/production logs for errors; temporary signed-in smoke checks for invited/existing/uninvited/pending-delete flows with cleanup zero. No in-repo dashboards or alerts.
- Release notes/docs: record readiness, approval, release results, and follow-up checklist on #340; write `docs/reports/release-change-2026-12-25-private-group-access-phase-2.report.json`; update #309 with phase 2 link/results without closing #309 before its own 24h window. No release-notes file required by contract.

## Release actions and order

1. Preflight and docs commit:
   - `git fetch origin --prune`; verify `origin/main`, current branch, and no open PR for branch.
   - Confirm `v1.5.22` absent locally and remotely: `git ls-remote --tags origin refs/tags/v1.5.22`.
   - Commit release plan, readiness challenge report, and release report placeholder/docs needed before push; confirm reviewed head matches `bfc374a047592a656324e1bc6df15740b0f07daf` and tree clean.
2. Development PR and deploy:
   - `git push -u origin feat/340-access-hardening-phase-2`
   - `gh pr create --base main --head feat/340-access-hardening-phase-2 --title "Implement invite-only private-group access (#340)" --body "<summary with Refs #340, no closing keyword>"`
   - Watch PR `Test` and `Preview Development` checks success.
   - `gh pr merge <pr> --squash --delete-branch --match-head-commit <branch-head-sha>` (no force/admin bypass).
   - Watch `.github/workflows/main.yml` `Test` and `Deploy Development` success; record merge commit and workflow run.
3. Development verification:
   - Environment preflight (read-only, no secrets printed): confirm local env/DB points at the dev tenant `development-41vl2` and dev database (not production); confirm Firebase Admin tenant matches dev; stop before any temp writes if either mismatches.
   - Public readbacks: `https://dev.basementofstinkology.app/` 200 with a working Sign in link that navigates to `/sign-in`; `/sign-in` 200 with invite-only note and no Sign Up link; `/sign-up` 200 Invite Only card with Sign In link; `/api/auth/providers` 200 with credentials+email; `/users/profile/action?mode=signIn&oobCode=test` 302 `/sign-in-with-email`; `POST /api/auth/sign-up` 403; existing signed-in member reaches the home hub.
   - Temp dev accounts via production-safe script/worker using verified dev config secrets and Firebase tenant, wrapped in `try/finally` or shell `trap` cleanup with zero-readback assertion and stop on preflight mismatch: create temp Firebase-only uninvited user (no Prisma row) -> credentials and email-link attempts rejected with generic error and no Prisma row; create temp verified ADMIN in Firebase + Prisma -> credentials sign-in succeeds and reaches home hub; admin invite endpoint creates temp Prisma invite row with normalized email/role; generated/real action link path `/users/profile/action` completes invited sign-in with role preserved; delete pending invite with no Firebase account succeeds; existing unverified verification link updates emailVerified. Delete all temp Prisma rows/Firebase users in cleanup and assert zero remaining; abort/stop if cleanup cannot reach zero.
   - Check Cloud Run dev logs for app errors during verification.
   - If dev checks fail: stop, do not tag production, write failed release report and escalate/rollback per contract.
4. Production release (only after dev verification passes):
   - Environment preflight (read-only, no secrets printed): confirm production config secrets/database and Firebase Admin tenant `production-i8tyq` match production (not dev); confirm production DB accessible read-only; stop if any mismatch.
   - Verify `origin/main` equals dev release commit; confirm `v1.5.22` still absent; create annotated tag `v1.5.22 <main-sha> -m "v1.5.22"`; verify `git rev-list -n 1 v1.5.22` equals main SHA; `git push origin v1.5.22`.
   - Watch `.github/workflows/version_tag.yml` `Migrate Production` (expected no-op) and `Deploy Production` success; record run ID and completion timestamp (start 24h follow-up window).
5. Production verification:
   - Public readbacks: `/` 200 with working Sign in link to `/sign-in`; `/sign-in` 200 with invite-only note/no Sign Up; `/sign-up` 200 Invite Only; `/api/auth/providers` 200 credentials+email; `/users/profile/action?mode=signIn&oobCode=test` 302 `/sign-in-with-email`; `POST /api/auth/sign-up` 403; existing signed-in member reaches the home hub.
   - Temporary production-only account smoke wrapped in `try/finally` or shell `trap` cleanup with zero-readback assertion and stop on preflight mismatch: create a temp verified ADMIN in production Firebase tenant + Prisma row, sign in and confirm home hub; create temp Firebase-only uninvited user -> credentials and email-link attempts denied without Prisma row; admin invite endpoint creates temp invite row with normalized email/role and action link completes invited sign-in preserving role; delete pending invite with no Firebase account succeeds; remove all temp production Prisma rows/Firebase users in cleanup and assert zero remaining. Stop and escalate if production preflight or cleanup shows mismatch.
   - Check production Cloud Run logs for errors and record public/signed-in smoke status.
6. Tracker, worktree cleanup, and follow-up:
   - Update #340 stage to `stage:follow-up`; record release report link, release record, and 24h follow-up checklist; link results back to #309 while keeping #309's own follow-up window status accurate.
   - Schedule 24h production follow-up reminder before the window closes (at deploy completion +23h, with the +24h due timestamp recorded); follow-up checks: production public/signed-in smoke, uninvited/sign-up denial, invite flow, Cloud Run logs/error signals; close #340 only after follow-up passes or risk accepted.
   - When recording release on the ticket Worktree section, set `Reviewed head` to full `bfc374a047592a656324e1bc6df15740b0f07daf` and update `Updated`.
   - After release completes and readback succeeds, run worktree cleanup from the main checkout. The merged-head argument is the full 40-character post-docs branch HEAD SHA, not `bfc374a`, the short `7c37847`, or the main squash merge SHA; capture it in preflight after the docs commit with `BRANCH_HEAD=$(git -C /Users/chris/.local/share/opencode/worktree/5180d9/340-access-hardening-phase-2 rev-parse HEAD)` and record that full SHA in the release report. Attempt `node /Users/chris/Code/Personal/skills/dist/cli.mjs worktree --remove feat/340-access-hardening-phase-2 --merged-head "$BRANCH_HEAD"` (or the repo-local equivalent if available).
   - On cleanup success: set ticket Worktree `Status: removed`, `Cleanup: removed`, fresh `Updated`, and record the cleanup result in release-report evidence.
   - On cleanup failure or skip with active record: set ticket Worktree `Status: cleanup-pending`, `Cleanup: pending: <one-line command/failure evidence>`, fresh `Updated`, and record the failure in release-report evidence; do not roll back the release. Manual `git worktree remove` is only a fallback with owner awareness followed by the same ticket record and release-report evidence updates, and must never touch unrelated untracked files.

## Rollback and stop points

- No migrations, schema, env, secret, flag, or infrastructure changes in the release range.
- Stop before merge if preflight finds unexpected main/PR/tag state, failing checks, dirty tree, or mismatch with reviewed head.
- Stop before production tag if dev deploy or dev verification fails, if any temp cleanup leaves data, or if production checks show missing/case-mismatched parity accounts.
- Rollback dev by reverting the squash merge commit on `main`; rollback production by reverting and pushing next patch tag or routing Cloud Run traffic after owner confirmation. Do not force push, bypass branch protection, or retry failures blindly.
