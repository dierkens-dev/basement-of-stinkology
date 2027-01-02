---
title: Fix new movie badge overflow on movie cards (review-fix revision 1)
status: active
date: 2027-01-02
Supersedes: docs/specs/2027-01-02-fix-new-movie-badge-overflow.md
---

# Fix new movie badge overflow on movie cards (review-fix revision 1)

## Source

- Ticket: [Issue #359](https://github.com/dierkens-dev/basement-of-stinkology/issues/359)
- Plan: `docs/plans/2027-01-02-fix-new-movie-badge-overflow-review-2.md` (active review-fix revision 1; supersedes `docs/plans/2027-01-02-fix-new-movie-badge-overflow-review-1.md`)
- Review finding: `docs/reports/review-change-359-new-movie-badge-overflow-round-1.report.json` (F1 medium fix; F2-F4 low advisories deferred per Chris's Option A approval on 2027-01-02)
- Glossary and ADRs: none apply; no new term or ADR.

## Change summary

Change only the badge class on `src/components/movie/Card.vue` from `badge badge-primary badge-lg absolute top-2 right-2 z-10` to `badge badge-primary badge-lg absolute top-2 right-2 z-[1] pointer-events-none` so a scrolled badge stays below fixed `z-10` navbar/dropdown/action chrome and never intercepts pointer events, while remaining above the non-positioned poster. Keep the already-applied root `indicator` removal, baseline record deletion, and README current-debt update from implementation commit `2ef0a4b`. No component test, Vitest config, dependency, manifest, fixture, invariant, or F2-F4 coverage change.

## Code touchpoints

1. `src/components/movie/Card.vue` line 23: replace the badge `<span>` class:
   - Current on branch at `2ef0a4b`: `class="badge badge-primary badge-lg absolute top-2 right-2 z-10"`
   - Target: `class="badge badge-primary badge-lg absolute top-2 right-2 z-[1] pointer-events-none"`
   - Keep `v-if="isNew"` line 22, `data-cy="movie-new-badge"` line 24, text `new` lines 25-26, `NuxtImg` lines 27-33, `<slot />` line 34, and `<script>` lines 1-14 unchanged. The root at line 18 already has `shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4` with no `indicator` from `2ef0a4b`; leave it unchanged.
2. Verify `test/e2e/ux/baselines.ts` still has no `ux-359-*` or `issue: 359` records (276 total), and `test/e2e/README.md:141` still drops `#359 (watch-list new badge)` and keeps the four linked audit tickets. No edit to these files is expected in this revision; stop if they differ from `2ef0a4b`.
3. No other source, test, config, manifest, fixture, invariant, or dependency file changes. In particular do not add F2/F3/F4 tests, do not change `test/e2e/ux/invariants.ts`, `test/e2e/ux/manifest.ts`, `test/e2e/support/fixtures-data.ts`, `test/e2e/ux-roles.spec.ts`, `vitest.config.ts`, `package.json`, or `pnpm-lock.yaml`.

## Data and interface shapes

- No API, database, schema, Prisma, auth, navigation, storage, or baseline record shape change.
- Card DOM class contract:
  - Root remains `<div class="shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4" data-ux-card>`.
  - Badge when `isNew` is true becomes `<span class="badge badge-primary badge-lg absolute top-2 right-2 z-[1] pointer-events-none" data-cy="movie-new-badge">new</span>`.
  - `isNew` prop remains boolean default false; `data-ux-card` and `data-cy="movie-new-badge"` remain on the same elements.
- Built CSS contract: `.z-\[1\]{z-index:1}` and `.pointer-events-none{pointer-events:none}` exist in the built stylesheet; fixed navbar (`src/layouts/default.vue:86`) and fixed action containers (`src/pages/users/me/watch-list.vue:42`, `src/pages/events/[slug].vue:113`, `:157`) remain `z-10` and unchanged. Previous DaisyUI `.indicator-item` effective z-index was 1 (`node_modules/daisyui/components/indicator.css`).
- No baseline list change: `UX_BASELINES` stays 276 records; `.e2e/ux-report.json` expected `baselines.matched` 276, `baselines.stale` [], `summary.failed` 0, zero violations targeting `movie-new-badge`, and remaining issue set [370, 371, 372, 373].

## Test cases

1. **Badge class and built CSS contract.**
   - What it proves: the badge uses the approved below-chrome layer and click-through behavior, and the root no longer uses DaisyUI indicator classes.
   - How it fails before implementation: `Card.vue` line 23 currently has `z-10` and no `z-[1]` or `pointer-events-none`; assertions on class tokens fail.
   - Exact assertions: `Card.vue` line 23 class includes `badge`, `badge-primary`, `badge-lg`, `absolute`, `top-2`, `right-2`, `z-[1]`, `pointer-events-none`; it contains none of `indicator-item`, `indicator`, `transform-none`, `z-10`. Root line 18 class contains `relative` and not `indicator`. Built CSS contains `.z-\[1\]{z-index:1}` and `.pointer-events-none{pointer-events:none}`; computed style on a badge element gives `z-index: 1` and `pointer-events: none`.
2. **Scrolled badge stays below fixed chrome and click-through (review round 1 F1 regression).**
   - What it proves: a scrolled badge cannot paint over or intercept clicks on the fixed `z-10` navbar/dropdowns or fixed bottom actions, while remaining above the poster when unobstructed.
   - How it fails before implementation: with built CSS and matching DOM at 375x568, a card scrolled so the badge overlaps a navbar link (`z-10`) reports the badge as top element at the badge center with `z-10`; with `z-[1] pointer-events-none`, `document.elementFromPoint` at that center returns the navbar link/control, not the badge; a control fixture with `z-10` proves the check catches the old behavior.
   - Exact assertions (one-off Playwright `chromium` check against built CSS/DOM, not committed): at viewport 375x568 with fixed navbar `z-10` before main content and card/badge overlapped at a nav link, `getComputedStyle(badge).zIndex === "1"`, `getComputedStyle(badge).pointerEvents === "none"`, and `document.elementFromPoint(badgeCenterX, badgeCenterY)` resolves to the navbar link (not the badge); at a non-obscured poster position the badge is still visible with `getBoundingClientRect()` non-zero inside the card; repeat with badge `z-10` returns the badge, proving the test detects the regression.
3. **Existing UX audit and baseline removal remain green after the class change.**
   - What it proves: the earlier containment/page-overflow fix, badge visibility, and baseline removal are preserved; the `z-[1]` class does not alter card geometry.
   - Exact assertions: `E2E_SKIP_BUILD=1 pnpm test:e2e` exits 0 with 44 passed / 0 skipped; output `UX report ok: 60 entries, 474 checks, 0 failed, 0 stale baselines`; `.e2e/ux-report.json` has `schemaVersion: 1`, `suite: "ux-audit"`, `manifestEntries: 60`, `checksRun: 474`, `summary.failed === 0`, `baselines.stale` `[]`, `baselines.matched` 276 with no `ux-359-*` ids, every violation `baselineIssue` in [370, 371, 372, 373], and zero violations targeting `[data-cy="movie-new-badge"]`. `watch-list-viewer-hash` works at all eight viewports.
4. **Existing unit and invariant tests remain green.**
   - What it proves: baseline matching, simulated #359 overflow detection, and hash full-load badge visibility remain intact with no added tests or config changes.
   - Exact assertions: `pnpm test` passes 43 files / 321 tests; `test/e2e/ux-invariants.spec.ts` keeps its simulated #359 overflow and hash full-load badge tests passing inside the full e2e run; `test/unit/ux-baselines.spec.ts` passes; no new test files or `test/component` changes.
5. **Deferred advisories remain documented, not implemented.**
   - What it proves: scope stays within Chris's Option A approval.
   - Exact assertions: no changes to `test/e2e/ux/manifest.ts`, `test/e2e/ux/invariants.ts`, `test/e2e/support/fixtures-data.ts`, `test/e2e/ux-roles.spec.ts`, or baseline counts; `git diff` for this revision changes only `src/components/movie/Card.vue` (plus docs/reports artifacts). Manual QA covers badge top-right placement, scrolled badge under fixed chrome/actions, and null-poster cards at 320, 375, 768, and 1280px.

## Verification commands

Run from `.worktrees/feat/359-new-movie-badge-overflow`:

- `pnpm test` -> exit 0; 43 files / 321 tests passed.
- `pnpm typecheck` -> exit 0.
- `pnpm lint` -> exit 0.
- `pnpm build` -> exit 0.
- `pnpm test:e2e` (or `E2E_SKIP_BUILD=1 pnpm test:e2e` after a successful build) -> exit 0; 44 passed / 0 skipped; `E2E results ok: 44 passed, 0 skipped`; `UX report ok: 60 entries, 474 checks, 0 failed, 0 stale baselines`.
- Inspect `.e2e/ux-report.json`: `baselines.stale` `[]`, `baselines.matched` 276 with no `ux-359-*` ids, `summary.failed === 0`, zero violations targeting `movie-new-badge`, remaining violation issues [370, 371, 372, 373].
- Built CSS check after `pnpm build`: grep `.output/public/_nuxt` for `.z-\[1\]{z-index:1}` and `.pointer-events-none{pointer-events:none}`; both must be present.
- One-off Playwright scrolled layering check (not committed) against built CSS/DOM per test case 2: confirm badge z-index 1, pointer-events none, `elementFromPoint` at overlap returns fixed navbar link/action (not badge), and badge remains visible above poster when unobstructed; control with z-10 must return the badge.
- Optional: `pnpm exec playwright test test/e2e/ux-invariants.spec.ts --reporter=list` -> 11 passed including simulated #359 and hash full-load tests.

## Docs and generated updates

- No change required to `test/e2e/README.md:141` (already updated in `2ef0a4b`) or `docs/agents/ui-guidelines.md`.
- No generated files, migrations, or dependencies.
- Record review round 2/re-verification reports and ticket gate records through the normal stage flow; no CHANGELOG/release notes until release stage.

## Rollback and stop points

- Rollback: revert the badge class in `Card.vue` from `z-[1] pointer-events-none` back to `z-10` (or revert to code commit `2ef0a4b` to restore the pre-review state); no data or API rollback.
- Stop if the badge paints below the poster, if fixed navbar/dropdown/action controls are covered or stop receiving clicks, if any card/poster geometry changes, if e2e report shows unbaselined/stale/failed violations, or if a change outside `Card.vue` plus reports is required. Do not add F2-F4 tests or change Vitest config/dependencies within this ticket.

## Open gaps

None. Review advisories F2-F4 remain intentionally deferred per approved plan review-fix revision 1 and Chris's Option A approval on 2027-01-02; they are not plan gaps.
