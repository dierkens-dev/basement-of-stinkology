---
title: Release home screen install for ticket 301
status: draft
date: 2026-12-21
---

# Release home screen install for ticket 301

## Change

- Ticket: [#301 Make the app installable and findable from the home screen](https://github.com/dierkens-dev/basement-of-stinkology/issues/301)
- Branch: `feat/301-home-screen-install`
- Verified commit: `d7f991a9b826d88a84a2c17dd82674a065afbdc4`
- Plan: `docs/plans/2026-12-21-home-screen-install.md` (active)
- Spec: `docs/specs/2026-12-21-home-screen-install-review-2.md` (active; supersedes earlier specs)
- Review: `docs/reports/review-change-301-home-screen-install-round-3.report.json` (all lenses no findings; blocked only on missing audits, then human accepted Android/desktop manual QA risk)
- Validation: `docs/reports/verify-change-301-home-screen-install.report.json` (pass)
- Contract: `docs/agents/release.md`

## Release contract alignment

- Development deploy: push to `main` runs `.github/workflows/main.yml`, Pulumi stack `dev`, Cloud Run service `bos-web-service`, URL `https://dev.basementofstinkology.app` (inferred in contract; verify after deploy).
- Production deploy: push tag `v[12].[0-9]+.[0-9]+` runs `.github/workflows/version_tag.yml`: migrates production with `pnpm prisma migrate deploy`, then Pulumi stack `production`, URL `https://basementofstinkology.app`.
- Migrations: no schema, Prisma, or data changes in the diff. Production migrate job runs with no pending migrations expected; rollback loses no data.
- Config/secrets/feature flags: no new env vars, secrets, permissions, or feature flags. Manifest, icons, `app.head`, `/install`, layout/sign-in links are static/client changes.
- Observability and success signals: GitHub Actions workflow run conclusions; unauthenticated and authenticated app responses; production and dev `curl -sSI` status/content-type checks on manifest and icons; `/install` 200; installed app launch and sign-in already verified on iPhone with tunneled build. No dashboards or alerts exist in repo; Cloud Run logs are in GCP.
- Release notes/docs: ticket comment records release commit, tag, URLs, checks, and accepted risk. `GLOSSARY.md` and plan/spec are committed on branch.

## Pre-release integration note

`origin/main` advanced to `ad45026` (Umami `data-errors` and `data-performance` attrs in `nuxt.config.ts` `app.head.script`) while this branch was in review. `git merge-tree --write-tree origin/main HEAD` exits 0, so the merge is clean with no manual conflict resolution. Merge `origin/main` into the branch before pushing so checks run on a tree containing both the install head metadata and the Umami script attrs. Rerun `pnpm build`, `pnpm exec cypress run --spec cypress/e2e/install.cy.ts`, and built-server head checks (including `data-errors` and `data-performance`) on the merged head and record the merged commit and evidence on #301. If merge introduces any behavior change beyond preserving both changes, stop.

## Release actions and order

All commands from the repo root with `gh` authenticated unless noted.

1. Merge `origin/main` cleanly into the branch, rerun checks, and push:
   `git fetch origin main`
   `git merge --no-edit origin/main`
   `pnpm build`
   `pnpm exec cypress run --spec cypress/e2e/install.cy.ts`
   `git push -u origin feat/301-home-screen-install`
   Expected: merge succeeds with no conflicts; build exit 0; Cypress 19/19 passing; `nuxt.config.ts` keeps install `link`/`meta` entries and Umami script attrs `data-errors`, `data-performance`, `data-website-id`, `data-domains`, `data-exclude-search`. Record merged commit SHA on #301.
2. Open a PR referencing #301 without a closing keyword:
   `gh pr create --base main --head feat/301-home-screen-install --title "feat: make app installable from home screen" --body "Refs #301\n\nInstallable manifest/icons, public /install guidance, installed-mode hiding, and Chromium install prompt."`
3. Merge the PR to `main` after checks pass:
   `gh pr merge --squash --delete-branch --match-head-commit <merged-head-sha>`
   This triggers `.github/workflows/main.yml` and deploys dev.
4. Watch dev deploy workflow to success:
   `gh run list --workflow main.yml --branch main --limit 1 --json databaseId,conclusion,headSha,url`
   `gh run watch <run-id> --exit-status`
5. Verify dev:
   `curl -sSI https://dev.basementofstinkology.app/manifest.webmanifest`
   `curl -sSI https://dev.basementofstinkology.app/apple-touch-icon.png`
   `curl -sSI https://dev.basementofstinkology.app/icons/icon-192.png`
   `curl -sSI https://dev.basementofstinkology.app/icons/icon-512.png`
   `curl -sSI https://dev.basementofstinkology.app/icons/icon-512-maskable.png`
   `curl -sSI https://dev.basementofstinkology.app/install`
   `curl -sSI https://dev.basementofstinkology.app/`
   `curl -sS -w '\nHTTP %{http_code} %{content_type}\n' https://dev.basementofstinkology.app/api/auth/providers`
   Expected: manifest/icons/install 200; manifest content-type `application/manifest+json`; icons `image/png`; `/install` HTML no redirect; `/` redirects to sign-in; `/api/auth/providers` returns HTTP 200 `application/json` body containing provider ids `credentials` and `email`.
6. Tag production from the merged `origin/main` commit and push tag:
   `git fetch origin main`
   `git tag -a v1.5.10 origin/main -m "v1.5.10"`
   `git push origin v1.5.10`
   This triggers `.github/workflows/version_tag.yml`: production migrate then deploy.
7. Watch production workflow to success:
   `gh run list --workflow version_tag.yml --limit 1 --json databaseId,conclusion,headSha,url`
   `gh run watch <run-id> --exit-status`
8. Verify production:
   `curl -sSI https://basementofstinkology.app/manifest.webmanifest`
   `curl -sSI https://basementofstinkology.app/apple-touch-icon.png`
   `curl -sSI https://basementofstinkology.app/icons/icon-192.png`
   `curl -sSI https://basementofstinkology.app/icons/icon-512.png`
   `curl -sSI https://basementofstinkology.app/icons/icon-512-maskable.png`
   `curl -sSI https://basementofstinkology.app/install`
   `curl -sSI https://basementofstinkology.app/`
   `curl -sS -w '\nHTTP %{http_code} %{content_type}\n' https://basementofstinkology.app/api/auth/providers`
   `curl -s https://basementofstinkology.app/sign-in | grep -E 'manifest.webmanifest|apple-touch-icon.png|theme-color|apple-mobile-web-app-title|analytics.dierkens.dev|data-errors|data-performance'`
   Expected: manifest/icons 200 with `application/manifest+json` and `image/png`, `/install` 200, `/` redirects to sign-in, `/api/auth/providers` returns HTTP 200 `application/json` body containing provider ids `credentials` and `email`, sign-in 200, head tags present including `data-errors="true"` and `data-performance="true"` on the Umami script.
9. Review Cloud Run logs for `bos-web-service` in the production and dev stacks in GCP for new errors during the follow-up check; record results on #301.

## Rollback

- Before production: revert the merge commit on `main` (new PR or `git revert`) to auto-deploy dev back; no data change.
- After production: revert the release commit on `main` and push a new patch tag `v1.5.11` to deploy the reverted production stack; alternatively route traffic to the previous Cloud Run revision after owner confirmation. No database migrations, so no data loss.

## Follow-up

- Window: 24 hours after production deploy, check immediately and again before close.
- Post-release ticket #301 updates: record dev URL, production tag v1.5.10, workflow runs, status/content-type results, and any anomalies. Close ticket only through `production-follow-up`.
- Success signals: manifest/icons/install return 200 with expected types; sign-in page renders head tags; iPhone user can reopen installed app and reach What to Watch; Cloud Run/actions show no new errors.

## Stop points

Stop and do not proceed if: merge of origin/main introduces behavior changes beyond preserving both changes; workflow fails; dev verification returns non-200, wrong redirects, or wrong content types; production migrate/deploy fails; any verification step cannot be completed.
