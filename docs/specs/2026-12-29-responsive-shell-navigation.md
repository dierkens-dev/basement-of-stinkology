---
title: Fix responsive app shell navigation and public header
status: superseded
date: 2026-12-29
---

# Fix responsive app shell navigation and public header

## Source

- Ticket: [#346 Fix responsive app shell navigation and public header](https://github.com/dierkens-dev/basement-of-stinkology/issues/346)
- Plan: `docs/plans/2026-12-29-responsive-shell-navigation.md` (status: active, approved 2026-12-29)
- Plan check: `docs/reports/challenge-artifact-plan-2026-12-29-responsive-shell-navigation-round-3.report.json` (pass/proceed, confidence 90)
- Audit: `docs/reports/responsive-design-audit-2026-12-27.md`
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode` definition is unchanged); no new glossary term; no ADR needed. `docs/adr/0001-google-sign-in-via-nextauth-oauth.md` is unrelated and unchanged.

## Change summary

Mechanical two-slice responsive shell fix from the approved plan:

1. Signed-in shell: move the desktop navigation and drawer breakpoint from `lg` to `xl`, reserve 80px verified content offset at `xl` while keeping 64px below `xl`, and replace the fixed drawer side's `mt-16` with `top-16 h-[calc(100dvh-4rem)]`.
2. Public header: make the header a Tailwind container query context and switch the brand between compact `px-2 text-base` and full `@sm:px-4 @sm:text-xl` styles at the 24rem header container threshold. Add Cypress coverage and a release-contract shell viewport check.

No API, database, schema, auth, email, dependency, or feature-flag changes. No changes outside these touchpoints.

## Code touchpoints

### `src/layouts/default.vue`

Current lines and exact changes:

- Line 66: `<div class="flex-none lg:hidden">` becomes `<div class="flex-none xl:hidden">`.
- Line 80: `<NuxtLink to="/" class="btn btn-ghost normal-case text-xl hidden lg:flex">` keeps its text and href; class becomes `btn btn-ghost normal-case text-xl hidden xl:flex`.
- Line 86: `<div class="hidden lg:flex">` becomes `<div class="hidden xl:flex">`.
- Line 182: `<div :class="user && !user.emailVerified ? 'pt-20' : 'pt-16'">` becomes `<div :class="user && !user.emailVerified ? 'pt-20' : 'pt-16 xl:pt-20'">`. Unverified accounts keep the existing `pt-20` warning-banner spacing; verified accounts reserve 64px below `xl` and 80px at `xl` and above.
- Line 232: `<div class="drawer-side lg:hidden mt-16">` becomes `<div class="drawer-side xl:hidden top-16 h-[calc(100dvh-4rem)]">`. Remove `mt-16`; do not change the drawer overlay, the `<ul class="menu p-4 w-80 min-h-full bg-base-200">`, or any drawer links and `data-cy` attributes.
- Leave the unverified warning markup, footer, desktop menu links, installed-mode `v-if="!installed"` conditions, dropdown links, sign-out URLs, and all other line content unchanged.

### `src/components/PublicHeader.vue`

- Line 16: `<header class="border-b border-base-300 bg-base-100" data-cy="public-header">` adds Tailwind's container utility: `<header class="@container border-b border-base-300 bg-base-100" data-cy="public-header">`.
- Line 70 to 75: `<NuxtLink to="/" class="btn btn-ghost normal-case text-xl" data-cy="public-brand" @click="closeMenu">Basement of Stinkology</NuxtLink>` changes the class to `btn btn-ghost normal-case px-2 text-base @sm:px-4 @sm:text-xl`. Keep the `to="/"`, full text `Basement of Stinkology`, `data-cy="public-brand"`, and `@click="closeMenu"` unchanged.
- Keep the public mobile `details` menu, desktop `navbar-end`, all `data-cy` values, installed-mode install links, and footer untouched.
- Fallback only if containment breaks the mobile dropdown placement or header layout: move `@container` off `<header>` and add a full-width wrapper with no horizontal padding and no width constraint immediately inside `<header>` around the existing `<div class="navbar container ...">`; the wrapper has the same inline width as the header, so keep the brand classes and 384px threshold unchanged. If a different wrapper is used, stop and return to planning rather than recalculating the threshold ad hoc.

### `cypress/e2e/public-shell.cy.ts`

Reuse the existing file helpers: `waitForHydration`, `triggerVisibilityRefresh`, `activeEventFixture`, and `editorSession`. Add a local `adminSession` fixture (`user: { id: "test-admin", email: "admin@example.com", name: "Admin", role: "ADMIN", emailVerified: true, avatar: null }`) for the drawer test so the Users menu item is present like the audited admin drawer. Add one local helper for the signed-in home test setup that accepts a session fixture, using the existing session-stub pattern: intercept `GET /api/events/active*` with `activeEventFixture`, intercept `GET /api/watch-lists/movies*` with `{ results: {} }`, visit `/`, wait for hydration, intercept `GET /api/auth/session*` with status 200 and the session fixture (`editorSession` by default), call `triggerVisibilityRefresh()`, wait for `@session` and `@activeEvent`, and assert `[data-cy="home-hub"]` is visible. Add three tests inside the existing `describe("Signed-out public shell and landing", ...)` block or a new `describe` in the same spec, using existing inline `cy.viewport(...)` style:

1. **Public header container brand fit and state**
2. **Signed-in shell nav mode and content offset**
3. **Signed-in drawer reachability on short viewports**

No changes to `cypress/e2e/install.cy.ts`, `faq.cy.ts`, or `home.cy.ts` are needed; run them for regression coverage.

### `docs/agents/release.md`

Under `- **Post-release checks and success signals:**` add one bullet after the existing landing/FAQ check:

`- Check shell responsiveness after deploy: the public header brand fits without horizontal scroll at 320 and 360px; the signed-in navbar at 1024 and 1280px does not cover content; the signed-in drawer reaches Sign Out at 360x640.`

Keep the existing bullets, follow-up window, and all other release contract text unchanged.

## Data and interface shapes

No API requests, database rows, schemas, types, props, emits, composables, or generated files change. The only new interface is CSS layout state:

- Signed-in viewport media breakpoint: Tailwind `xl` = 80rem (1280px). Below 1280px the signed-in shell shows the hamburger and drawer; at 1280px and above it shows the desktop brand and `navbar-end` menu.
- Signed-in vertical geometry: mobile/tablet navbar is 64px; below `xl`, verified content reserves 64px (`pt-16`), the drawer panel starts at `top-16` (64px) and has height `calc(100dvh - 4rem)`; at `xl`, verified content reserves 80px (`xl:pt-20`) for the 80px desktop navbar. Unverified accounts keep `pt-20` as today.
- Public header container query: Tailwind `@container` sets `container-type: inline-size` on the header (or its full-width fallback wrapper); Tailwind container variant `@sm` is 24rem (384px) of container inline size. Primary compact brand: `px-2` (8px horizontal padding) and `text-base` (16px font size); full brand: `px-4` (16px horizontal padding) and `text-xl` (20px font size). If the primary compact style still overflows at 320px, the next and final compact step is `px-2 text-sm` (14px font size); update the compact test expectation to 14px and record the fallback. If 14px still overflows at 320px, stop and return to planning rather than shrinking further or changing copy.
- Public brand text, href `/`, `data-cy="public-brand"`, and menu close behavior stay unchanged. All signed-in drawer links, desktop links, labels, active states, installed-mode hiding, and `data-cy` attributes stay unchanged.

## Test cases

1. **Public header container brand fit and state** (`cypress/e2e/public-shell.cy.ts`)
   - For compact viewports `320x568`, `360x640`, and `375x812`: set viewport, visit `/privacy`, and wait for hydration. In `cy.window()`, read `[data-cy="public-header"]` and `[data-cy="public-brand"]` bounding rects and `parseFloat(getComputedStyle(brand).fontSize)`. Assert header width is below 384px, computed brand font size is 16px (or 14px only if the recorded `text-sm` compact fallback was required at 320px and applied), `document.documentElement.scrollWidth <= window.innerWidth`, `brand.left >= 0`, and `brand.right <= window.innerWidth`. Open `[data-cy="public-nav-menu"]`, assert `[data-cy="public-mobile-menu"]` has `open`, assert its `ul` bounding rect is inside the viewport, then close it.
   - For full viewports `420x800`, `640x812`, and `1280x800`: set viewport, visit `/privacy`, wait for hydration, and assert measured header width is at least 384px, computed brand font size is 20px, `document.documentElement.scrollWidth <= window.innerWidth`, and the brand rect is inside the viewport. At 1280px also assert `[data-cy="public-nav-faq-desktop"]` is visible and `[data-cy="public-mobile-menu"]` is not visible.
   - Proves the applied CSS container query switches brand type at 384px measured header width and removes narrow phone overflow. Fails before implementation: at 320/360px `scrollWidth` is 368 and brand right edge is 368px, and at all widths brand computed font size is 20px instead of 16px on compact widths.

2. **Signed-in shell nav mode and content offset** (`cypress/e2e/public-shell.cy.ts`)
   - For viewports `1024x768`, `1100x800`, `1200x800`, and `1279x800`: establish the mocked signed-in home shell from the helper above, assert `[data-cy="main-nav-drawer"]` is visible and `[data-cy="nav-faq-desktop"]` is not visible, and in `cy.window()` assert the measured `[data-cy="home-hub"]` top is greater than or equal to the `.navbar` bottom (and document scroll width is at most viewport width).
   - For viewport `1280x800`: establish the mocked signed-in home shell, assert `[data-cy="main-nav-drawer"]` is not visible and `[data-cy="nav-faq-desktop"]` is visible, assert the `.navbar` height is at most 84px (single row), and assert `[data-cy="home-hub"]` top is at least navbar bottom. Click `summary` containing `Watch Lists` and assert the `Stinkfest 26` dropdown item is visible.
   - Proves the signed-in breakpoint switched to `xl`, the desktop row stays one row, and content is not covered at 1280px. Fails before implementation: at 1024 to 1279px the hamburger is hidden and desktop nav is visible; at 1024 to 1200px navbar height is 129px and covers 53px; at 1280px `home-hub` top is 76px while navbar bottom is 80px.

3. **Signed-in drawer reachability on short viewports** (`cypress/e2e/public-shell.cy.ts`)
   - For viewports `320x568`, `360x640`, `375x667`, and `375x812`: establish the mocked signed-in home shell with `adminSession` (so the Users item is present), click `[data-cy="main-nav-drawer"]`, and wait for `.drawer-side` to be visible. In `cy.window()`, assert the drawer side rect top is at least 0, its bottom is at most `window.innerHeight + 1`, and its top aligns under the 4rem header (64px). Set `.drawer-side.scrollTop = .drawer-side.scrollHeight`, wait for paint, then assert `[data-cy="sign-out-mobile"]` rect top is at least 0 and bottom is at most `window.innerHeight + 1` and its href starts with `/api/auth/signout?callbackUrl=`.
   - Proves the fixed drawer panel is trimmed to the viewport area below the header and Sign Out is reachable after scrolling. Fails before implementation because the panel extends below the viewport at every listed viewport: at 320x568 drawer bottom is 632px, at 360x640 it is 704px, and at 375x667 it is 731px. Sign Out also falls outside the viewport on the shorter screens; the audited long-email admin fixture measured it at 647 to 680px, while this test uses a shorter admin fixture and asserts against the actual viewport bounds.

4. **Regression coverage**
   - Existing `public-shell.cy.ts` tests must still pass (public menu open/close/no-JS, exact link sets, installed-mode hiding, SSR shell, active-event session transitions).
   - Existing `install.cy.ts`, `faq.cy.ts`, and `home.cy.ts` tests must still pass or skip only for their existing credential-gated cases. No existing test assertions or `data-cy` selectors are removed.

## Verification commands

Run inside the ticket worktree `.worktrees/fix-346-responsive-shell-nav-header` on branch `fix/346-responsive-shell-nav-header`:

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Expected: `pnpm test` passes the baseline 17 files and 108 tests; `pnpm typecheck`, `pnpm lint`, and `pnpm build` exit 0.

Start the built server on port 3101 from the worktree (use local env values if the build needs them):

```bash
PORT=3101 node .output/server/index.mjs
```

In a second shell run the built-server Cypress suite:

```bash
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/public-shell.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/install.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/faq.cy.ts
pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/home.cy.ts
```

Expected outcomes:

- `public-shell.cy.ts`: 20 passing (17 baseline + 3 new), 1 pending existing token-gated test, 0 failing.
- `install.cy.ts`: 19 passing, 0 failing.
- `faq.cy.ts`: 10 passing, 1 pending existing token-gated test, 0 failing.
- `home.cy.ts`: no failures; admin-credential-gated tests may skip when admin credentials are unavailable, matching the existing `requireAdmin` behavior.

Manual QA after the automated pass: check representative public pages (`/`, `/faq`, `/privacy`, `/install`, `/sign-in`, `/missing-public-shell-test`) at 320, 360, 375, 384 with a scrollbar-visible browser, 420, 640, and 1280px for no horizontal scroll and compact/full brand state; check signed-in pages at 1024, 1100, 1200, 1279, and 1280px for no covered content and single-row desktop nav; open the signed-in drawer at 320x568, 360x640, 375x667, and 375x812 and scroll to Sign Out; check the public mobile menu still opens and closes at 320 and 375px.

## Docs and generated updates

- Update `docs/agents/release.md` with the exact shell responsiveness bullet specified above.
- No generated files, migrations, release notes, glossary, or ADR updates.
- Keep audit evidence `docs/reports/responsive-design-audit-2026-12-27.md`, plan, challenge reports, and write reports in the worktree docs as evidence; do not modify the active plan body.

## Rollback and stop points

- Roll back Slice 1 by reverting the five class changes in `src/layouts/default.vue` and the two signed-in tests in `cypress/e2e/public-shell.cy.ts`. Roll back Slice 2 by reverting `@container` and brand classes in `src/components/PublicHeader.vue`, the public header test, and the `docs/agents/release.md` bullet. No database or API rollback exists.
- Stop and return to planning if the 1280px desktop row wraps or content remains covered after `pt-16 xl:pt-20`; if Tailwind fails to emit the container query or computed brand font size does not switch at the measured 384px header width; if `@container` on the header breaks mobile dropdown position and the full-width no-padding wrapper fallback also fails; if the full wordmark still overflows at 320px after the primary `px-2 text-base` compact style and the next compact step `px-2 text-sm`; or if existing public/install/FAQ/home tests fail for unrelated reasons.
- Do not widen scope to #347 movie search, auth cards, floating action buttons, poster grids, or other audit findings.

## Open gaps

None. All behavior and layout choices are settled by the approved plan.
