---
title: Fix responsive app shell navigation and public header
status: active
date: 2026-12-29
---

# Fix responsive app shell navigation and public header

## Ticket

[Issue #346](https://github.com/dierkens-dev/basement-of-stinkology/issues/346): Fix responsive app shell navigation and public header.

- **Problem:** The 2026-12-27 responsive audit measured three defects in the shared shell. The signed-in desktop navbar wraps and covers page content at 1024 to 1200px and overlaps by 4px at 1279/1280px. The signed-in mobile drawer is fixed with `mt-16` and full `100dvh` height, so its bottom items including Sign Out fall below short phone viewports even after scrolling. The public header brand is 300px wide and overflows viewports narrower than 368px, causing horizontal page scroll at 320 and 360px.
- **Intended outcome:** Public and signed-in headers stay inside the viewport, signed-in content is never covered by the fixed navbar, and every drawer item is reachable on short phones. Existing links, labels, installed-mode hiding, and menu behavior stay unchanged. Component-local layout starts moving to container queries where the component owns the available width, while viewport-level chrome keeps media queries.
- **Done criteria:** Public pages have no horizontal overflow and the brand fits at 320x568, 360x640, and 375x812. The public brand uses the compact style below the 384px header-width threshold and the full style at or above it, with menu behavior unchanged; tests verify compact at 320/360/375px and full at 420px and wider so classic scrollbar widths cannot blur the boundary. Signed-in pages use the drawer below 1280px and the single-row desktop navbar at 1280px and above, with first content top at or below navbar bottom at 1024, 1100, 1200, 1279, and 1280px. Sign Out is visible within the viewport after scrolling to the drawer end at 320x568, 360x640, 375x667, and 375x812. Cypress coverage verifies these bounds, and existing public-shell, install, FAQ, and home checks still pass.
- **Worktree:** Branch `fix/346-responsive-shell-nav-header` at `.worktrees/fix-346-responsive-shell-nav-header`, based on main `a870c27e747b74dffc899f950bf18863e3e526c8`.

## Scope and non-goals

**In scope:**

- Change the signed-in layout breakpoint for the desktop navbar and drawer from `lg` (1024px) to `xl` (1280px).
- Correct the signed-in fixed header content spacing so verified pages reserve the actual navbar height at desktop widths while keeping mobile/tablet spacing aligned.
- Correct the signed-in drawer panel position and height so it fits under the 4rem mobile header and scrolls to its last item on short viewports.
- Make the public header a container query context and size the brand from the header's own width, keeping the compact style below the chosen container threshold and the existing full style at or above it.
- Add Cypress coverage for public header fit and computed brand state, signed-in navbar breakpoint and overlap, and drawer reachability. Update the release contract post-release checks with a small shell viewport smoke check.

**Non-goals:**

- No API, server route, database, schema, auth, email, dependency, or feature-flag changes.
- No changes to the movie search modals in #347, auth cards/forms, floating action buttons, event stats, touch-target sizes, or poster layout.
- No removal or renaming of navigation links, labels, or `data-cy` attributes. No change to installed-mode install-link hiding, unverified-email warning behavior, or mobile public menu details behavior.
- No wholesale rewrite of existing `sm:`/`md:`/`lg:` component breakpoints in movie cards, modals, or page grids. Those move to container queries when each component is touched, with the convention recorded here.
- No new shared navigation component, composable, or design token.

## Behavior and systems model

**Actors:** Signed-out visitors on public pages and signed-in viewers, editors, and admins on app pages, across phone, tablet, small laptop, and desktop widths.

**Responsive convention:**

- Viewport media queries stay for page chrome and environment queries: the signed-in desktop-versus-drawer navigation switch, fixed layer geometry using `dvh`, and media features such as reduced motion or installed display mode. These depend on the viewport by definition.
- Container queries are used when a component owns the space it lays out in. The public header is the first case in this ticket because the brand should react to the header width it actually receives, including scrollbars or future embedding, not to a global viewport threshold. Reusable cards and modal internals move to the same pattern when they are changed.
- Intrinsic layout (`flex-wrap`, `min-w-0`, `minmax()`, `clamp()`) stays the first tool for avoiding overflow. Queries change layout states; they do not replace flex sizing fixes.

**Signed-in shell:**

- Below 1280px, the signed-in shell shows the hamburger menu at the left of a 4rem fixed navbar and hides the desktop brand and link row. The drawer opens from the left, starts below the navbar at 64px, and fills the remaining viewport height with `calc(100dvh - 4rem)`. Its existing internal scroll reaches Events, What to Watch, FAQ, Add to Home Screen when not installed, Watch Lists for editors, Profile, Users for admins, and Sign Out.
- At 1280px and above, the signed-in shell shows the full brand, Watch Lists dropdown for editors, What to Watch, Events, FAQ, Add to Home Screen when not installed, and avatar dropdown. The desktop navbar is one row, its natural height is 80px, and verified page content reserves 80px top padding so the first card or heading starts below the navbar with the same 12px visual gap seen on mobile. Unverified accounts keep the existing warning banner and top spacing behavior.
- Resizing across the 1280px boundary switches cleanly between drawer and desktop navigation. No page position changes or link loss occur because both navigation sets already exist in the layout.
- Existing active states, menu overlay click behavior, sign-out URLs, dropdown links, and installed-mode link hiding are unchanged.

**Public header:**

- The public header is a container context (`@container`) measured on its own inline size, not raw viewport width. Below 24rem (384px) of header width, the header uses a compact brand button with smaller type and horizontal padding. At 24rem and above, the brand uses the current `text-xl` type and normal button padding. The 24rem threshold gives the full brand 16px of right breathing room at the switch point and keeps the full wordmark visible at every width; at 375px the header uses the compact style even though the full size barely fits, leaving safety room for scrollbar width and font differences. A classic vertical scrollbar can make a 384px viewport yield a header narrower than 384px, so tests check compact at 375px and full at 420px where the header stays above the threshold even with a scrollbar.
- At 320px and 360px the brand fits inside the header without pushing document width beyond the viewport. The native `details` mobile menu still opens and closes, closes on link click and route change, and fits at narrow widths. Its dropdown remains correctly positioned while the header is a container context.
- From 640px up, the public header keeps the existing full brand treatment and desktop navigation appears at the existing `lg` breakpoint.
- No loading, empty, or error states change; these components render static navigation from existing session, active-event, and installed-mode state.

## Approach and tradeoffs

**Chosen approach:**

1. Move the signed-in desktop navigation breakpoint to `xl` in `src/layouts/default.vue`. This makes 1024 to 1279px widths use the existing drawer pattern instead of trying to fit seven items and a long brand into one bar. The desktop row was measured as fitting at 1279px and 1280px once it is the only visible mode; moving the breakpoint removes the wrap and cover problem at 1024 to 1200px without hiding or reformatting any links.
2. Keep the fixed navbar and reserve the actual navbar height by breakpoint: verified content uses `pt-16 xl:pt-20` instead of `pt-16`. Below `xl` the hamburger navbar is 64px, and at `xl` the full desktop navbar is 80px. This is a small template class change and avoids changing the desktop menu padding or dropdown alignment.
3. Replace the drawer side's `mt-16` trick with an explicit `top-16` and `h-[calc(100dvh-4rem)]`. DaisyUI's drawer side is fixed with `top: 0` and `height: 100dvh`; the old top margin shifted it down 64px without trimming its height, putting the bottom 64px off-screen. Trimming the height to the space under the navbar keeps the navbar visible and makes the panel's scroll end reachable.
4. Make the public header a container query context with Tailwind 4's built-in `@container` utility and switch the brand between compact and full styles at the container's 24rem (`@sm`) threshold. This sizes the brand from the header's own width instead of a viewport `sm:` breakpoint, so scrollbars and future header containers behave correctly. The compact style uses `text-base` with `px-2`; the full style uses `text-xl` with `px-4`. The full wordmark stays intact.
5. Record the responsive convention in the plan and release-doc smoke check: viewport media queries for page chrome and media features, container queries for components that own their width, intrinsic flex/grid layout before either. The signed-in shell breakpoint stays a media query because the fixed page chrome depends on viewport width and viewport-height drawer geometry, not on a component's slot width.

**Tradeoffs and risks:**

- Users at 1024 to 1279px (iPad landscape and small laptops) lose the one-row desktop links and use the hamburger drawer instead. This was chosen by the human on 2026-12-29 because it is simpler and more robust than collapsing individual links.
- The brand remains recognizable but is smaller below the 24rem header width, and the 375px phone now gets compact type instead of the barely fitting full size. The full wordmark and link label stay unchanged. This was chosen by the human on 2026-12-29 over shortening the wordmark.
- `container-type: inline-size` creates a containment context on the public header. DaisyUI's `.dropdown` is already `position: relative`, but the implementation must verify the mobile menu and desktop dropdown layout after adding containment. If containment affects anything in the header, move `@container` to a full-width wrapper inside the header that has no horizontal padding or width constraint, so the wrapper measures the same inline width as the header and the 384px brand threshold math does not change. Do not put the container on a padded or width-constrained inner block such as the `.navbar` padding box or `.navbar-start` (which is 50% wide in DaisyUI) without recalculating and retesting the threshold.
- The desktop navbar height remains 80px because of the existing menu padding. If future navigation items wrap at 1280px, the page offset would not automatically grow; adding links should include the same Cypress bounds check. This is a bounded risk for the current link set.
- The drawer uses `100dvh`, which matches the existing DaisyUI drawer implementation and current supported browsers. Older browsers without `dvh` support would fall back to the existing layout behavior.
- Tailwind 4 container query variants add no dependency, but the built CSS must include the container query rule and Cypress should assert computed brand font size at both sides of the threshold, not just that classes exist.

## Decisions

- **Human decision, 2026-12-29:** Signed-in desktop navigation starts at `xl` (1280px); 1024 to 1279px uses the drawer.
- **Human decision, 2026-12-29:** Public header keeps the full wordmark at narrow widths and reduces type size and horizontal padding below the compact threshold.
- **Human direction, 2026-12-29:** Work toward the long-run responsive approach: use container queries for component-owned layout, keep viewport media queries for page chrome and environment features, and prefer intrinsic layout for overflow.
- **Agent decision:** Keep the fixed signed-in navbar and adjust content top padding by breakpoint (`pt-16 xl:pt-20`) instead of changing menu padding, so existing dropdown geometry and visual spacing stay intact. Keep this breakpoint as a viewport media query because it switches page navigation chrome and the fixed drawer geometry, not a nested component.
- **Agent decision:** Trim the fixed drawer side to `top-16 h-[calc(100dvh-4rem)]` instead of adding bottom padding or changing drawer markup.
- **Agent decision:** Use the Tailwind container query threshold of 24rem (384px header width) for the public brand. At 384px the full 300px brand plus menu and left offset ends at x=368, leaving 16px right breathing room; below it the compact `text-base` and `px-2` style applies. This uses Tailwind's built-in `@container` and `@sm:` variants with no plugin.
- **Agent decision:** Add regression assertions in the existing Cypress shell spec instead of a new shared testing utility. The audit and issue evidence are recorded in `docs/reports/responsive-design-audit-2026-12-27.md`.
- **Glossary and ADR:** No new domain term resolves, and no decision is hard to reverse or surprising enough to need an ADR. Existing `Installed mode` glossary definition stays unchanged.

## Rejected alternatives

- **Keep the desktop navbar at 1024px and compact it:** Would preserve desktop links on iPad landscape, but requires deciding which labels or brand text to hide and can wrap again when links change. Rejected by the human in favor of the drawer below 1280px.
- **Shorten the public brand below the threshold:** Frees more header room, but changes visible copy and tests. Rejected by the human in favor of smaller type with the full wordmark.
- **Keep the public brand on a viewport `sm:` media query:** Simpler at first, but couples brand spacing to the viewport rather than the header's available width and ignores scrollbar or embedded header width changes. Rejected in favor of the container query.
- **Use a container query for the signed-in navbar breakpoint:** The shell is fixed viewport chrome and the drawer geometry uses viewport height, so a container query would add a wrapper and produce the same decision. Rejected; keep the viewport media query and reserve container queries for component-owned layout.
- **Allow the signed-in navbar to wrap and measure its height dynamically:** Avoids hiding desktop links, but leaves a two-row navbar at 1024 to 1200px and adds a resize observer for a layout that still looks crowded. Rejected.
- **Sticky/in-flow navbar replacing the fixed header:** Would remove manual top padding, but changes stacking relative to the DaisyUI drawer and risks larger navigation regressions. Rejected for this targeted fix.
- **Reduce desktop menu vertical padding to force a 64px navbar:** Could normalize the height, but affects menu spacing and dropdown alignment. Rejected in favor of the responsive content padding.

## Repo facts

- `src/layouts/default.vue:61-64` wraps signed-in pages in DaisyUI `drawer` with a fixed `navbar`. The hamburger wrapper uses `lg:hidden` (`:66`), the brand uses `hidden lg:flex` (`:80`), the desktop menu wrapper uses `hidden lg:flex` (`:86`), the desktop menu is `ul.menu.menu-horizontal` (`:87`), verified content spacing is `pt-16` (`:182`), and the drawer side uses `lg:hidden mt-16` (`:232`).
- `src/components/PublicHeader.vue:16-20` renders the public `navbar` and `navbar-start`; the brand at `:70-75` uses `btn btn-ghost normal-case text-xl` with no responsive size or padding override. The public mobile menu details uses `lg:hidden` (`:21`) and the desktop nav uses `hidden lg:flex` (`:79`). No container query context exists on the header yet.
- `package.json` declares `tailwindcss: ^4.3.5` and `pnpm-lock.yaml` resolves Tailwind 4.3.5. That package implements the `@container` utility (`container-type: inline-size`) and container query variants, and its default theme defines `--container-3xs` 16rem through `--container-sm: 24rem` and `--container-md` 28rem. The worktree has no `node_modules` until `pnpm install`, so dependency CSS was read from the matching 4.3.5 package source. `nuxt.config.ts` loads `@tailwindcss/vite` through `vite.plugins` and `src/assets/css/main.css` holds the project `.btn` overrides (`:134-139`: `--size: 3rem`, uppercase text). `package.json` declares `daisyui: ^5.8.3` and `pnpm-lock.yaml` resolves 5.8.3; its `.dropdown` uses `position: relative`, so the mobile details dropdown is positioned inside the header.
- Existing Cypress coverage already verifies public shell exact links, mobile menu open/close at 375px, no-JS details behavior, installed-mode hiding, and desktop nav links: `cypress/e2e/public-shell.cy.ts:218-520`, `:633-760`; signed-in install link visibility: `cypress/e2e/install.cy.ts:589-640`; FAQ shell links: `cypress/e2e/faq.cy.ts`.
- Cypress session stub pattern is in `cypress/e2e/public-shell.cy.ts:633-760`: intercept `/api/auth/session*`, call `triggerVisibilityRefresh()`, then assert signed-in shell markers. Viewports are set with inline `cy.viewport(...)` calls in the spec rather than a separate helper.
- Audit measurements on production v1.5.24 (main `a870c27`) are in `docs/reports/responsive-design-audit-2026-12-27.md`: navbar heights and overlap at 1024/1100/1200/1279/1280; drawer bounds at 320x568, 360x640, 375x667, 375x812; public brand right edge at 320/360/375.
- Baseline from `docs/reports/verify-change-308-help-faq.report.json` (captured at reviewed head `67e7203db45fee547cdc7ab6465384be7914f002`, whose source content matches main `a870c27` apart from later docs/reports/releases files): `pnpm test` passed 17 files and 108 tests, `pnpm typecheck`, `pnpm lint`, and `pnpm build` passed; built-server Cypress runs passed public-shell 17 passing plus 1 pending, install 19 passing, FAQ 10 passing plus 1 pending. Worktree has no `node_modules` until implementation runs `pnpm install`.

## Planning lenses

- **Lenses:** UI lens, triggered by changes to `src/layouts/default.vue` and `src/components/PublicHeader.vue` layout classes, container context, and responsive visual states.
- **Reused pieces:** `src/layouts/default.vue` existing DaisyUI drawer, fixed navbar, mobile drawer menu, desktop menu, and `data-cy` hooks; `src/components/PublicHeader.vue` existing `details` mobile menu, brand link, and `data-cy` hooks; Tailwind 4 built-in `@container` and `@sm` container query variants plus existing `.btn` styles in `src/assets/css/main.css`; `cypress/e2e/public-shell.cy.ts` existing session-stub and visibility-refresh helpers. Extend these in place, no new shared component.
- **Missing shared pieces:** None. No new component, composable, or token is needed.

## Slices

### Slice 1: Signed-in navbar breakpoint, content offset, and drawer reachability

- **Value:** Signed-in members on tablets, small laptops, and short phones can use the navigation without clipped links or covered page headings.
- **Scope:** `src/layouts/default.vue` only: switch signed-in desktop/drawer breakpoints from `lg` to `xl` at the hamburger wrapper, desktop brand, desktop menu wrapper, and drawer side; change verified content top padding to reserve 4rem below `xl` and 80px at `xl`; change drawer side from `mt-16` to `top-16 h-[calc(100dvh-4rem)]`. Add Cypress cases in `cypress/e2e/public-shell.cy.ts` using the existing session stub to cover 1024/1100/1200/1279 drawer mode, 1280 desktop single-row mode with no content overlap, and drawer Sign Out reachability at 320x568, 360x640, 375x667, and 375x812. Keep the viewport media query for this shell breakpoint.
- **Behavior and failure paths:** At widths below 1280 the hamburger remains visible and the desktop menu is hidden. At 1280 and above the desktop menu is visible and its navbar bottom is at or above the first content top. At short heights the drawer panel bottom stays at or above viewport bottom after opening and scrolling to the end; Sign Out is visible. Existing dropdown links and installed-mode hiding still work. If a Cypress layout assertion fails at a new width, adjust the breakpoint offset or drawer height rather than leaving an untested viewport.
- **Acceptance criteria:** New Cypress assertions pass for all listed viewports; navbar height/overlap and drawer bounds meet the audit targets; existing public-shell, install, FAQ, and home Cypress tests remain green; no markup links or `data-cy` attributes are removed.
- **Verification:** In the worktree run `pnpm install`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, start the built server on port 3101, then `pnpm exec cypress run --config baseUrl=http://localhost:3101 --spec cypress/e2e/public-shell.cy.ts`, plus `cypress/e2e/install.cy.ts`, `cypress/e2e/faq.cy.ts`, and `cypress/e2e/home.cy.ts`. Manual QA checks at the audit widths.
- **Docs updates:** None in this slice.
- **Depends on:** None.
- **Rollback or stop:** Revert `src/layouts/default.vue` and Slice 1 Cypress assertions to restore the prior `lg` breakpoint and drawer offset. Stop if a 1280px desktop row still wraps with current links or if drawer links cannot all be reached without changing markup.

### Slice 2: Public header brand container query and narrow-width fit

- **Value:** Public pages no longer scroll horizontally or clip the wordmark on 320px and 360px phones, and the brand responds to the header's actual width instead of a viewport guess.
- **Scope:** `src/components/PublicHeader.vue`: add Tailwind's `@container` to the header so it becomes an inline-size query container; change the brand link from fixed `text-xl` to compact `px-2 text-base` styles and full `@sm:px-4 @sm:text-xl` styles at the 24rem container threshold. Keep the full wordmark and existing href/label. Add Cypress assertions in `cypress/e2e/public-shell.cy.ts` at 320x568, 360x640, 375x812, 420x800, and 640x812 checking `document.documentElement.scrollWidth <= window.innerWidth`, brand right edge inside the viewport, compact computed brand font size below 384px measured header width, full computed brand font size above 384px measured header width, and mobile menu still opens and fits. Use measured header width in the assertion, not just viewport width, because classic scrollbars can narrow the header. Update `docs/agents/release.md` post-release checks with a short shell viewport check for public brand fit and signed-in navbar/drawer bounds.
- **Behavior and failure paths:** At 320, 360, and 375px the brand uses compact type and stays fully visible with no horizontal document scroll. At 420px and above the brand uses full type and fits with right margin at any realistic scrollbar width; at 640px and above desktop nav appearance is unchanged. The public mobile menu opens within the viewport and closes on link or brand click, including while the header has inline-size containment. If containment changes dropdown placement, move `@container` to a full-width wrapper inside the header with no horizontal padding or width constraint and retest; if the container stays on `.navbar` or another padded/constrained wrapper, recalculate and retest the threshold instead. If the full wordmark still overflows at 320px, reduce to the next compact type step rather than removing or truncating the wordmark.
- **Acceptance criteria:** Public `/`, `/faq`, `/privacy`, `/install`, `/sign-in`, and 404 shell pages remain within viewport width at 320 and 360px; computed brand font sizes are compact at 375px and below the 384px measured header width, and full at 420px and above the 384px measured header width; existing public menu and installed-mode Cypress tests pass; release doc includes the viewport check.
- **Verification:** Same built-server setup; rerun `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, and Cypress `public-shell.cy.ts`, `faq.cy.ts`, and `install.cy.ts`. Manual check at 320, 360, 375, 384 (including a scrollbar-visible browser), 420, 640, and 1280px on representative public pages.
- **Docs updates:** Add post-release shell viewport check to `docs/agents/release.md`.
- **Depends on:** None. Can land after Slice 1 and shares `public-shell.cy.ts`.
- **Rollback or stop:** Revert the header/brand classes, Slice 2 Cypress assertions, and release doc line. Stop if the full wordmark cannot fit at 320px at a readable type size and ask the human before shortening copy, or if container containment breaks the mobile menu without a clean full-width-wrapper fix that preserves the 384px threshold.

## Risks and stop points

- **Breakpoint loss at 1024 to 1279px:** Accepted by the human; the drawer must visibly expose all desktop links. Stop if any link is missing or unreachable in the drawer at those widths.
- **Desktop header offset:** If 1280px content still overlaps or the nav grows taller than 80px, stop and adjust the reserved offset or link layout rather than hiding the overlap. Verify avatar and Watch Lists dropdowns still open inside the viewport.
- **Container containment on public header:** `@container` creates inline-size containment; verify mobile menu dropdown and desktop nav still render in place at 320, 375, 420, 640, and 1280px. Stop and move the container to a full-width wrapper inside the header with no horizontal padding or width constraint if positioning changes, keeping the wrapper's inline width equal to the header so the 384px threshold still applies.
- **Threshold and font drift:** The 24rem/384px header-width threshold depends on the wordmark and button padding; if copy or `.btn` metrics change, recheck the boundary with a scrollbar-visible browser and keep the computed-style test using measured header width.
- **Short drawers with long emails:** A long email in the drawer is already a wrapped menu title. Verify Sign Out remains reachable at 360x640 and 375x667 after scrolling; do not truncate user email links without a decision.
- **Test coverage for real touch:** Cypress runs in Electron; touch-device behavior is checked only by geometry and manual QA, not a physical phone.
- **Scope boundary:** #347 movie search overflow and all medium/low audit findings stay out of this plan.

## Open questions

None. Both behavior choices were answered by the human in round 1 on 2026-12-29, and the human chose the long-run responsive approach (container queries for component-owned layout, media queries for viewport chrome and environment features). No new glossary terms or ADRs are needed.
