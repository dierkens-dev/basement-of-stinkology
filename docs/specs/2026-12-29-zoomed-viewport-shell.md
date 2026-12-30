---
title: Fit public brand and signed-in drawer at the 252px zoomed viewport
status: superseded
date: 2026-12-29
---

# Fit public brand and signed-in drawer at the 252px zoomed viewport

## Source

- Ticket: [#349 Fit public brand and signed-in drawer at the 252px zoomed viewport](https://github.com/dierkens-dev/basement-of-stinkology/issues/349)
- Plan: `docs/plans/2026-12-29-zoomed-viewport-shell.md` (status: active, approved 2026-12-29)
- Plan check: `docs/reports/challenge-artifact-plan-2026-12-29-zoomed-viewport-shell-round-3.report.json` (pass/proceed, confidence 88)
- Evidence: 252x560 dev screenshots for #346; ticket #349 body; prior audit/responsive convention in `docs/plans/2026-12-29-responsive-shell-navigation.md`.
- Glossary and ADRs: `GLOSSARY.md` unchanged; no new term or ADR.

## Change summary

Add a third narrow container step to the public header brand for header width below 304px, bound the signed-in drawer list to the viewport width and add a compact drawer brand step below 272px content width, then extend the existing Cypress header/drawer tests with 252x560 and 320x568 assertions.

No API, database, schema, auth, dependency, link, or release-doc changes. Existing 320px and wider layout behavior stays unchanged.

## Code touchpoints

### `src/components/PublicHeader.vue`

- Line 75 brand class: change `btn btn-ghost normal-case px-2 text-base @sm:px-4 @sm:text-xl` to `btn btn-ghost normal-case px-2 text-base @max-[19rem]:px-1 @max-[19rem]:text-xs @sm:px-4 @sm:text-xl`.
- Keep the full `Basement of Stinkology` text, `data-cy="public-brand"`, `to="/"`, and close-menu handler unchanged. Do not change the header `@container` line or mobile menu markup.

### `src/layouts/default.vue`

- Line 240 drawer list: change `class="menu p-4 w-80 min-h-full bg-base-200"` to `class="@container menu p-4 w-80 max-w-full min-h-full bg-base-200"`.
- Line 242 drawer brand link: change `class="btn btn-ghost normal-case text-xl"` to `class="btn btn-ghost normal-case text-xl @max-[17rem]:px-2 @max-[17rem]:text-sm"`.
- Keep drawer content, transitions, links, admin Refresh Movie Json button, Sign Out, installed-mode conditions, and all `data-cy` values unchanged.

### `cypress/e2e/public-shell.cy.ts`

1. **Public header test** (`keeps public header brand inside narrow viewports and switches container brand size`):
   - Add `{ width: 252, height: 560 }` to `compactViewports` before 320x568.
   - Replace fixed `expect(fontSize).to.eq(16)` with `const expectedFontSize = headerWidth < 304 ? 12 : 16; expect(fontSize).to.eq(expectedFontSize);` so 252 (header width 252) expects 12px and 320/360/375 expect 16px.
   - Existing compact route loop (six routes), scrollWidth/clientWidth, brand edges, menu bounds, and full 420/640/1280 assertions remain.

2. **Signed-in drawer test** (`keeps signed-in drawer reachable on short viewports`):
   - Add `{ width: 252, height: 560 }` to `viewports` before 320x568.
   - In the existing post-open `cy.window()` block (which already declares `panel` and `root`; reuse those locals and add only new identifiers), add `const panelStyle = win.getComputedStyle(panel)`, `const contentWidth = panel.clientWidth - parseFloat(panelStyle.paddingLeft) - parseFloat(panelStyle.paddingRight)`, `const drawerBrand = panel.querySelector("li:first-child a") as HTMLElement`, `const brandRect = drawerBrand.getBoundingClientRect()`, `const brandLi = drawerBrand.closest("li") as HTMLElement`, and `const liRect = brandLi.getBoundingClientRect()`, and assert:
     - `Math.round(panelRect.width)` equals `Math.min(320, root.clientWidth)` (252 at 252 viewport, 320 at 320/360/375), pinning the 320px drawer width so a narrowed 320px panel cannot pass via a derived font expectation.
     - `parseFloat(win.getComputedStyle(drawerBrand).fontSize)` equals `contentWidth < 272 ? 14 : 20`.
     - `drawerBrand.scrollHeight <= drawerBrand.clientHeight + 1`.
     - `drawerBrand` rect left `>= 0`, right `<= root.clientWidth`, top `>= 64`; brand rect sits inside `liRect` (top >= liRect.top - 1, bottom <= liRect.bottom + 1, left >= liRect.left - 1, right <= liRect.right + 1).
     - When `contentWidth < 272`, the brand text is one line: create a `Range` over `drawerBrand` contents (`range.selectNodeContents(drawerBrand)`), count `range.getClientRects()` with positive width/height, and assert count equals 1. Also assert the brand `li` bottom is at or above the next sibling `li` top (`brandLi.getBoundingClientRect().bottom <= nextLi.getBoundingClientRect().top + 1`).
   - After scrolling `.drawer-side` to bottom, alongside Sign Out checks, assert `[data-cy="refresh-movie-json-mobile"]` is visible and its rect `top >= 0`, `bottom <= win.innerHeight`, `left >= 0`, `right <= root.clientWidth`.
   - Keep existing side/panel bounds, opacity/translate settle, overflowY, scrollHeight, Sign Out href, and close assertions.

No changes to existing install/faq/home specs.

## Data and interface shapes

No API, DB, types, props, emits, or generated files. CSS thresholds:

- Public header container width <19rem (304px): brand `px-1 text-xs` = 8px horizontal padding / 12px font; 304px to 383px: compact `px-2 text-base` = 16px padding / 16px font; >=24rem (384px): full `px-4 text-xl` = 32px padding / 20px font.
- Drawer list width: `w-80` 320px capped by `max-w-full`; at 252 viewport list width 252px, content width 220px (16px padding each side). Drawer brand: <17rem (272px) content width uses `px-2 text-sm` = 16px padding / 14px font; >=272px content width keeps `text-xl` 20px. At 320 viewport content width is 288px, so brand remains 20px.
- Existing `data-cy="refresh-movie-json-mobile"` and `data-cy="sign-out-mobile"` remain.

## Test cases

1. **Public brand at 252 and existing widths**: above. Before implementation fails at 252 because `fontSize` is 16 (expected 12) and at 252 viewport `/faq`/other compact routes have brand right edge/scrollWidth overflow; at 320/360/375 it remains 16px, at 420/640/1280 remains 20px.
2. **Drawer at 252 and existing widths**: above. Before implementation fails at 252 because drawer `ul` width 320 exceeds `clientWidth` 252 (side/panel right bounds and width `Math.min(320, clientWidth)` fail), drawer brand is 20px instead of 14px and wraps/clips, and Refresh Movie Json bounds are not checked. At 320px content width 288px expects 20px drawer brand and panel width 320px (`Math.min(320, 320)`). One-line range check applies only below 272px content width; 320's existing two-line 20px brand remains valid but must stay inside its `li` and not overlap the next row.
3. **Existing regression suites**: public-shell 20 passing/1 pending; install 19 passing; faq 10 passing/1 pending; home 15 admin-gated pending; unit 17 files/108 tests; typecheck/lint/build pass.

## Verification commands

Run in `.worktrees/fix-349-zoomed-viewport-shell`:

```bash
pnpm install --frozen-lockfile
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

Expected: unit 17 files/108 tests pass; typecheck/lint/build exit 0; public-shell 20 passing +1 pending existing token-gated; install 19 passing; faq 10 passing +1 pending; home 15 admin-gated pending, 0 failures. Local `.env` remains ignored from main for built server if present; do not commit it.

Manual QA after dev release: 252x560 public `/faq` no horizontal scroll and brand visible; 252x560 signed-in drawer fits, brand one line, Refresh Movie Json and Sign Out visible after scroll; 320px drawer brand stays 20px and width 320px; recheck 320/360/384/390/430/1280 unchanged.

## Docs and generated updates

None. Ticket #346/#349 Manual QA already lists 252x560; no docs update needed. Generated files none.

## Rollback and stop points

Revert the two class additions in `src/layouts/default.vue`, one class addition in `src/components/PublicHeader.vue`, and the Cypress 252/expectation changes. No data/API rollback. Stop and return to planning if 12px public brand still overflows at 252px, if drawer content clips/overlaps after `max-w-full` and compact drawer brand, if the 320px drawer brand is not 20px/320px wide, or if existing suites regress.

## Open gaps

None. Approved plan settles all thresholds and behavior.
