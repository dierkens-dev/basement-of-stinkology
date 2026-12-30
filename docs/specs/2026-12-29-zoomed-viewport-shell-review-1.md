---
title: Fit public brand and signed-in drawer at the 252px zoomed viewport
status: active
date: 2026-12-29
Supersedes: docs/specs/2026-12-29-zoomed-viewport-shell.md
---

# Fit public brand and signed-in drawer at the 252px zoomed viewport

## Source

- Ticket: [#349 Fit public brand and signed-in drawer at the 252px zoomed viewport](https://github.com/dierkens-dev/basement-of-stinkology/issues/349)
- Plan: `docs/plans/2026-12-29-zoomed-viewport-shell.md` (active, approved 2026-12-29; plan challenge round 3 pass confidence 88)
- Superseded spec: `docs/specs/2026-12-29-zoomed-viewport-shell.md`
- Review finding source: `docs/reports/review-change-349-zoomed-viewport-shell-round-1.report.json` (partial/revise confidence 88; findings F1 merged T1, T2, T3, all fix)
- Glossary/ADRs unchanged.

## Change summary

Review-fix revision 1 is test-only. Source changes from the original spec remain:

- `src/components/PublicHeader.vue:75`: `btn btn-ghost normal-case px-2 text-base @max-[19rem]:px-1 @max-[19rem]:text-xs @sm:px-4 @sm:text-xl`.
- `src/layouts/default.vue:240-244`: drawer `<ul class="@container menu p-4 w-80 max-w-full min-h-full bg-base-200">`; drawer brand `btn btn-ghost normal-case text-xl @max-[17rem]:px-2 @max-[17rem]:text-sm`.

Hardening changes in `cypress/e2e/public-shell.cy.ts` only:

- F1/T1: assert visibility and nonzero rects for dialogs/menu/controls; bound scrolled drawer controls against drawer scrollport (`top >= sideRect.top`, `bottom <= sideRect.bottom`); assert mobile menu `ul` visible before measuring and nonzero size.
- T2: assert public brand full text present and one positive-size text line rect via `Range` at compact widths; line rect inside brand box/viewport.
- T3: pin exact public 303x560/304x560 thresholds (12px then 16px) and drawer 303x560/304x560 thresholds (content 271/272 -> 14px then 20px).

No production source, API, data, auth, dependency, or release-doc changes.

## Code touchpoints

### `src/components/PublicHeader.vue` and `src/layouts/default.vue`

No changes in this revision; keep the approved class additions already committed at HEAD `8cb3b37e3d3d3c6873e2e1cb45d24a9f4fc3e71a`.

### `cypress/e2e/public-shell.cy.ts`

1. **Public header test** (`keeps public header brand inside narrow viewports and switches container brand size`):
   - In compact route loop, assert full brand text (`brand.textContent.replace(/\s+/g," ").trim() === "Basement of Stinkology"`), create a `Range` over brand contents (`range.selectNodeContents(brand)`), collect rects with width>0 && height>0, assert count is 1 (no wrapping) and that rect lies inside `brandRect` and viewport (`left >= 0`, `right <= root.clientWidth`).
   - After compact/full loops, add explicit boundary checks at `303x560` and `304x560` on `/privacy`: wait hydration; assert header width <304 at 303 and >=304 at 304, computed public brand font-size 12 then 16, one text line rect, `root.scrollWidth <= root.clientWidth`, brand rect inside `root.clientWidth`.
   - Mobile menu block: call `cy.get('[data-cy="public-mobile-menu"] ul').should("be.visible")` before measuring; assert menuRect width > 0, height > 0, left >= 0, right <= root.clientWidth, bottom <= win.innerHeight.

2. **Signed-in drawer test** (`keeps signed-in drawer reachable on short viewports`):
   - Add `{ width: 303, height: 560 }` and `{ width: 304, height: 560 }` to `viewports` before 320x568 (alongside 252x560).
   - After scrolling drawer to bottom, replace raw `querySelector` rect checks for Sign Out and Refresh Movie Json with:
     - `cy.get('[data-cy="sign-out-mobile"]').should("be.visible").and(($link) => { ... })`; in callback get `side = link.closest('.drawer-side')` and `sideRect`, assert rect width/height >0, `top >= sideRect.top`, `bottom <= sideRect.bottom`, `left >= 0`, `right <= root.clientWidth`, href regex; same for `cy.get('[data-cy="refresh-movie-json-mobile"]').should("be.visible").and("contain", "Refresh Movie Json").and(($button) => { ... })` with same bounds against sideRect and root.clientWidth.
   - Existing post-open asserts already check drawer brand font based on `contentWidth < 272 ? 14 : 20`, one line when contentWidth<272, panel width `Math.min(320, clientWidth)`; with 303/304 viewports these pin 14 at 271 content and 20 at 272 content.

No changes to install/faq/home specs.

## Data and interface shapes

No data/API/interface changes. Thresholds: public brand 12px at header width <304px, 16px 304-383px, 20px >=384px; drawer brand 14px at content width <272px (303 viewport content 271px), 20px at >=272px (304 viewport content 272px); panel width min(320, clientWidth).

## Test cases

1. **F1/T1 visibility and bounds**: hidden/zero-size menu, Sign Out, or Refresh Movie Json would fail `.should("be.visible")`/nonzero rect; scroll-clipped controls above drawer top would fail `top >= sideRect.top`; drawer side bottom uses innerHeight.
2. **T2 public wordmark line**: wrapped/truncated public brand at compact widths would fail one-line Range or text-equality/inside-box check.
3. **T3 boundary thresholds**: changing thresholds inside sample gaps would fail 303/304 public font 12/16 or drawer brand 14/20 expectations.
4. **Regression**: existing public-shell 20 pass/1 pending, install 19, faq 10+1, home 15 pending, unit 17 files/108 tests, typecheck/lint/build pass.

## Verification commands

Same as original spec in `.worktrees/fix-349-zoomed-viewport-shell`:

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

Expected: unit 108 pass; typecheck/lint/build exit 0; public-shell 20 pass/1 pending; install 19; faq 10+1; home 15 pending, 0 failing. Manual QA same as original (252x560 plus width rechecks).

## Docs and generated updates

None. Test-only revision; no docs updates beyond recording this spec/report.

## Rollback and stop points

Revert the test assertion changes in `cypress/e2e/public-shell.cy.ts` to return to original spec behavior; source classes from original spec remain. Stop if 303/304 boundary expected sizes do not match compiled CSS (threshold math error), if 304 drawer brand two-line height exceeds li/bounds, if visibility/scrollport bounds reveal real clipping, or if existing suites regress.

## Open gaps

None. All accepted review findings are test hardening within approved plan scope.
