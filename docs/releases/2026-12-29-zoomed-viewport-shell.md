---
title: Release zoomed viewport shell follow-up for ticket 349
status: draft
date: 2026-12-29
---

# Release zoomed viewport shell follow-up for ticket 349

## Change

- Ticket: [#349 Fit public brand and signed-in drawer at the 252px zoomed viewport](https://github.com/dierkens-dev/basement-of-stinkology/issues/349)
- Branch: `fix/349-zoomed-viewport-shell`
- Base: `ebd2bacd1df962289c12dba9214e01171d354964` (`main`, includes #346 dev release)
- Reviewed head: `93e8b0d2a75f6063dabb52d6df6f670f279b8e12`
- Verification head: `c159e0b3371fdb251a991d9c476847b0ba2bb628`; later docs commit `af6f1f3` records human dev manual QA approval in verification report.
- Release docs commit after review/verification adds this release plan and release challenge report before push; record full branch head after that docs commit for PR merge and cleanup. Release report written after dev readback, not pre-push.
- Release range: `origin/main..HEAD` includes only `src/components/PublicHeader.vue`, `src/layouts/default.vue`, `cypress/e2e/public-shell.cy.ts`, plus plan/spec/reports; no API, Prisma/schema/migration, infrastructure, env, secret, workflow, dependency, or flag changes.
- Contract: `docs/agents/release.md`

## Prerequisite evidence

- Plan: `docs/plans/2026-12-29-zoomed-viewport-shell.md` active, approved 2026-12-29; plan challenge round 3 pass/proceed confidence 88, missing audits 0.
- Active spec: `docs/specs/2026-12-29-zoomed-viewport-shell-review-1.md` active (supersedes original); spec challenge round 1 pass/proceed confidence 89, missing audits 0.
- Review: `docs/reports/review-change-349-zoomed-viewport-shell-round-2.report.json` pass/proceed confidence 91, four lenses clean, findings 0, missing audits 0.
- Verification: `docs/reports/verify-change-349-zoomed-viewport-shell.report.json` pass/proceed confidence 90 after human approval; automated checks pass; ticket Manual QA checklist remains unchecked and required on dev before production.
- Human dev release approval: Chris replied `approved` on 2026-12-29 to the verification overview requesting approval for release-change/dev deploy for manual QA. Approves dev deploy/manual QA only; production needs separate explicit approval after dev manual QA.
- Local checks at verification head: pnpm test 17 files/108 tests passed; typecheck/lint/build exit 0; built server port 3101 `/faq` 200; public-shell 20 pass/1 pending; install 19 pass; faq 10 pass/1 pending; home 15 admin-gated pending; 0 failing.
- Ticket #349 Manual QA checklist (3 unchecked items): public `/faq` at 252x560 full wordmark/no horizontal scroll/menu fits; signed-in drawer 252 fits/scrolls to Sign Out/close; recheck 320/360/384/390/430/1280 regression.

## Release contract alignment

- Development deploy: merge PR to `main` auto-deploys dev via `.github/workflows/main.yml` (`Test` then `Deploy Development`, Pulumi stack `dev`); dev URL https://dev.basementofstinkology.app. Production remains v1.5.24.
- Production later: after dev manual QA confirmed on #346/#349 and separate explicit approval, create/push next patch tag (for example v1.5.25) on verified main; version_tag.yml runs Migrate Production (expected no-op) + Deploy Production; then production readbacks and 24h follow-up.
- Migrations/data: no prisma/, schema, migration, seed, or data changes; production Migrate Production no-op. No temp records needed for static shell readbacks.
- Config/secrets/flags: no .github/, infrastructure/, nuxt.config.ts, package.json, pnpm-lock.yaml, env, or secret changes; no flags/canary.
- Rollout: PR Test/Preview Development, squash merge, Main Test/Deploy Development; production stays v1.5.24 until later approval/tag.
- Rollback: revert squash merge commit on main to redeploy dev; production later revert + next patch tag or route Cloud Run revision after owner confirmation. No migrations/data.
- Observability/health: PR/Main workflow conclusions; dev readbacks `/faq` 200 with public header/brand `@max-[19rem]` markers and deployed CSS asset check for drawer `@max-[17rem]`/`@container`/`max-w-full` rules, `/`/auth routes unchanged; Cloud Run dev logs errors/5xx; manual QA 252/320+ checks. Production later same + logs.
- Release notes/docs: docs/agents/release.md already has shell responsiveness bullet from #346; record readiness/approval/dev results/report links/manual QA on #349, write `docs/reports/release-change-2026-12-29-zoomed-viewport-shell.report.json`, keep production gated.

## Release actions and order

1. Preflight/docs commit: fetch main; verify worktree `.worktrees/fix-349-zoomed-viewport-shell`, branch `fix/349-zoomed-viewport-shell`, base ebd2bac, no open PR for branch, production tag not planned now. Commit release plan + release challenge report (docs only since reviewed head); record full post-docs SHA for PR merge/cleanup; ensure clean status.
2. Dev PR/deploy: push branch; create PR `--base main --head fix/349-zoomed-viewport-shell` titled `Fit zoomed viewport shell layout (#349)` with body `Refs #349` (no closing keyword); watch PR Test/Preview Development; squash merge `--match-head-commit <post-docs SHA>` deleting branch; watch Main Test/Deploy Development; record merge commit/run IDs/timestamps.
3. Dev verification/manual QA: readbacks on https://dev.basementofstinkology.app: `/faq` 200 includes public header `@container` and brand `@max-[19rem]` classes; fetch the CSS asset linked from `/faq` HTML and verify it contains the drawer `@max-[17rem]` container rule plus `max-w-full`/`w-80` drawer classes (drawer markup is signed-in only and not in public `/faq` HTML); `/`, `/privacy`, `/sign-in`, `/sign-up`, `/install` 200; 404 public shell; auth providers/action/sign-up unchanged. Check Cloud Run dev logs for errors/5xx. Capture/review 252x560 screenshots (public brand and signed-in/admin drawer) and complete ticket #349 Manual QA checklist; note #346 manual QA still pending on dev too. Do not claim manual QA passed without human confirmation.
4. Production later (separate approval): after #346/#349 manual QA confirmed on dev and explicit production approval, verify main and next tag absent, tag/push, watch Migrate/Deploy Production, readbacks/logs, start/close 24h production follow-up.
5. Tracker/cleanup/handoff: update #349 stage stage:follow-up after dev readback; record release report/actions/manual QA state/production gate; set Worktree Reviewed head full reviewed SHA and Status/Cleanup after cleanup. Run cleanup from the main checkout `/Users/chris/Code/Personal/basement-of-stinkology` using `node /Users/chris/Code/Personal/skills/dist/cli.mjs worktree --remove fix/349-zoomed-viewport-shell --merged-head <full post-docs branch SHA>`; do not use `pnpm dev worktree` (pnpm dev is `nuxt dev` with predev TMDB codegen). If the worktree is absent or cleanup succeeds, record Status `removed`, Cleanup `removed`; if an active worktree remains after failure/skip, record Status `cleanup-pending`, Cleanup `pending: <one-line evidence>` and do not roll back release. Handoff manual QA/production gate.

## Rollback and stop points

- No migrations/data/config/flags; rollback dev by reverting squash merge commit on main; production later revert + next patch tag or Cloud Run revision routing after owner confirmation.
- Stop before push/merge on dirty tree, base/reviewed head mismatch, unexpected PR/tag state, failed checks/deploy, or contract mismatch.
- Stop before production tag unless dev readback succeeds, #346/#349 manual QA confirmed on dev, and separate explicit production approval is recorded.

## Risks and stop points

- 252x560 manual QA on zoomed Android Firefox remains pending; screenshots/readbacks must be reviewed before production.
- #346 dev manual QA also still open; production release later should cover both shell changes together after QA.
- No other risks beyond standard dev deploy; existing 320px+ tests pin regressions.
