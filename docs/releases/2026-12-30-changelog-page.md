---
title: Release changelog page for v1.5.26
status: draft
date: 2026-12-30
---

# Release changelog page for v1.5.26

## Change

- PR #352: Add public release notes page (`/changelog`), merged to `main` at `0dc1b53fc97e6a996c9e8b29424ed4058932c34e`; includes #351 `266e06d5d693c1939754d2fbfc7918c967f3ad68` (CHANGELOG, GitHub Release publishing, release contract update).
- Base production: `v1.5.25` at `2560b2eb2dbeaabbffab09849ef0271708f23e36`.
- Release range: `2560b2eb2dbeaabbffab09849ef0271708f23e36..<post-docs commit>`; source changes include `CHANGELOG.md`, `docs/agents/release.md`, `.github/workflows/version_tag.yml`, `src/components/PublicFooter.vue`, `src/layouts/default.vue`, `src/pages/changelog.vue`, `src/pages/faq.vue`, `src/raw.d.ts`, `src/utils/changelog.util.ts`, Cypress/unit tests, and docs. No API, Prisma/schema/migration, infrastructure, env, secret, dependency, or flag changes.
- This release PR commit adds the `## v1.5.26 - 2026-12-30` changelog entry, makes `cypress/e2e/changelog.cy.ts` forward-compatible with future entries (at least known versions, newest-first order, v1.5.26 content), and adds this release plan/readiness check before tagging.
- Contract: `docs/agents/release.md`

## Prerequisite evidence

- PR #352: Test pass 34s, Preview Development pass 54s; Main run `52856528443` success: Test 22:50:49Z-22:51:31Z, Deploy Development 22:51:35Z-22:57:34Z.
- PR #351 (CHANGELOG + workflow + contract): Test pass 43s, Preview Development pass 1m21s; Main run `52677100236` success: Test completed 2026-12-30T04:13:31Z, Deploy Development completed 2026-12-30T04:17:33Z. GitHub Releases backfilled for `v1.5.22` through `v1.5.25`; `v1.5.25` was marked Latest.
- Local checks on PR #352 worktree before merge: `pnpm test` 18 files/116 tests passed; `pnpm typecheck`, `pnpm lint`, `pnpm build` passed; built-server Cypress changelog 3 passing, public-shell 20 passing/1 pending, faq 10 passing/1 pending, install 19 passing; 1280/375/252 screenshots checked with no horizontal scroll.
- Dev verification on https://dev.basementofstinkology.app after Deploy Development: `/changelog`, `/faq`, `/privacy` 200; `/changelog` contains Release Notes, v1.5.22 through v1.5.25, public footer/shell and no API/auth markers; footer links on `/privacy` and FAQ link on `/faq`; Cypress `changelog.cy.ts` against dev 3 passing.
- Release PR test update: `changelog.cy.ts` now expects at least v1.5.22 through v1.5.26, enforces newest-first version order, and checks v1.5.26 content so future changelog entries do not require exact-count edits. Local built-server Cypress changelog 3 passing and dev rerun after Main deploy required before tag.
- Changelog gate: `CHANGELOG.md` includes user-facing `## v1.5.26 - 2026-12-30` section newest-first. First live run of `Publish Release Notes` will create the GitHub Release from it after `Deploy Production`.
- Human approval: Chris replied `Ship it!` on 2026-12-30 after the dev URL and summary were shared; production release of `/changelog` as `v1.5.26` is authorized. No GitHub issue ticket exists for this change; release record/report stays in `docs/releases` and `docs/reports`.

## Release contract alignment

- Production deploy: annotated tag `v1.5.26` on verified post-docs `main` triggers `.github/workflows/version_tag.yml`: Migrate Production (`pnpm prisma migrate deploy`, expected no-op), Deploy Production (Pulumi stack production), Publish Release Notes (creates GitHub Release `v1.5.26` from `CHANGELOG.md` via `GITHUB_TOKEN` with `contents: write`). Production URL `https://basementofstinkology.app`.
- Migrations/data: no `prisma/`, schema, migration, seed, or data changes; Migrate Production is a no-op. No temp records needed.
- Config/secrets/flags: no infrastructure, env, secret, dependency, or flag changes; workflow change from #351 is already on main and only adds release publishing.
- Rollout: tag/push on verified main; production traffic moves to new revision on successful deploy; dev already runs same code.
- Rollback: revert release commits on main and push next patch tag (for example `v1.5.27`) or route Cloud Run production traffic to previous revision after owner confirmation. No migrations/data.
- Observability/health: Version Tag workflow job conclusions; production readbacks for `/changelog` (title, entries including v1.5.26, footer/FAQ links, no API/auth markers), `/faq`, `/privacy`, `/`, `/sign-in`, exact `/api/auth/providers`, action 302, sign-up 403; confirm public header brand fits at 320 and 360px, signed-in home hub loads, signed-in navbar works at 1024 and 1280px, signed-in drawer reaches Sign Out at 360x640, FAQ links appear from public and signed-in shells, and changelog links appear in both footers; run `changelog.cy.ts` against production (expect 3 passing); GitHub Release `v1.5.26` exists with changelog body; Cloud Run production ERROR/5xx logs since deploy; 24h follow-up.
- Release notes/docs: write `docs/reports/release-change-2026-12-30-changelog-page.report.json` in main docs/reports; schedule 24h follow-up reminder (+23h); no ticket closure.

## Release actions and order

1. Preflight: verify origin/main `0dc1b53`, tag `v1.5.26` absent, `v1.5.25` present, no open PR, release plan/readiness pass.
2. Release PR: commit `CHANGELOG.md`, `cypress/e2e/changelog.cy.ts`, release plan, challenge report; run local built-server Cypress changelog against the 5-entry tree; push branch; open PR; wait Test + Preview Development; squash merge with match-head-commit; watch Main Test + Deploy Development; rerun changelog Cypress against dev (expect 3 passing with v1.5.26 entry).
3. Production tag/deploy: verify merged main and tag absent; create annotated tag `v1.5.26`; push; watch Version Tag: Migrate Production, Deploy Production, Publish Release Notes. Stop on any failure.
4. Production readbacks: curl `/changelog`, `/faq`, `/privacy`, `/`, `/sign-in`, exact `/api/auth/providers`, action 302, sign-up 403; confirm public header brand fits at 320/360px; confirm signed-in home hub, desktop navbar at 1024/1280, drawer reaching Sign Out at 360x640, FAQ links from public and signed-in shells, and changelog links in public/signed-in footers; confirm GitHub Release `v1.5.26`; run `changelog.cy.ts` against production (expect 3 passing); check Cloud Run service revision/traffic and production logs from deploy start for ERROR/5xx.
5. Report/follow-up/cleanup: write release report in main docs/reports, schedule follow-up reminder at +23h from Deploy Production completion, remove worktree/branch.

## Rollback and stop points

- No migrations/data/config/flags; rollback production by reverting commits on main and tagging next patch or routing Cloud Run production revision after owner confirmation.
- Stop before tag on main/tag mismatch, existing `v1.5.26`, unexpected diff, open blocking production workflow, or failed checks/deploy.
- Stop after tag on migration/deploy/release-notes failure or failed readbacks/logs; human decision for retry/rollback.
