---
title: Fit public brand and signed-in drawer at the 252px zoomed viewport
status: active
date: 2026-12-29
---

# Fit public brand and signed-in drawer at the 252px zoomed viewport

## Ticket

[Issue #349](https://github.com/dierkens-dev/basement-of-stinkology/issues/349): Fit public brand and signed-in drawer at the 252px zoomed viewport.

- **Problem:** Dev screenshot QA for #346 at the observed 252x560 Android Firefox zoomed viewport found the public header brand clipping on the right and the signed-in drawer fixed at `w-80` (320px), wider than the 252px viewport. Everything at 320px and wider passes #346.
- **Intended outcome:** At 252x560 the public header keeps the full wordmark on one line without horizontal page scroll and the signed-in drawer fits within the viewport width with Sign Out and admin actions reachable.
- **Done criteria:** At 252x560 public `/faq` has `scrollWidth <= clientWidth`, brand right edge within `clientWidth`, mobile menu fits; signed-in drawer at 252x560 has panel and side inside `clientWidth`, Sign Out reachable after scroll; all existing 320px and wider #346 tests remain green.
- **Worktree:** Branch `fix/349-zoomed-viewport-shell` at `.worktrees/fix-349-zoomed-viewport-shell`, based on main `ebd2bacd1df962289c12dba9214e01171d354964`.

## Scope and non-goals

**In scope:**

- Add one smaller compact step to the public header brand below the current compact container width, preserving the full `Basement of Stinkology` wordmark and existing 384px full-brand threshold.
- Bound the signed-in drawer width to the viewport with `max-w-full` so 320px and wider widths stay unchanged while 252px fits.
- Extend Cypress public header and signed-in drawer coverage to 252x560.

**Non-goals:**

- No API, server, database, auth, dependency, or navigation-link changes.
- No changes to public menu behavior, installed-mode hiding, admin action wiring, drawer transition/scroll behavior, or unrelated audit findings.
- No change to 320px and wider layout behavior or drawer width at 320px and wider.

## Behavior and systems model

- Public header remains a Tailwind `@container` context. Current styles: compact `px-2 text-base` below 384px header width; full `px-4 text-xl` at 384px and above. Add a narrower step: below 19rem (304px) header width use `px-1 text-xs` (12px), keeping the full wordmark. At 252px, the remaining brand width after the menu button and padding fits on one line and the page does not scroll horizontally. At 304px through 383px the current compact 16px style remains; at 384px and above full 20px remains.
- Signed-in drawer list becomes `@container ... w-80 max-w-full`, so it stays 320px when the viewport is 320px or wider and shrinks to 252px at the 252px viewport. Because container queries measure the padded `ul` content box (252px minus 32px padding = 220px at 252 viewport; 320px minus 32px = 288px at 320 viewport), its brand link adds `@max-[17rem]:px-2 @max-[17rem]:text-sm` (17rem = 272px content threshold). At 252px content 220px matches compact 14px, fitting one line without overflowing its 48px button or colliding with the next menu row; at 320px content 288px does not match and keeps `text-xl` 20px. Existing `top-16 h-[calc(100dvh-4rem)]`, internal scroll, opacity/translate transitions, and admin/user links are unchanged.
- Failure paths: if 12px public brand still overflows at 252px, stop and return to planning rather than truncating or hiding the wordmark; if drawer content (brand or admin rows) clips horizontally or overlaps vertically after `max-w-full`/compact brand, stop and inspect inner sizing.

## Approach and tradeoffs

Use a third container-query step scoped to `@max-[19rem]` (header width below 304px) for brand padding/font size, and add `@container` plus `max-w-full` on the drawer `<ul>` with `@max-[17rem]` (drawer content width below 272px) for the drawer brand. This reuses the approved long-run responsive convention (container queries for component-owned layout, intrinsic/max-width constraints for drawer fitting) and keeps the 384px full-brand threshold and all 320px+ measurements intact.

Tradeoffs and risks:

- The 12px compact brand is small on a normal-size screen but targets an already zoomed 252px layout where CSS pixels are magnified; the wordmark stays full rather than truncated.
- At exactly 304px the threshold switches to 16px; existing 320px and wider screenshots form the regression baseline.
- No migration/rollback complexity: pure Tailwind class changes plus Cypress assertions.

## Decisions

- **Agent decision:** Use `@max-[19rem]:px-1 @max-[19rem]:text-xs` on the public brand for header widths below 304px; Tailwind 4.3.5 compiles arbitrary container max-width variants and orders them after base and before `@sm`, verified against locked package CSS.
- **Agent decision:** Use `@container` and `max-w-full` on the signed-in drawer `<ul>`, and `@max-[17rem]:px-2 @max-[17rem]:text-sm` on the drawer brand link. Container queries measure the `ul` content box (220px at 252 viewport, 288px at 320 viewport), so 17rem (272px) selects compact 14px only at 252 and keeps `text-xl` 20px at 320+; verify at both 252px and 320px.
- **Human direction, 2026-12-29:** User accepted the screenshot edge-case finding and chose the small follow-up for the zoomed 252x560 case while keeping existing 320px+ behavior.
- **Glossary and ADR:** No new glossary term; no hard-to-reverse decision or ADR.

## Rejected alternatives

- **Hide or truncate the brand at 252px:** Rejected by the earlier human preference to keep the full wordmark; smaller type preserves it.
- **Make the drawer `w-full` at all widths:** Changes 320px and wider drawer width and panel feel; `max-w-full` caps only when the viewport is narrower than 320px.
- **Change the public menu button size:** Would shrink a touch target below 44px and alter existing menu behavior; not needed once brand type/padding shrinks.

## Repo facts

- `src/components/PublicHeader.vue:16-19` has `@container` on the header; brand at lines 73-79 uses `btn btn-ghost normal-case px-2 text-base @sm:px-4 @sm:text-xl`. Existing `cypress/e2e/public-shell.cy.ts` public header test covers compact 320/360/375 (16px) and full 420/640/1280 (20px).
- `src/layouts/default.vue:240` drawer list uses `menu p-4 w-80 min-h-full bg-base-200`; its brand link at line 242 uses `btn btn-ghost normal-case text-xl`. `cypress/e2e/public-shell.cy.ts` drawer test covers 320x568, 360x640, 375x667, 375x812 with side/child bounds, transition settle, overflow/scrollHeight, and scrolled Sign Out.
- Locked Tailwind 4.3.5 compiles `@max-[19rem]:px-1` and `@max-[19rem]:text-xs` as `@container (width < 19rem)` after base utilities and before `@container (width >= 24rem)`, so it overrides compact base only below 304px. `@max-[17rem]` compiles as `@container (width < 17rem)`; because drawer `ul` has 16px padding each side (`p-4`), 252 viewport gives 220px content width and 320 viewport gives 288px content width.
- Baseline on main `ebd2bac`: pnpm test 17 files/108 tests pass; typecheck/lint/build pass; public-shell 20 passing/1 pending; install 19 passing; faq 10 passing/1 pending; home 15 admin-gated pending. Dev release 346 is live at `https://dev.basementofstinkology.app`; production remains `v1.5.24`.

## Planning lenses

- **Lenses:** UI lens, triggered by Tailwind class changes in `PublicHeader.vue` and `default.vue` plus responsive Cypress assertions.
- **Reused pieces:** Existing `@container` header and brand classes in `src/components/PublicHeader.vue`; existing `w-80` drawer list in `src/layouts/default.vue` plus Tailwind's `max-w-full` utility added in Slice 1; existing `cypress/e2e/public-shell.cy.ts` public header and drawer tests. Extend in place, no new component/token.
- **Missing shared pieces:** None.

## Slices

### Slice 1: Narrow zoomed viewport brand and drawer fit

- **Value:** The observed 252x560 zoomed viewport shows the full public wordmark without clipping and a signed-in drawer fully inside the viewport.
- **Scope:** `src/components/PublicHeader.vue` brand classes add `@max-[19rem]:px-1 @max-[19rem]:text-xs`; `src/layouts/default.vue` drawer `<ul>` adds `@container` and `max-w-full`, and its brand link adds `@max-[17rem]:px-2 @max-[17rem]:text-sm`; `cypress/e2e/public-shell.cy.ts` adds 252x560 to public compact checks with expected 12px public brand at header width <304, adds 252x560 and 320x568 drawer assertions (252 brand 14px with no vertical overflow/overlap, 320 brand 20px, admin Refresh Movie Json visible/bounds after scroll at 252; drawer test already uses adminSession).
- **Behavior and failure paths:** At 252 header width <304, public brand font 12px, scrollWidth <= clientWidth, brand and menu inside clientWidth; at 320/360/375 compact remains 16px and at 420/640/1280 full remains 20px. Drawer at 252 has side/panel inside clientWidth, drawer brand one-line 14px with `scrollHeight <= clientHeight` and rect inside its li/button box, Sign Out and admin Refresh Movie Json visible and inside clientWidth/innerHeight after scroll, close works; 320px drawer remains 320px wide with `text-xl` 20px brand. Stop for planning if 12px/14px brand still overflows or overlaps, or drawer content/admin rows clip.
- **Acceptance criteria:** All new 252px assertions pass; existing public-shell suite remains 20 passing/1 pending (the public header and drawer reachability tests are expanded in place; the signed-in nav-mode test is unchanged); install 19, faq 10+1, home admin-gated pending, unit 108 pass, typecheck/lint/build pass.
- **Verification:** `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`; built server on port 3101; Cypress public-shell, install, faq, home. Dev screenshot recheck at 252x560 after dev release.
- **Docs updates:** None required; ticket #346/#349 Manual QA already lists 252x560.
- **Depends on:** None.
- **Rollback or stop:** Revert the two Tailwind class additions and the Cypress 252/test expectation updates; no data or API rollback. Stop if 252 brand still overflows at 12px or `max-w-full` drawer clips inner items.

## Risks and stop points

- **12px/14px readability:** Accepted as zoomed-layout fallback; existing 320px+ styles unchanged.
- **Drawer inner link wrapping:** The compact drawer brand and `max-w-full` must prevent the two-line overflow measured at 252px; verify brand scrollHeight/rect and Refresh Movie Json bounds at 252px, and stop if it still wraps/overlaps.
- **Cypress expectations:** Update public header compact font expectation conditionally on measured header width (<304px = 12px, otherwise 16px) so future container-width changes don't produce false failures.

## Open questions

None. The follow-up scope and desired behavior were accepted by the human on 2026-12-29.
