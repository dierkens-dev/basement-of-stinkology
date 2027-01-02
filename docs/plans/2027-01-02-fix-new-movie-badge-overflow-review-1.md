---
title: Fix new movie badge overflow on movie cards (scope revision 1)
status: superseded
date: 2027-01-02
Supersedes: docs/plans/2027-01-01-fix-new-movie-badge-overflow.md
---

# Fix new movie badge overflow on movie cards (scope revision 1)

## Ticket

[Issue #359](https://github.com/dierkens-dev/basement-of-stinkology/issues/359): Fix new movie badge causing horizontal overflow on watch list cards.

- **Problem:** After adding a movie, navigation lands on the watch list with `#<movieId>` and the matching `MovieCard` renders the `new` badge. The card root has DaisyUI `indicator` and the badge has `indicator-item badge badge-primary badge-lg transform-none`. DaisyUI 5.8.3 `.indicator-item` sets `right: 0; top: 0; translate: var(--indicator-x, 50%) var(--indicator-y, -50%)`, and `transform-none` resets only `transform`, not `translate`. The badge hangs outside the card's top-right corner and past the viewport edge at phone widths, producing horizontal page scroll.
- **Intended outcome:** The badge stays visibly at the top-right of the added movie card without overhanging the card or viewport edge, no horizontal page scroll appears after adding a movie at 320, 375, 768, or 1280px, and the hash still marks the newly added movie while existing card hover actions and removal links stay unchanged.
- **Done criteria:** Badge stays inside/at the card corner without extending past the viewport at 320, 375, 768, and 1280px after adding a movie and with a direct watch-list hash URL; page `scrollWidth <= clientWidth`; existing card selection, edit/remove controls, and null-poster behavior unchanged; layout assertions cover the badge and page overflow; `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass.
- **Source artifact:** `None` (direct ticket).
- **Ticket worktree:** Branch `feat/359-new-movie-badge-overflow` at `.worktrees/feat/359-new-movie-badge-overflow`, based on main `aafd5ca`.
- **Scope revision 1 (2027-01-02):** Chris chose "Drop component test (Recommended)" after a spec-stage gap. `vitest.config.ts` registers only `@vitejs/plugin-vue-jsx`, `@vitejs/plugin-vue` is not a direct dependency, and no component test imports a `.vue` SFC; adding Vue SFC support would change test config and dependencies, which this ticket's constraints forbid. Automated regression coverage stays in the existing Playwright `watch-list-viewer-hash` UX audit entry with the two #359 baselines removed. No other scope changes.
- **Approval:** Chris replied "Approve" on 2027-01-02, approving scope revision 1. Plan challenge round 2 passed with confidence 94 and no findings after fixing round 1 F1.

## Scope and non-goals

**In scope:**

- Reposition the `new` badge inside the movie card top-right corner in `src/components/movie/Card.vue` so it no longer overhangs the card or page.
- Remove the now-unused DaisyUI `indicator` positioning hook from the card root if card layout is unchanged without it.
- Remove the two `#359` baseline records from `test/e2e/ux/baselines.ts` so the existing `watch-list-viewer-hash` UX audit entry enforces the fixed geometry.
- Update the current-debt sentence in `test/e2e/README.md:141` to drop `#359 (watch-list new badge)` and keep the four linked audit tickets.

**Non-goals:**

- No component test for `movie/Card`, no Vitest configuration/plugin change, and no new dependency. `vitest.config.ts` stays as-is and `test/component/` is unchanged.
- No API, database, schema, auth, navigation, hash format, dependency, or DaisyUI/Tailwind configuration change.
- No change to badge text, color, size, or `data-cy="movie-new-badge"`, and no change to `data-ux-card`.
- No change to page padding, card basis classes, poster `object-contain` sizing, card actions overlay, hover/focus reveal behavior, removal links, selection, or null-poster behavior.
- No fix for other audit findings (#370-#373, #212) or other `indicator` usage in `src/pages/movies/what-to-watch.vue`.
- No new shared primitive or badge component.

## Behavior and systems model

`src/components/movie/Card.vue` is a non-interactive feature card used by three pages: `src/pages/users/me/watch-list.vue:63`, `src/pages/users/me/default-watch-list.vue:28`, and `src/pages/events/[slug].vue:228` and `:337`. The watch-list card at `watch-list.vue:63-68` passes `:is-new` as `isNewId === movie.id` and renders a bottom editor-actions overlay in its default slot; the default-watch-list card at `default-watch-list.vue:28-33` passes `:is-new` as `hash.replace('#', '') === movie.id` and no slot content; the event watched-movies card at `events/[slug].vue:228-234` passes `:is-new` as `hash.replace('#', '') === movie.id` and renders a bottom viewing-time/actions overlay in its slot; the event watch-list card at `events/[slug].vue:337-344` passes neither `:is-new` nor slot content and never shows the badge. Every caller renders the poster via `NuxtImg` when `movie.poster` exists. `isNew` is the only input that controls the badge; the badge is a plain `<span>` inside the card.

Current badge geometry: the card root is a flex item in a `flex flex-wrap gap-3` row with `basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4`. DaisyUI `.indicator` adds `position: relative; display: inline-flex; width: max-content`; `.indicator-item` places the span `absolute; top: 0; right: 0` and applies `translate: 50% -50%`, which centers the badge on the top-right corner. Half the badge width therefore sits right of the card's right edge. On watch-list cards at phone widths the card fills nearly the full viewport (the page container has `p-3`, 12px horizontal padding), so the overhang also exceeds the viewport and widens the document. At wider viewports the badge still extends outside the card bounds (`container-bounds` at every viewport) even when there is enough page margin to avoid page overflow.

Target behavior after the fix: the badge is an absolutely positioned child of the `relative` card root, inset inside the top-right corner (`absolute top-2 right-2 z-10`), with the existing `badge badge-primary badge-lg` styling and text `new`. It renders only when `isNew` is true, stays fully inside the card rectangle at every viewport, does not touch the page edge, and layers above the poster. Because `.indicator` is no longer needed once `.indicator-item` is gone, the card root keeps only `relative` for positioning; the card is a flex item whose width is controlled by its `basis-*` classes either way.

Automated coverage: the existing `watch-list-viewer-hash` UX audit manifest entry (`test/e2e/ux/manifest.ts:313-322`) loads `/users/me/watch-list#66666666-6666-4666-8666-666666666662` as the viewer role, requires `h1` text `Watch List` and `[data-cy="movie-new-badge"]` visible, and runs page-overflow, container-bounds, and other invariants across all eight viewport projects. Removing the two `#359` baselines turns the known debt into hard assertions. No Vitest component test is added.

Failure and recovery paths:

- `isNew` false or no hash: no badge element renders; card markup and behavior are unchanged.
- Null poster: `NuxtImg` is absent, slot content still renders, and the badge remains positioned relative to the card root unchanged.
- Viewer without editor actions: only the badge renders; card remains unchanged.
- Editor hover/focus overlay and removal/edit links: bottom overlay markup is untouched; top-right badge does not overlap the bottom action bar.
- If removing `.indicator` from the card root changes card width, poster width, or row alignment at any viewport, restoring the root layout is the recovery step; the UX audit geometry and card invariants catch this before merge.
- No migration, state transition, persistence, or rollback data path exists; revert is a template/CSS class revert.

**System boundary:** one Vue template (`src/components/movie/Card.vue`), one baseline list (`test/e2e/ux/baselines.ts`), and one documentation sentence (`test/e2e/README.md:141`). No server, API, data, test config, dependency, or infrastructure changes.

## Approach and tradeoffs

**Chosen approach:**

1. In `src/components/movie/Card.vue`, change the root class from `... relative ... indicator` to `... relative ...` and change the badge class from `indicator-item badge badge-primary badge-lg transform-none` to `badge badge-primary badge-lg absolute top-2 right-2 z-10`. Keep `data-cy="movie-new-badge"`, `data-ux-card`, `v-if="isNew"`, the `new` text, and all other markup unchanged.
2. In `test/e2e/ux/baselines.ts`, delete the two `#359` records: `ux-359-watch-list-viewer-hash-container-bounds-c346847d` and `ux-359-watch-list-viewer-hash-page-overflow-0677d229`. The `watch-list-viewer-hash` manifest entry (`test/e2e/ux/manifest.ts:313-322`) already requires the badge to be visible and runs page-overflow, container-bounds, and viewport checks at the eight viewport projects; removing the baselines turns the known debt into a hard assertion and avoids the stale-baseline failure. Update the current-debt sentence in `test/e2e/README.md:141` to drop `#359 (watch-list new badge)` and keep the four linked audit tickets.

**Why this fits the repo:** Tailwind v4 utilities are the established styling mechanism, and `absolute top-2 right-2` is explicit and local. It removes the DaisyUI translate mechanism rather than depending on overriding its private `--indicator-x`/`--indicator-y` variables. Keeping positioning in Tailwind utilities matches the repo's primitive-first guidance (no new control, no DaisyUI control/modal classes added; `badge` is presentational styling, and the feature component stays in `src/components/movie/`). The Playwright UX audit suite provides the layout regression coverage, and no Vitest config or dependency change is needed.

**Tradeoffs:**

- Badge moves from centered on the card's corner to fully inside the corner with an 8px inset. This is the visual change needed to satisfy the containment requirement; color, size, label, and top-right placement stay the same.
- Removing `indicator` changes the root from `display: inline-flex; width: max-content` to block-level behavior. The card's width is already governed by `basis-full/sm:basis-1/2/md:basis-1/3/lg:basis-1/4` as a flex item, so layout should be unchanged; verification measures card and poster bounds at all viewport projects and stops if anything shifts.
- No unit-level class assertion is added for `Card.vue`; the Playwright UX audit entry proves the rendered visibility and geometry at all eight viewports. This keeps the ticket within its no-config, no-dependency constraints.
- No Cypress spec is added: the Playwright UX audit suite now covers the real hash route at eight viewports, is wired in CI, and is the same suite that detected the bug; adding a parallel Cypress test would duplicate coverage.

## Decisions

No open human product, scope, behavior, or hard-to-reverse decisions remain. Scope revision 1 records Chris's 2027-01-02 choice to drop the planned component test. Agent-recorded routine reversible choices:

1. **Inset badge inside the card corner:** use `absolute top-2 right-2 z-10` with the card's existing `relative`. Reason: keeps the badge fully inside the card and viewport while remaining clearly at the top-right; `z-10` keeps it above the poster.
2. **Drop DaisyUI `indicator`/`indicator-item` instead of overriding `translate`:** reason: the fix should remove the source of the offset rather than patch its internal CSS variables; the root already has `relative`.
3. **Remove both `#359` baseline records in the same slice and update the current-debt list:** reason: the UX audit suite requires linked baseline records to be removed when their fix lands so the stale-baseline post-check passes (`test/e2e/README.md:141`; `scripts/check-e2e-results.mjs:93-94`), and the same README sentence would otherwise be stale after the removal, so it drops `#359 (watch-list new badge)` while keeping the four linked audit tickets. Keeping the baselines would fail `pnpm test:e2e`. The existing manifest entry provides the regression assertion.
4. **No component test; rely on the Playwright UX audit coverage:** reason: `vitest.config.ts` registers only `@vitejs/plugin-vue-jsx`, `@vitejs/plugin-vue` is not a direct dependency, and `test/component/` has no `.vue` imports; adding Vue SFC test support would change test config and dependencies, which the ticket constraints and non-goals forbid. Human decision, 2027-01-02: Chris selected "Drop component test (Recommended)" after the spec-stage gap.
5. **No new badge primitive or shared component:** the badge is a one-use presentational span inside a feature component; Guidelines reserve shared primitives for controls and repeated layouts.
6. **No glossary or ADR changes:** no new domain term and no hard-to-reverse architecture choice.

## Rejected alternatives

- **Add `translate-none` (or arbitrary `translate-none`/`[translate:none]`) alongside `indicator-item`:** smallest one-class change, but leaves the card depending on DaisyUI indicator defaults and private variables and keeps a misleading `indicator-item` semantic for a badge that does not overhang. Removing indicator classes is clearer and equally small.
- **Set `[--indicator-x:0%] [--indicator-y:0%]` on the badge:** overrides DaisyUI internals to land flush at the corner; works in 5.8.3 but couples the template to private variable names and still leaves `indicator` layout props on the root.
- **Keep `transform-none` and add `overflow-hidden` on the card:** clips the badge visually instead of fixing its position; risks clipping overlays/focus rings and still leaves the child outside card bounds.
- **Move the badge to the top-left or into the card footer:** changes visual design beyond the ticket and can collide with bottom action overlays.
- **Change page padding on watch-list pages:** compensates for overhang only on one route and fails `container-bounds`; the badge would still leave the card.
- **Add a Cypress test instead of using the UX audit suite:** duplicates the existing manifest entry and adds a second browser stack for a CSS fix.
- **Add Vitest Vue SFC support for a component test:** requires registering `@vitejs/plugin-vue` in `vitest.config.ts`, adding a direct dependency and a `NuxtImg` stub, which is broader test infrastructure work and violates the ticket's no dependency changes constraint. Rejected by Chris on 2027-01-02.
- **Add a static source text test reading `Card.vue`:** asserts class strings rather than rendered layout, is brittle, and does not prove containment; rejected in favor of the Playwright geometry audit.

## Repo facts

- `src/components/movie/Card.vue:16-35`: root has `shadow-xl relative basis-full sm:basis-1/2 md:basis-1/3 lg:basis-1/4 indicator` and `data-ux-card`; badge span has `v-if="isNew"`, class `indicator-item badge badge-primary badge-lg transform-none`, `data-cy="movie-new-badge"`; `NuxtImg` renders only if `movie.poster`; default `<slot />` renders last.
- `node_modules/daisyui/components/indicator.css` (DaisyUI 5.8.3): `.indicator` sets `width: max-content; display: inline-flex; position: relative`; `.indicator :where(.indicator-item)` sets `z-index: 1; white-space: nowrap; top: var(--indicator-t, 0); bottom: var(--indicator-b, auto); left: var(--indicator-s, auto); right: var(--indicator-e, 0); translate: var(--indicator-x, 50%) var(--indicator-y, -50%); position: absolute`. No utility in Tailwind 4 resets `translate` unless explicitly applied; `transform-none` only resets `transform`, which is the ticket's root cause.
- `src/pages/users/me/watch-list.vue:10-24,63-68`: `isNewId` is set from `route.hash.replace("#", "")` on mount and watched on hash changes; `:is-new="isNewId === movie.id"`. `src/pages/users/me/default-watch-list.vue:28-33` and `src/pages/events/[slug].vue:228-234` pass the same hash-derived `is-new` expression; `src/pages/events/[slug].vue:337-344` passes neither `:is-new` nor slot content and never shows the badge.
- `test/e2e/ux/manifest.ts:313-322`: `watch-list-viewer-hash` entry loads `/users/me/watch-list#66666666-6666-4666-8666-666666666662` with viewer role, requires `h1` text `Watch List` and `[data-cy="movie-new-badge"]`, and runs across the viewport projects (`test/e2e/ux/viewports.ts` includes 320x568, 360x640, 375x812, 375x667, 768x1024, 1024x768, 1099x800, 1280x800).
- `test/e2e/ux/invariants.ts:206` collects every visible `[data-ux-card]` and its visible descendants; `evaluateLayoutEvidence` (`test/e2e/ux/invariants.ts:440-511`) reports `page-overflow` at `:454-478` when `documentScrollWidth > viewportWidth + 1` with the overflowing element as contributor, and `container-bounds` for any card descendant outside `rectWithin(child.rect, card.rect, 1)` at `:497-511`; `test/e2e/ux-invariants.spec.ts:61-92` contains the simulated #359 overflow test proving the invariant catches this pattern.
- `test/e2e/ux/baselines.ts:3394-3426`: the only two records with `issue: 359` are `ux-359-watch-list-viewer-hash-container-bounds-c346847d` (all eight viewports) and `ux-359-watch-list-viewer-hash-page-overflow-0677d229` (320x568, 360x640, 375x812, 375x667), both targeting `[data-cy="movie-new-badge"]`. Other `watch-list-viewer-hash` baselines belong to #371 touch targets and stay.
- `docs/reports/responsive-design-audit-2026-12-27.md` does not list the badge separately; the ticket body records the 2026-12-31 observation during #347 manual QA and cites `src/components/movie/Card.vue:11-25` and the DaisyUI 5.8.3 `indicator-item` rule.
- `docs/agents/ui-guidelines.md:68-78` defines the additive UX audit markers: `data-ux-card` on the movie card root reports the `new` badge and card child containment; `data-cy="movie-new-badge"` is a stable baseline target. The banned DaisyUI control/modal class list does not include `badge` or `indicator`.
- `vitest.config.ts`: `plugins` contains only `vueJsx()` (`@vitejs/plugin-vue-jsx`); no Vue SFC plugin is registered. `package.json` lists `@vitejs/plugin-vue-jsx` but not `@vitejs/plugin-vue` as a direct dependency (`@vitejs/plugin-vue@6.1.2` appears only transitively in `pnpm-lock.yaml`). `test/component/*.spec.ts` import TSX primitives/components (for example `src/components/ui/Toggle.tsx`, `src/components/auth/Card.tsx`), `test/component/support/nuxt-stubs.ts` provides only `NuxtLinkStub`, and no existing component test imports a `.vue` SFC. There is no `movie/Card` component test.
- `test/e2e/README.md:141`: the baselines section says current debt is limited to `#359 (watch-list new badge)` and the four linked audit tickets, and that baseline records are removed when a linked fix lands. `scripts/check-e2e-results.mjs:93-94` fails when `baselines.stale` is non-empty.
- `test/unit/ux-baselines.spec.ts` validates baseline matching, duplicate/stale detection, and baseline shape; `test/e2e/ux/baselines.ts` is typed by `UxBaselineRecord`.
- Current baseline in the ticket worktree at `aafd5ca`: `pnpm test` passed 43 files / 321 tests. `docs/reports/verify-change-363-ux-audit-suite.report.json` records the v1.5.32 validation counts: `pnpm test` 43 files / 321 tests, `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `E2E_SKIP_BUILD=1 pnpm test:e2e` 44 passed / 0 skipped with UX report 60 entries / 474 checks / 0 failed / 0 stale baselines (summary 251 passed / 223 baselined / 278 matched baselines). `CHANGELOG.md:5` and tag `v1.5.32` record the release at `aafd5ca`.
- Worktree state: branch `feat/359-new-movie-badge-overflow` at `.worktrees/feat/359-new-movie-badge-overflow`, clean except plan/report docs from this ticket, `node_modules` installed, HEAD `ab54319` (one docs commit above main `aafd5ca`) containing the superseded plan and its reports. `docs/specs` and `docs/reports` contain no `#359` spec artifacts.

## Planning lenses

- **Lenses:** UI lens, triggered by the movie card template/class change in `src/components/movie/Card.vue` and the Playwright UX layout assertions for the badge.
- **Reused pieces:** `src/components/movie/Card.vue` feature card and its `data-ux-card` / `data-cy="movie-new-badge"` markers; Tailwind `relative`, `absolute`, `top-2`, `right-2`, `z-10` utilities and existing `badge badge-primary badge-lg` styling; existing `watch-list-viewer-hash` manifest entry and UX invariant suite (`test/e2e/ux/manifest.ts`, `test/e2e/ux/invariants.ts`); existing baseline and stale-baseline enforcement (`test/e2e/ux/baselines.ts`, `scripts/check-e2e-results.mjs`, `test/unit/ux-baselines.spec.ts`); existing README baseline guidance at `test/e2e/README.md:141`.
- **Missing shared pieces:** None. The badge is presentational and used only in `Card.vue`; no new primitive, shared component, or test harness piece is needed. Loading, empty, and error states are unchanged by this markup fix; badge presence/absence is controlled by existing `isNew` state.

## Slices

### Slice 1: Position the new badge inside the card corner and enforce it with the UX audit baseline removal

- **Value:** A newly added movie card shows the `new` badge fully inside its top-right corner with no horizontal page scroll on phones, and the UX audit suite keeps it that way.
- **Scope:** Update `src/components/movie/Card.vue` root and badge classes; delete the two `#359` baseline records from `test/e2e/ux/baselines.ts`; update the current-debt sentence in `test/e2e/README.md:141` to drop `#359 (watch-list new badge)` and keep the four linked audit tickets. No component test, Vitest config, or dependency change.
- **Behavior and failure paths:**
  - With `isNew: true`, the badge renders with text `new`, `data-cy="movie-new-badge"`, classes including `badge`, `badge-primary`, `badge-lg`, `absolute`, `top-2`, `right-2`, `z-10`, and without `indicator-item` or `transform-none`; the card root keeps `relative` and `data-ux-card` and drops `indicator`.
  - With `isNew: false`, no badge element renders.
  - Default slot content still renders inside the card; null poster still renders the card without an image.
  - On the `watch-list-viewer-hash` UX audit entry at all configured viewports, the badge is visible, stays within the card rectangle, document scroll width does not exceed viewport width, and no `container-bounds`/`page-overflow` violation targets the badge. With the baselines removed, any remaining badge violation fails as unbaselined; if a baseline record were left behind it would fail as stale.
  - If any card width/poster geometry changes from dropping `indicator`, or the badge still violates containment, stop and reassess before touching other pages.
- **Acceptance criteria:** `Card.vue` uses only `relative` on the root and `absolute top-2 right-2 z-10` on the badge; no `indicator`/`indicator-item`/`transform-none` remains in `Card.vue`; the two #359 baselines are gone and no other baseline records change; `test/e2e/README.md:141` no longer lists `#359 (watch-list new badge)` as current debt and still lists the four linked audit tickets; no component test or Vitest config change is added; `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass; `pnpm test:e2e` passes with the baselines removed and the UX report shows zero unbaselined, zero stale, and zero failed violations, specifically no badge violation on `watch-list-viewer-hash`.
- **Verification:** `pnpm test` (expect 43 files / 321 tests, unchanged because no test files are added), `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `pnpm test:e2e` (or the established `E2E_SKIP_BUILD=1 pnpm test:e2e` after a build); inspect `.e2e/ux-report.json` for `watch-list-viewer-hash` across 320x568, 360x640, 375x812, 375x667, 768x1024, 1024x768, 1099x800, 1280x800 and confirm zero failed/unbaselined/stale checks, that the two removed baseline ids no longer appear in `baselines.matched`, and that the remaining matched baselines are 276 records with no #359 issue records; confirm `test/unit/ux-baselines.spec.ts` and the simulated #359 invariant test still pass.
- **Docs updates:** Update the current-debt sentence in `test/e2e/README.md:141` to drop `#359 (watch-list new badge)` and keep the four linked audit tickets; record plan/spec/implementation/verification/release reports for #359 through the normal stage flow; no glossary or ADR edits; no changes to `docs/agents/ui-guidelines.md`, the audit report, or historical release docs. Ticket Manual QA covers dev/production spot checks at 320, 375, 768, and 1280px after release.
- **Depends on:** None.
- **Rollback or stop:** Revert the `Card.vue` class change, restore the two #359 baseline records, and restore the README current-debt sentence. Stop if removing `indicator` shifts card or poster geometry, if the badge still violates containment at any viewport, if any non-#359 baseline changes, or if the UX audit suite cannot run in the environment.

## Risks and stop points

- **Card layout regression from dropping `indicator`:** `.indicator` adds `display: inline-flex; width: max-content` to the card root. The card is a flex item sized by `basis-*`, so removing it should not change widths, but verify card/poster bounds on watch-list and event pages; if geometry shifts, keep the root class minimal or restore `indicator` while leaving the badge absolutely positioned inside the card. Do not change unrelated card layout classes.
- **Badge position choice:** `top-2 right-2` is an 8px inset. If review or manual QA finds it too far from the corner or overlapping card content, adjust the inset utilities within the card bounds; do not restore overhang.
- **Baseline/stale mismatch:** The UX audit report fails on stale baselines, so both #359 records must be deleted in the same change that fixes the badge; keep #371 baselines untouched. Verify the report has no stale baseline ids after the run.
- **Environment for e2e:** `pnpm test:e2e` needs the deterministic Playwright/Postgres test harness (Docker/testcontainers and installed Chromium). If the environment cannot run it, stop and report the blocker rather than claiming pass; do not reintroduce baselines.
- **No component-level class assertion:** Without a Vitest component test, a future accidental reintroduction of `indicator-item`/`transform-none` is caught only by the Playwright UX audit suite. That suite runs in CI and checks rendered geometry across all eight viewports, which is stronger than a class-name assertion; do not add a static source text test or change Vitest config within this ticket.
- **Other badge usage:** `src/pages/movies/what-to-watch.vue` uses DaisyUI `indicator-item` for a watched overlay; leave it unchanged to keep scope narrow and avoid unrelated layout changes.

## Open questions

None. Scope revision 1 reflects Chris's 2027-01-02 choice to drop the planned component test. Ticket Manual QA and the 24-hour production follow-up remain for the release stages.
