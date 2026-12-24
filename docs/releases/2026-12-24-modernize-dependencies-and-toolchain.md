---
title: Release dependency and toolchain modernization for ticket 319
status: draft
date: 2026-12-24
---

# Release dependency and toolchain modernization for ticket 319

## Change

- Ticket: [#319 Modernize dependencies and toolchain in slices](https://github.com/dierkens-dev/basement-of-stinkology/issues/319)
- Release commit: `3e11a2afe4b4d1af926cc12b918c128a0404bccf` (`origin/main`, squash merge of #336)
- Release range: `v1.5.19..3e11a2a` (11 commits)
- Included commits:
  - #317 and #318: docs reports from the prior #311 follow-up
  - Slices:
  - #326: Vitest 5 / Vite 7 test harness and initial auth unit tests
  - #327: typecheck fixed and gated in CI
  - #328: TypeScript 5.9.3, ESLint 10 flat config, Prettier, lint-staged, Cypress 16, `vue-tsc`
  - #329: Nuxt 4.7.1, Vite 8.4.6, Vue 3.5.48, `@sidebase/nuxt-auth` 1.5.0, `@nuxt/image` 2.2.1, VueUse 15.1.0, Node 24.24.0
  - #330: Prisma 7.10.1, `@prisma/adapter-pg`, `pg`, Firebase 13.5.1, `@google-cloud/storage` 9.1.0
  - #332: Tailwind CSS 4.3.5, daisyUI 5.8.3, CSS-first theme
  - #333: Pulumi SDKs `@pulumi/pulumi` 3.283.0, `@pulumi/gcp` 10.6.0, `@pulumi/docker` 5.3.1
  - #335: restore daisyUI 3 button, card, input, and select sizing defaults
  - #336: move CSS reset into Tailwind base layer and restore label padding
- Contract: `docs/agents/release.md`

## Prerequisite evidence

- No formal `review-change` or `verify-change` report exists for umbrella #319. Work shipped as seven slice PRs plus two dev-reported visual fixes; each PR passed CI `Test` (unit tests, typecheck, lint) and `Preview Development` / `Deploy Development`.
- Explicit human scope exception: on 2026-12-24 Chris approved releasing #319 without formal umbrella review/validation reports after reviewing readiness findings and the clean production Pulumi preview; signed-in production smoke will be performed after deploy or explicitly carried as accepted risk.
- Local validation on the released tree: `pnpm lint` clean, `pnpm typecheck` 0 errors, `pnpm test` 21/21, `pnpm build` exit 0, full Cypress 107/107 against a production-mode server with a temporary admin removed afterward.
- Pulumi dev preview for #333 showed 6 in-place updates and 9 unchanged, no replacements or deletes. Dev main deploy for #333 applied 6 updates, 9 unchanged.
- Chris smoke-tested dev signed in: added a movie, logged a movie, deleted the log, and confirmed button/card spacing after #335 and modal spacing after #336 looked right.
- Dev health: `https://dev.basementofstinkology.app/` and `/api/auth/providers` return 200, HTML loads `/_nuxt/entry.B8lj-R0C.css`.

## Release contract alignment

- Development deploy: already current on `main` `3e11a2a` via `.github/workflows/main.yml`; Pulumi stack `dev`; `https://dev.basementofstinkology.app`.
- Production deploy: push annotated tag `v1.5.20` on `3e11a2a`; `.github/workflows/version_tag.yml` runs `Migrate Production` (`pnpm prisma migrate deploy` through `mattes/gce-cloudsql-proxy-action` against `basement-of-stinkology:us-central1:bos-postgres-instance-a04d6d6`) then `Deploy Production` (`pulumi up` with `pulumi-version` 3.274.1, stack `production`, work dir `infrastructure/app`).
- Migrations: no files under `prisma/migrations` changed between `v1.5.19` and `3e11a2a`; only `prisma/schema.prisma` generator/datasource config changed for Prisma 7. Local `pnpm prisma migrate status` reports 32 migrations and schema up to date. Production migrate should be a no-op.
- Config/secrets/feature flags: production `AUTH_ORIGIN` was already updated to `https://basementofstinkology.app/api/auth` in `infrastructure/app/compute/web-cloud-run.ts`; Docker base image is Node 24.24.0; no new required secrets beyond existing `BOS_DATABASE_URL` and `GCP_CREDENTIAL`; no feature flags exist.
- Pulumi provider upgrade risk: production stack has no CI preview job, so `Deploy Production` runs `pulumi up --refresh` directly on the upgraded providers. A local read-only production preview on `3e11a2a` on 2026-12-24 (`PULUMI_DIY_BACKEND_IGNORE_DEPRECATION_ERROR=1 pulumi preview --stack production --refresh --non-interactive --cwd infrastructure/app`) exited 0 with **6 to update, 9 unchanged, no replacements or deletes**. Updates were provider-default fields on the stack, service account, network, firewall, Cloud Run service, and Docker image.
- Rollback: before production, dev only; after production, revert the release commit on `main` and push the next patch tag (for example `v1.5.21`) to deploy the reverted production stack, or route Cloud Run traffic to the previous production revision after owner confirmation. No new migrations or data changes, so rollback loses no data.
- Observability and success signals: GitHub Actions `Version Tag` success for both jobs; production `/` and `/sign-in` return 200; production `/api/auth/providers` returns 200 JSON with `credentials` and `email`; production HTML loads the built CSS bundle; check Cloud Run logs where gcloud access allows. No dashboards or alerts exist in the repo.
- Release contract staleness: `docs/agents/release.md` line 12 still says no lint/typecheck/unit/E2E runs in CI (now `pnpm test`, `pnpm typecheck`, `pnpm lint` run in PR and main `Test` jobs; Cypress still does not) and line 20 says the dev URL is unverified (verified live). Neither changes the release action or safety; update the contract in the post-release docs PR.
- Release notes/docs: record release in #319, write `docs/reports/release-change-2026-12-24-modernize-dependencies-and-toolchain.report.json`, commit release plan/report and contract update through a post-release docs PR.

## Release actions and order

All commands from the repo root with `gh` authenticated.

1. Verify local state:
   - `git fetch https://github.com/dierkens-dev/basement-of-stinkology.git main:refs/remotes/origin/main`
   - confirm `git rev-parse origin/main` is `3e11a2afe4b4d1af926cc12b918c128a0404bccf`
   - confirm tag `v1.5.20` is absent locally and remotely:
     `git ls-remote --tags https://github.com/dierkens-dev/basement-of-stinkology.git refs/tags/v1.5.20`
     or `gh api repos/dierkens-dev/basement-of-stinkology/git/matching-refs/tags/v1.5.20`
   - confirm no source changes are committed on top of `3e11a2a` before tagging
2. Tag production from the verified commit:
   - `git tag -a v1.5.20 3e11a2afe4b4d1af926cc12b918c128a0404bccf -m "v1.5.20"`
   - verify `git rev-list -n 1 v1.5.20` equals `3e11a2a...`
   - `git push https://github.com/dierkens-dev/basement-of-stinkology.git v1.5.20`
3. Confirm tag read-back:
   - `git ls-remote --tags https://github.com/dierkens-dev/basement-of-stinkology.git refs/tags/v1.5.20`
     shows `refs/tags/v1.5.20^{}` equal to `3e11a2a...`
4. Watch `.github/workflows/version_tag.yml` to success:
   - `gh run list --workflow version_tag.yml --limit 1 --json databaseId,headSha,status,conclusion,url`
   - `gh run watch <run-id> --exit-status`
   - confirm both `Migrate Production` and `Deploy Production` succeed.
5. Production read-backs:
   - `curl -s -o /dev/null -w '%{http_code}' https://basementofstinkology.app/`
   - `curl -s -o /dev/null -w '%{http_code}' https://basementofstinkology.app/sign-in`
   - `curl -s https://basementofstinkology.app/api/auth/providers` check 200 and `credentials`/`email`
   - check production HTML CSS bundle hash matches the released build and public landing title renders
   - query Cloud Run logs for `bos-web-service` production if gcloud access allows
6. Tracker updates:
   - #319 currently has `stage:release`; replace with `stage:follow-up` after release
   - comment readiness overview, scope exception approval record, release report link, release record, and immediate/before-close follow-up checklist on #319
7. Post-release docs (follow-up PR):
   - add release plan, release report, and challenge report under `docs/`
   - update `docs/agents/release.md` stale CI/dev URL lines
   - reference #319 without closing keyword

## Follow-up

- Window: 24 hours after production deploy; check immediately after deploy and again before close.
- Immediate checks during release: production HTTP read-backs, auth providers JSON, CSS/HTML bundle check, Version Tag workflow jobs, Cloud Run logs if accessible.
- Before-close checks due by 2026-12-25 after deploy: confirm production `/`, `/sign-in`, `/api/auth/providers` remain healthy; check Cloud Run logs for new errors; optionally signed-in production smoke if credentials available; close #319 only through `production-follow-up` or explicit risk acceptance.
- Success signals: no failed migrate/deploy jobs, production endpoints 200 with expected providers, no new Cloud Run errors, signed-in dev flows already verified by human.

## Stop points

Stop and do not proceed if: `origin/main` SHA differs from `3e11a2a...`; tag `v1.5.20` already exists; `Migrate Production` fails; `Deploy Production` fails or plans replacements/deletes; production health checks return unexpected status or providers; any verification cannot be completed and must be recorded as a follow-up gap.
