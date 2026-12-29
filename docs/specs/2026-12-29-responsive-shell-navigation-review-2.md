---
title: Fix responsive app shell navigation and public header
status: active
date: 2026-12-29
Supersedes: docs/specs/2026-12-29-responsive-shell-navigation-review-1.md
---

# Fix responsive app shell navigation and public header

## Source

- Ticket: [#346 Fix responsive app shell navigation and public header](https://github.com/dierkens-dev/basement-of-stinkology/issues/346)
- Plan: `docs/plans/2026-12-29-responsive-shell-navigation.md` (status: active, approved 2026-12-29)
- Plan check: `docs/reports/challenge-artifact-plan-2026-12-29-responsive-shell-navigation-round-3.report.json` (pass/proceed, confidence 90)
- Superseded spec 1: `docs/specs/2026-12-29-responsive-shell-navigation.md`
- Superseded spec 2: `docs/specs/2026-12-29-responsive-shell-navigation-review-1.md`
- Review finding source round 1: `docs/reports/review-change-346-responsive-shell-navigation-round-1.report.json` (partial/revise, confidence 86; findings S1, T1, T2, T3, T4, T5 accepted fix)
- Review finding source round 2: `docs/reports/review-change-346-responsive-shell-navigation-round-2.report.json` (partial/revise, confidence 88; accepted finding B1 merged from duplicate T6, severity low, disposition fix)
- Audit: `docs/reports/responsive-design-audit-2026-12-27.md`
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode` unchanged); no new glossary term; no ADR needed.

## Change summary

Review-fix revision 2 of the approved two-slice responsive shell fix. Source and non-test changes are unchanged from review-fix revision 1. This revision only tightens Cypress drawer assertions per review round 2 finding B1 (merged duplicate T6):

- In the signed-in nav-mode test at 1024/1100/1200/1279px, wait for `.drawer-side` visible with computed opacity near `1` and assert the translated child `ul` panel left edge rounds to `0` and its rect stays inside `document.documentElement.clientWidth`; then assert `sign-out-mobile` and `refresh-movie-json-mobile` are visible and inside viewport bounds (scroll the drawer to its end first if content exceeds the panel height) before closing.
- In the signed-in short-viewport drawer test, check the translated child `ul` left edge is `0` and its rect fits `clientWidth` instead of only checking `.drawer-side` left (which is always 0); keep the existing opacity/overflow/scrollHeight/horizontal/viewport-bottom/Sign Out assertions.

No new product behavior, code, API, database, schema, auth, dependency, or release-doc changes. Existing S1 and T1-T5 fixes from review-fix revision 1 remain in place.

## Code touchpoints

### `src/layouts/default.vue`

No source changes in this revision. Review-fix revision 1 is already present at HEAD `808d7e5238b1c7ad2e7c684cc5fcb846d29c7437`: hamburger `xl:hidden` at line 66, signed-in brand `hidden xl:flex` with `data-cy="signed-in-brand"` at lines 78 to 83, desktop menu `hidden xl:flex` at line 87, verified spacing `pt-16 xl:pt-20` at line 183, drawer side `xl:hidden top-16 h-[calc(100dvh-4rem)]` at line 233, and drawer admin `<li v-if="isAdmin(user)">` with `data-cy="refresh-movie-json-mobile"` button at lines 295 to 304. Keep the desktop admin button and `refresh()` unchanged. Do not add or modify source code in this review-2 revision.

### `src/components/PublicHeader.vue`

Unchanged from the approved spec: `@container` on the header at line 17 (header element lines 16 to 19), and brand classes `btn btn-ghost normal-case px-2 text-base @sm:px-4 @sm:text-xl` on line 75 (link lines 73 to 79). Full wordmark, href `/`, `data-cy="public-brand"`, and close-menu behavior stay unchanged; no wrapper fallback was needed in implementation.

### `cypress/e2e/public-shell.cy.ts`

Keep the local `adminSession` fixture and `visitSignedInHome` helper. Update the three new responsive tests only:

1. **Public header container brand fit and state** (T3, T4)
   - Compact viewports `320x568`, `360x640`, `375x812`: for each route in `["/", "/faq", "/privacy", "/install", "/sign-in", "/missing-public-shell-test"]`, set viewport, visit route (`failOnStatusCode: false` for the 404 route), wait for hydration/header visible. In `cy.window()`, assert measured header width `< 384`, computed brand font-size `16px`, `document.documentElement.scrollWidth <= document.documentElement.clientWidth`, `brand.left >= 0`, and `brand.right <= document.documentElement.clientWidth`. Then visit `/privacy` at that viewport, open `[data-cy="public-nav-menu"]`, assert `[data-cy="public-mobile-menu"]` has `open`, and assert its `ul` rect `left >= 0`, `right <= document.documentElement.clientWidth`, and `bottom <= window.innerHeight`; close the menu.
   - Full viewports `420x800`, `640x812`, `1280x800`: visit `/privacy`, wait hydration, assert measured header width `>= 384`, computed brand font-size `20px`, `document.documentElement.scrollWidth <= document.documentElement.clientWidth`, and brand rect inside `clientWidth`. At 1280px assert `[data-cy="public-nav-faq-desktop"]` visible and `[data-cy="public-mobile-menu"]` not visible; below 1024px assert `[data-cy="public-nav-menu"]` visible.

2. **Signed-in shell nav mode and content offset** (S1, T1, T2, T3)
   - Establish the mocked signed-in home shell with `adminSession` so the admin drawer action and Users link are present.
   - For viewports `1024x768`, `1100x800`, `1200x800`, and `1279x800`: assert `[data-cy="main-nav-drawer"]` visible, `[data-cy="nav-faq-desktop"]` not visible, and `[data-cy="signed-in-brand"]` not visible; assert `hub.top >= navbar.bottom` and `documentElement.scrollWidth <= documentElement.clientWidth`. Click `[data-cy="main-nav-drawer"]`, then use a single retrying `.should` callback on `.drawer-side` that asserts computed `visibility === "visible"`, `parseFloat(computed opacity) === 1`, and the child `.drawer-side > ul` rounded `left === 0` with rect `left >= 0`, `right <= documentElement.clientWidth`; this retries until both opacity and translate transitions finish. Only after that callback resolves, set `.drawer-side.scrollTop = .drawer-side.scrollHeight`, assert `[data-cy="sign-out-mobile"]` and `[data-cy="refresh-movie-json-mobile"]` are visible, have rects inside `0..clientWidth` horizontally and `0..window.innerHeight` vertically, assert sign-out href starts `/api/auth/signout?callbackUrl=` and Refresh Movie Json text contains `Refresh Movie Json`, then click `[data-cy="main-nav-drawer"]` to close and assert `.drawer-side` not visible.
   - At `1280x800`: assert `[data-cy="main-nav-drawer"]` not visible, `.drawer-side` not visible, `[data-cy="signed-in-brand"]` visible, `[data-cy="nav-faq-desktop"]` visible, navbar height `<= 84px`, and `hub.top >= navbar.bottom`; click `summary` containing `Watch Lists` and assert the `Stinkfest 26` dropdown item visible.

3. **Signed-in drawer reachability on short viewports** (T3, T5, B1)
   - Establish the mocked signed-in home shell with `adminSession`.
   - For viewports `320x568`, `360x640`, `375x667`, and `375x812`: click `[data-cy="main-nav-drawer"]`; use a single retrying `.should` callback on `.drawer-side` that asserts computed `visibility === "visible"`, `parseFloat(computed opacity) === 1`, child `.drawer-side > ul` rounded `left === 0`, and child rect `left >= 0`, `right <= documentElement.clientWidth`; this waits for both opacity and translate transitions to finish before any non-retrying geometry checks. Then in `cy.window()` assert drawer side `top` rounds to `64`, `bottom` rounds to `window.innerHeight`, `left >= 0`, `right <= document.documentElement.clientWidth`, computed `overflowY` is `auto` or `scroll`, child `.drawer-side > ul` rect remains inside `clientWidth`, and scrollHeight relation (strictly greater than clientHeight on heights `<= 667`, at least clientHeight on taller). Set `scrollTop = scrollHeight`, then assert `[data-cy="sign-out-mobile"]` rect `top >= 0`, `bottom <= window.innerHeight`, `left >= 0`, `right <= document.documentElement.clientWidth`, and href starts `/api/auth/signout?callbackUrl=`. Close the drawer and assert `.drawer-side` not visible.

4. **Regression coverage**
   - Existing public-shell, install, FAQ, and home tests must still pass/skip as before. No existing selectors are removed.

### `docs/agents/release.md`

Keep the approved post-release shell responsiveness bullet unchanged.

## Data and interface shapes

No API, DB, types, props, emits, composables, or generated files change. New test selectors: `data-cy="signed-in-brand"` on the signed-in brand link and `data-cy="refresh-movie-json-mobile"` on the drawer admin button. Horizontal overflow and edge checks use `document.documentElement.clientWidth`; vertical viewport checks use `window.innerHeight`. Drawer admin action calls existing `refresh()` behavior unchanged.

## Test cases

1. **Public header container brand fit and state** (see test 1 above): six public routes at compact widths 320/360/375 all fit `clientWidth` with 16px brand text; menu fits; full widths 420/640/1280 use 20px brand text and fit; desktop nav at 1280px. Before implementation and before fixes, compact assertions fail at 320/360 because brand is 20px and page scrollWidth is 368px; broader route coverage catches route-specific overflow (T4).
2. **Signed-in shell nav mode and content offset** (see test 2 above): 1024/1100/1200/1279 use drawer mode with working drawer, admin action, no signed-in brand, no content overlap; 1280 uses single-row desktop nav with signed-in brand and Watch Lists. Fails before implementation at 1024 because hamburger hidden/desktop menu shown; fails on regressions where drawer panel is missing (T1), brand is wrong visibility (T2), admin refresh action missing in drawer (S1), overflow uses innerWidth (T3), or the translated drawer child remains offscreen/low opacity despite `.drawer-side` visibility (B1).
3. **Signed-in drawer reachability on short viewports** (see test 3 above): panel spans 64px to viewport bottom, user-scrollable overflow, translated child `ul` left edge 0 and within clientWidth, Sign Out reachable inside horizontal/vertical bounds. Fails before implementation because drawer bottom is 632px/704px/731px at 320/360/375x667; fails on hidden overflow, offscreen translated drawer child, or clipped sign-out (T5/B1).
4. **Regression coverage**: existing public-shell/install/faq/home suites pass or skip as before.

## Verification commands

Run inside `.worktrees/fix-346-responsive-shell-nav-header`:

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
AUTH_ORIGIN=http://localhost:3101/api/auth PORT=3101 node --env-file=.env .output/server/index.mjs
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/public-shell.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/install.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/faq.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/home.cy.ts
```

Expected: unit 17 files/108 tests pass; typecheck/lint/build exit 0; public-shell 20 passing, 1 pending existing token-gated, 0 failing; install 19 passing; faq 10 passing, 1 pending; home 15 admin-gated pending, 0 failing. Manual QA remains the same as original spec plus checking admin `Refresh Movie Json` is visible and clickable in the drawer at 1024 and 1279px.

## Docs and generated updates

Same as original spec: `docs/agents/release.md` shell responsiveness bullet only. Keep review report and this revision in `docs/reports`/`docs/specs` for evidence. No generated or migration updates.

## Rollback and stop points

This revision is test-only: revert the tightened assertion callbacks in `cypress/e2e/public-shell.cy.ts` to return to review-fix revision 1 behavior. Previous partitions remain available: revert the drawer admin button plus its test assertions (S1/T1/T2 tests), or revert test-only hardening sections (T3/T4/T5); full rollback uses original spec rollback (revert five classes in `src/layouts/default.vue`, `@container`/brand classes in `PublicHeader.vue`, public-shell tests, release doc bullet, remove `data-cy="signed-in-brand"`, and remove drawer `Refresh Movie Json` button `data-cy="refresh-movie-json-mobile"`). Stop if the retrying opacity === 1 plus child `ul` left === 0 assertion cannot settle with Chromium/DaisyUI transitions, if drawer child `ul` width does not fit `clientWidth` at 320px, or if existing checks regress.

## Open gaps

None. Finding B1 (merged T6) maps mechanically to test assertion updates within approved plan scope.
