---
title: Release responsive shell navigation and public header for ticket 346
status: draft
date: 2026-12-29
---

# Release responsive shell navigation and public header for ticket 346

## Change

- Ticket: [#346 Fix responsive app shell navigation and public header](https://github.com/dierkens-dev/basement-of-stinkology/issues/346)
- Branch: `fix/346-responsive-shell-nav-header`
- Base: `a870c27e747b74dffc899f950bf18863e3e526c8` (`main`, production `v1.5.24`)
- Reviewed head: `de32c44b4ca31339a63dea2526943db30c68fdc0` (review-change round 3 reviewed head)
- Verification head: `21e894f843b276cecb3b2cc55a59ca18f0078924`; subsequent docs commit `fa09d5e` records the human dev manual QA approval in the verification report.
- Release docs commit after review/verification adds this release plan and the release challenge report before push; record full branch head after that docs commit for PR merge and cleanup. The release report is written after the dev deploy readback and is not part of the pre-push docs commit.
- Release range: `origin/main..HEAD` includes the four implementation/docs files (`src/layouts/default.vue`, `src/components/PublicHeader.vue`, `cypress/e2e/public-shell.cy.ts`, `docs/agents/release.md`) plus audit, plan, specs, and process reports; no server, API, Prisma schema/migration, infrastructure, env, secret, dependency, or flag changes.
- Contract: `docs/agents/release.md`

## Prerequisite evidence

- Plan: `docs/plans/2026-12-29-responsive-shell-navigation.md` active and approved 2026-12-29; plan challenge round 3 pass/proceed confidence 90, missing required audits 0.
- Active spec: `docs/specs/2026-12-29-responsive-shell-navigation-review-2.md` active (supersedes review-1 and original); spec challenge round 2 pass/proceed confidence 91, missing audits 0.
- Review: `docs/reports/review-change-346-responsive-shell-navigation-round-3.report.json` pass/proceed confidence 91, four lenses clean, findings 0, missing audits 0.
- Verification: `docs/reports/verify-change-346-responsive-shell-navigation.report.json` pass/proceed confidence 90 after human decision resolving dev manual QA escalation; automated checks all pass, ticket Manual QA checklist remains unchecked and must be completed on dev before production approval.
- Human approval for staged dev release and manual QA: Chris replied `let's release to dev and manual qa then!` on 2026-12-29 to the verification overview asking to proceed to release-change and deploy dev for manual QA. This approves dev deploy and manual QA only; production tag and deploy require separate explicit approval after dev manual QA is confirmed.
- Local checks at verification head: `pnpm test` 17 files/108 tests passed; `pnpm typecheck`, `pnpm lint`, `pnpm build` exit 0; built server on port 3101 `/privacy` returned 200.
- Automated browser checks at verification head: `public-shell.cy.ts` 20 passing + 1 pending token-gated; `install.cy.ts` 19 passing; `faq.cy.ts` 10 passing + 1 pending; `home.cy.ts` 15 pending admin-credential-gated; 0 failing. New shell tests cover public brand fit across six routes at 320/360/375 and full brand at 420/640/1280, signed-in drawer/desktop breakpoint at 1024/1100/1200/1279/1280 with content offset and brand/admin action visibility, and drawer transition/scroll/Sign Out bounds at 320x568/360x640/375x667/375x812.
- Ticket #346 Manual QA checklist: five unchecked concrete items required on dev before production; no manual QA is claimed passed.

## Release contract alignment

- Development deploy: merge PR to `main` auto-deploys dev through `.github/workflows/main.yml` (`Test` then `Deploy Development` with Pulumi stack `dev`); dev URL `https://dev.basementofstinkology.app`. Production is not deployed in this release step.
- Production deploy later: after dev manual QA is completed and confirmed on #346 and separate explicit production approval is given, create and push an annotated patch tag (for example `v1.5.25`) on verified `main`; `.github/workflows/version_tag.yml` runs `Migrate Production` (`pnpm prisma migrate deploy`, expected no-op) then `Deploy Production` (Pulumi stack `production`); production URL `https://basementofstinkology.app`.
- Migrations/data: no `prisma/`, schema, migration, seed, or data changes; Migrate Production is a no-op. No temp records are required for static shell readbacks; any future temp smoke must use approved cleanup with zero readback.
- Config/secrets/permissions/flags: no `.github/`, `infrastructure/`, `nuxt.config.ts`, `package.json`, `pnpm-lock.yaml`, env, or secret changes; no feature flags or canary. Existing `AUTH_ORIGIN`, Firebase, Mailjet, Cloud SQL, and storage config is reused.
- Rollout: normal PR validation (`Test`, `Preview Development`) then squash merge to `main` and Main workflow deploy to dev. Production remains on `v1.5.24` until later explicit approval and production tag. No feature flag disable path exists; rollback is revert.
- Rollback: dev rollback reverts the squash merge commit on `main` and lets Main redeploy dev, matching `docs/agents/release.md:14`. Production rollback later reverts the release commit on `main` and pushes the next patch tag or routes Cloud Run production traffic to the previous revision after owner confirmation. No migrations or data changes, so rollback loses no data.
- Observability/health: GitHub Actions PR `Test`/`Preview Development` and Main `Test`/`Deploy Development` conclusions; dev readbacks for `/`, `/faq`, `/privacy`, `/sign-in`, `/sign-up`, `/install`, `/missing-public-shell-test`, `/api/auth/providers`, action route, and sign-up POST; dev HTML markers for container query and responsive shell classes; Cloud Run dev logs for errors/5xx and leaked tokens/links; ticket manual QA shell width/drawer/admin-action checks. Production later reads back the same surfaces and Cloud Run production logs; no in-repo dashboards or alerts.
- Release notes/docs: no separate release-notes file required by contract; `docs/agents/release.md` already has the shell responsiveness post-release check bullet; record readiness/approval/dev release results/report links and manual QA status on #346, write `docs/reports/release-change-2026-12-29-responsive-shell-navigation.report.json`, and keep production tag/follow-up gated on explicit production approval and manual QA confirmation.

## Release actions and order

1. Preflight and docs commit:
   - Fetch `https://github.com/dierkens-dev/basement-of-stinkology.git` main, verify current checkout is `.worktrees/fix-346-responsive-shell-nav-header` on branch `fix/346-responsive-shell-nav-header`, base `a870c27`, no unexpected open PR for branch, and no production tag action planned now.
   - Commit release plan and release challenge report as docs commit; confirm code diff from reviewed head is docs-only; record full post-docs branch SHA for PR merge and cleanup. Do not include the release report in this commit; write it after the dev readback.
   - Validate `git status` is clean before push; confirm `docs/agents/release.md` matches actual workflow file names.
2. Development PR and deploy:
   - Push `fix/346-responsive-shell-nav-header` to `https://github.com/dierkens-dev/basement-of-stinkology.git`.
   - Create PR `--base main --head fix/346-responsive-shell-nav-header` titled `Fix responsive app shell navigation and public header (#346)`, body using `Refs #346` with no closing keyword.
   - Watch PR checks `Test` and `Preview Development`; stop on failure.
   - Squash merge PR with `--match-head-commit <post-docs-branch-head-sha>` and delete branch; do not force or admin bypass.
   - Watch Main workflow `Test` and `Deploy Development`; record merge commit, workflow run ID, and completion timestamps.
3. Development verification and manual QA:
   - Public readbacks on `https://dev.basementofstinkology.app`: `/`, `/faq`, `/privacy`, `/sign-in`, `/sign-up`, `/install` return 200; `/missing-public-shell-test` returns 404 public shell; `/privacy` HTML includes `@container` header and compact/full brand class markers; `/api/auth/providers` still lists credentials/email/google; `/users/profile/action?mode=signIn&oobCode=test` returns 302 to `/sign-in-with-email`; `POST /api/auth/sign-up` returns 403.
   - Check Cloud Run dev logs for errors/5xx and leaked action links/tokens.
   - After dev deploy succeeds, complete ticket #346 Manual QA checklist on desktop/mobile and scrollbar-visible browser at listed widths (public brand compact/full and no horizontal scroll; signed-in breakpoint 1024/1100/1200/1279/1280 with no covered content; drawer on-screen/scroll/Sign Out and admin Refresh Movie Json visible/wired to the existing action at 1024/1279, clicking only if dev sync is confirmed safe because it runs `GET /api/admin/sync/sync`; regressions; dev confirmation). Record observed results or pending status; do not claim manual QA passed without human confirmation.
   - If dev readback or manual QA fails: stop, do not create a production tag, record failure/report, and route fix-forward or rollback per contract.
4. Production release later (requires separate explicit approval; not part of this dev release action):
   - Verify dev manual QA is confirmed on #346 and explicit production approval is present; confirm `origin/main` equals dev release commit and the next production tag is absent.
   - Create annotated next patch tag on verified main SHA, verify peeled commit equals main, push tag; watch Version Tag `Migrate Production` (expected no-op) and `Deploy Production`; record run ID, completion timestamp, production readbacks, logs clean, and schedule 24h production follow-up window before closing.
5. Tracker, worktree cleanup, and handoff:
   - Update #346 stage to `stage:follow-up` only after the deployed dev release readback succeeds; record release report link, release actions, dev manual QA checklist state, and production gate. Keep production release pending separate approval.
   - Set ticket Worktree `Reviewed head` to the full reviewed SHA, `Status`/`Cleanup` based on cleanup result, and fresh `Updated` timestamp.
   - After dev release readback succeeds, check `git worktree list` and whether `.worktrees/fix-346-responsive-shell-nav-header` exists. If absent (for example removed by branch deletion), record `Status: removed`, `Cleanup: removed` with that evidence. Otherwise attempt cleanup from the main checkout using the repo skills CLI (`node /Users/chris/Code/Personal/skills/dist/cli.mjs worktree --remove fix/346-responsive-shell-nav-header --merged-head <full-post-docs-branch-head-sha>`); on success or if path is gone, record `Status: removed`, `Cleanup: removed`; only if an active worktree remains after failure or skip, record `Status: cleanup-pending`, `Cleanup: pending: <one-line evidence>` in ticket and release report, and do not roll back the release.
   - Hand off to `production-follow-up` only after production deploy; for this dev release hand off manual QA/production gate with release report and follow-up plan.

## Rollback and stop points

- No migrations, schema, seed, data, env, secret, config, dependency, or flag changes exist in this release range; production Migrate Production later is a no-op.
- Stop before push/merge on dirty tree, base/reviewed head mismatch, unexpected PR/tag state, failed PR checks or Main deploy, or release contract/workflow contradiction.
- Stop before production tag unless dev deploy readback succeeds, ticket #346 Manual QA checklist is confirmed on dev, and separate explicit production approval is recorded.
- Roll back dev by reverting the squash merge commit on `main` (redeploys dev); roll back production later by reverting on `main` and pushing the next patch tag or routing Cloud Run traffic to previous revision after owner confirmation. Never force push or bypass protections.
- Production follows the 24-hour post-deploy window in `docs/agents/release.md:22`; no production action occurs in this dev release.
