---
title: Fix new movie badge overflow on movie cards
status: superseded
date: 2027-01-02
---

# Fix new movie badge overflow on movie cards

## Source

- Ticket: [Issue #359](https://github.com/dierkens-dev/basement-of-stinkology/issues/359)
- Plan: `docs/plans/2027-01-02-fix-new-movie-badge-overflow-review-1.md` (active, scope revision 1; supersedes `docs/plans/2027-01-01-fix-new-movie-badge-overflow.md`)
- Glossary and ADRs: none apply; no new term or ADR.

## Change summary

Remove DaisyUI `indicator` / `indicator-item` / `transform-none` from the movie card and badge in `src/components/movie/Card.vue`, position the `new` badge inside the card top-right corner with Tailwind `absolute top-2 right-2 z-10`, remove the two `#359` UX audit baseline records for `watch-list-viewer-hash`, and drop `#359 (watch-list new badge)` from the current-debt list in `test/e2e/README.md:141`. No component test, Vitest config, dependency, page, API, data, or auth change.

## Code touchpoints

1. `src/components/movie/Card.vue` (line 18): in the root `<div>` class, remove the trailing ` indicator` token:
   - Current: `class="shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4 indicator"`
   - Target: `class="shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4"`
   - Keep `data-ux-card` on this root element unchanged.
2. `src/components/movie/Card.vue` (line 23): replace the badge `<span>` class:
   - Current: `class="indicator-item badge badge-primary badge-lg transform-none"`
   - Target: `class="badge badge-primary badge-lg absolute top-2 right-2 z-10"`
   - Keep `v-if="isNew"` (line 22), `data-cy="movie-new-badge"` (line 24), the text `new` (lines 25-26), the `NuxtImg` block (lines 27-33), and `<slot />` (line 34) unchanged. Do not change the `<script>` block (lines 1-14).
3. `test/e2e/ux/baselines.ts`: delete exactly the two baseline records currently at lines 3393-3413 and 3414-3425, including their trailing commas so the array remains valid:
   - `id: "ux-359-watch-list-viewer-hash-container-bounds-c346847d"` (`entry: "watch-list-viewer-hash"`, `invariant: "container-bounds"`, `target: '[data-cy="movie-new-badge"]'`, `issue: 359`, all eight viewports)
   - `id: "ux-359-watch-list-viewer-hash-page-overflow-0677d229"` (`entry: "watch-list-viewer-hash"`, `invariant: "page-overflow"`, `target: '[data-cy="movie-new-badge"]'`, `issue: 359`, viewports `320x568`, `360x640`, `375x812`, `375x667`)
   - Do not change any other baseline record; leave all `#371`, `#370`, `#372`, and `#373` records intact, including the remaining `#371` records for `watch-list-viewer-hash` starting at old line 3427.
4. `test/e2e/README.md` (line 141): in the `### Baselines and linked fixes` paragraph, change the current-debt sentence from `Current debt is limited to #359 (watch-list new badge) and the four linked audit tickets created with this suite (fixed-action overlap, standalone touch targets, movie-card hover/32px controls, event stats nested scroll).` to `Current debt is limited to the four linked audit tickets created with this suite (fixed-action overlap, standalone touch targets, movie-card hover/32px controls, event stats nested scroll).` Keep the rest of the paragraph (matching rules, stale post-check rule, removal instruction, and `Do not add baselines...` sentence) unchanged.

No other files change. Do not add `test/component/movie-card.spec.ts`, do not edit `vitest.config.ts`, `package.json`, `pnpm-lock.yaml`, `test/e2e/ux/manifest.ts`, `test/e2e/ux/invariants.ts`, `scripts/check-e2e-results.mjs`, `test/component/`, `src/pages/movies/what-to-watch.vue`, or any API/server/data file.

## Data and interface shapes

- No API, database, schema, Prisma, auth, or storage change.
- Card DOM contract:
  - Root: `<div class="shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4" data-ux-card>`.
  - Badge when `isNew` is true: `<span class="badge badge-primary badge-lg absolute top-2 right-2 z-10" data-cy="movie-new-badge">new</span>`.
  - Badge when `isNew` is false: element absent (`v-if="isNew"` unchanged). `isNew` prop remains `Boolean`, default `false`.
  - Data markers `data-ux-card` and `data-cy="movie-new-badge"` stay on the same elements.
- `UxBaselineRecord` type in `test/e2e/ux/types.ts` is unchanged; the `UX_BASELINES` array shrinks from 278 to 276 records by deleting the two `issue: 359` records. No baseline remains for `#359`. `baselines.stale` must be empty after deletion and fix; `unbaselined` violation list must be empty.
- README prose only; no schema, generated type, migration, or contract change.

## Test cases

1. **Badge containment across all eight UX viewports (`watch-list-viewer-hash`).**
   - What it proves: the `new` badge on the hash-targeted watch-list card stays fully inside the card rectangle at every viewport; the plan acceptance criterion for badge containment.
   - How it fails before implementation: with the two `#359` baselines deleted but `Card.vue` still using `indicator-item`, `pnpm test:e2e` runs `test/e2e/ux-audit.spec.ts` (viewport loop) and `evaluateLayoutEvidence` reports `container-bounds` for `[data-cy="movie-new-badge"]` as a card descendant outside `[data-ux-card]`; `classifyViolations` returns an unbaselined violation and `expect(classification.unbaselined).toEqual([])` at `test/e2e/ux-audit.spec.ts:270` fails.
   - Exact assertions after fix: `waitForRequiredContent` finds `[data-cy="movie-new-badge"]` visible; for the `watch-list-viewer-hash` entry at `320x568`, `360x640`, `375x812`, `375x667`, `768x1024`, `1024x768`, `1099x800`, and `1280x800`, no violation has `invariant: "container-bounds"` and target `[data-cy="movie-new-badge"]`; `classification.unbaselined` is `[]`; `.e2e/ux-report.json` has `summary.failed === 0` and no violation with `baselineId` starting `ux-359-`.
2. **Page overflow at phone viewports (`watch-list-viewer-hash`).**
   - What it proves: no horizontal page scroll from the badge at `320x568`, `360x640`, `375x812`, and `375x667`.
   - How it fails before implementation: with the `#359` page-overflow baseline deleted and the badge overhanging, `evaluateLayoutEvidence` reports `page-overflow` for `[data-cy="movie-new-badge"]` as an overflow contributor because document scroll width exceeds viewport width + 1; the unbaselined assertion fails.
   - Exact assertions after fix: `document.documentElement.scrollWidth <= window.innerWidth + 1` for the entry at those viewports; no `page-overflow` violation targets `[data-cy="movie-new-badge"]`; `.e2e/ux-report.json` `summary.failed === 0` and `baselines.stale` is `[]`.
3. **Hash navigation still shows the badge (`test/e2e/ux-invariants.spec.ts:387-398`).**
   - What it proves: the hash target behavior and `data-cy="movie-new-badge"` marker are preserved.
   - Exact assertions: `navigateEntry` from `/users/me/watch-list` to `/users/me/watch-list#66666666-6666-4666-8666-666666666662` returns status 200; after hydration `[data-cy="movie-new-badge"]` is visible. This existing test passes before and after and must remain unchanged.
4. **Simulated #359 overflow invariant still catches the regression (`test/e2e/ux-invariants.spec.ts:61-92`).**
   - What it proves: the invariant suite detects a `[data-cy="movie-new-badge"]` that extends outside `[data-ux-card]` via `container-bounds`, `page-overflow`, or `viewport-bounds`.
   - Exact assertions: the existing simulated card with `right: -200px` badge yields a violation whose invariant is one of `container-bounds`, `page-overflow`, or `viewport-bounds` and whose target includes `movie-new-badge`. Must remain passing unchanged.
5. **Baseline matching and stale-baseline post-check (`test/unit/ux-baselines.spec.ts`, `scripts/check-e2e-results.mjs:88-99`).**
   - What it proves: both `#359` records are removed in the same change that fixes the badge; no stale or unbaselined records remain.
   - Exact assertions: `test/unit/ux-baselines.spec.ts` continues to pass all existing matching, stale, validation, and report-building tests; `validateBaselines(UX_BASELINES)` accepts the 276-record list; `.e2e/ux-report.json` has `baselines.stale` equal to `[]`, `baselines.matched` contains neither `ux-359-watch-list-viewer-hash-container-bounds-c346847d` nor `ux-359-watch-list-viewer-hash-page-overflow-0677d229`, every violation has a `baselineId` and `baselineIssue` that is not `359`, and the matched baseline count on this branch after the change is 276, derived from the 278 matched baselines recorded at main `aafd5ca` minus the two deleted `#359` records, assuming no other baseline or geometry changes. If a `#359` record is left behind after the fix, the post-check fails with `UX report failed: stale baselines: ...`; if removed before the fix, cases 1 or 2 fail as unbaselined.
6. **Existing unit suite baseline (`pnpm test`).**
   - What it proves: no test infrastructure or unit regression is introduced by the baseline deletion and class change.
   - Exact assertions: `pnpm test` passes 43 files / 321 tests; no new test file is added; `test/component/` remains unchanged (no `.vue` SFC import attempt or Vitest plugin change).
7. **Preserved card and role behavior (existing Playwright UX suite).**
   - What it proves: viewer/edit/remove visibility and event card actions remain as before while the badge changes.
   - Exact assertions: `test/e2e/ux-roles.spec.ts:199-211` keeps checking viewer `/users/me/watch-list` has cards `[data-ux-card]` and no add/remove links; `test/e2e/ux-roles.spec.ts:306-317` keeps checking editor event card focus reveals edit/remove links; `test/e2e/ux-audit.spec.ts` manifest entries `watch-list-viewer`, `watch-list-editor`, `default-watch-list-viewer`, and `event-active-editor-reveal` pass unchanged at all configured viewports. Null-poster rendering keeps `v-if="movie.poster"` unchanged (`Card.vue:27-33`); existing Cypress null-poster specs (`cypress/e2e/events-states.cy.ts:613`, `cypress/e2e/movie-dto-ui.cy.ts:628`) remain untouched and can be run as extra regression if Cypress is still present.

## Verification commands

Run from the ticket worktree `.worktrees/feat/359-new-movie-badge-overflow`:

- `pnpm test` -> exit 0; Vitest reports 43 files / 321 tests passed (unchanged count; no component test added).
- `pnpm typecheck` -> exit 0.
- `pnpm lint` -> exit 0.
- `pnpm build` -> exit 0.
- `pnpm test:e2e` (or the established `E2E_SKIP_BUILD=1 pnpm test:e2e` after a successful build) -> exit 0; Playwright reports 44 passed / 0 skipped; `E2E results ok: 44 passed, 0 skipped`; `UX report ok: 60 entries, 474 checks, 0 failed, 0 stale baselines`.
- Inspect `.e2e/ux-report.json` after the run: `baselines.stale` is `[]`; `baselines.matched` has no `ux-359-*` ids and no `#359` issue records; `summary.failed === 0`; `schemaVersion: 1`, `suite: "ux-audit"`, `manifestEntries: 60`, `checksRun: 474`; every violation has a non-359 `baselineId`/`baselineIssue`.
- Optional targeted regression when the harness is already built: `pnpm exec playwright test test/e2e/ux-invariants.spec.ts --reporter=list` -> auth setup plus 10 invariant tests passed (11 passed), including the simulated `#359` test and hash full-load test.

## Docs and generated updates

- Update `test/e2e/README.md:141` current-debt sentence to remove `#359 (watch-list new badge)` and keep the four linked audit tickets.
- No generated files, migrations, Prisma changes, or API docs.
- No changes to `docs/agents/ui-guidelines.md`, `docs/reports/responsive-design-audit-2026-12-27.md`, or historical release docs.
- Record plan/spec/implementation/verification/review/release reports for #359 through the normal stage flow; update `CHANGELOG.md` and release notes only in the release stage as usual. Ticket Manual QA remains post-release at 320, 375, 768, and 1280px.

## Rollback and stop points

- Rollback: revert the two class strings in `src/components/movie/Card.vue`, restore the two deleted `#359` baseline records, and restore the README current-debt sentence. No data migration, schema change, or API rollback exists.
- Stop and return to planning if removing `indicator` shifts card or poster width/height or row alignment at any viewport, if the badge still produces a `container-bounds` or `page-overflow` violation after `absolute top-2 right-2 z-10`, if any non-#359 baseline changes or becomes stale, or if the Playwright/Postgres/Chromium harness cannot run for verification.
- Do not add a component test, edit `vitest.config.ts`, add dependencies, or change `test/component/` to compensate for not having a unit class test; the approved scope uses the Playwright UX audit entry as the regression guard.

## Open gaps

None. The approved scope revision 1 removed the originally planned component test because `vitest.config.ts` only registers `@vitejs/plugin-vue-jsx` and `@vitejs/plugin-vue` is not a direct dependency; no plan gap remains.
