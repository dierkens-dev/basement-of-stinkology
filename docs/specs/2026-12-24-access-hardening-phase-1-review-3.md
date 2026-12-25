---
title: Harden API authorization and member PII for #309 phase 1 (review-fix revision 3)
status: active
date: 2026-12-25
Supersedes: docs/specs/2026-12-24-access-hardening-phase-1-review-2.md
---

# Harden API authorization and member PII for #309 phase 1 (review-fix revision 3)

## Source

- Ticket: [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309) phase 1 (stage:spec, validation failed on V1)
- Original spec (superseded): `docs/specs/2026-12-24-access-hardening-phase-1.md`
- Current superseded review-fix spec: `docs/specs/2026-12-24-access-hardening-phase-1-review-2.md`
- Approved plan: `docs/plans/2026-12-24-access-hardening-phase-1.md`
- Validation report: `docs/reports/verify-change-309-access-hardening-phase-1.report.json` (fail/revise; V1 medium banner occlusion, confidence 93)
- Audit record: `docs/audits/2026-12-25-access-hardening-audits.md`
- Prior implementation report: `docs/reports/implement-ticket-309-access-hardening-phase-1-review-2.report.json`
- Worktree: main checkout `/Users/chris/Code/Personal/basement-of-stinkology`, worktree `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`, branch `feat/309-access-hardening-phase-1`

## Change summary

Validation-driven layout fix for V1 within the approved plan behavior (unverified members must see the warning banner and be able to click Resend verification email):

1. In `src/layouts/default.vue`, keep the unverified warning banner below the fixed navbar and clickable at desktop and mobile widths. Replace the standalone banner followed by `<div class="pt-16"><slot /></div>` with one wrapper that uses `pt-20` (80px) when `user && !user.emailVerified` and `pt-16` (64px) otherwise, containing the conditional banner and `<slot />`. This leaves verified layouts unchanged and moves the unverified banner below the measured 80px fixed navbar.
2. Add a token-gated Cypress regression test that uses the existing `.alert.alert-warning` banner selector and fails before the fix because the banner top is above the navbar bottom and the normal `.click()` is blocked, then passes after the fix with a non-forced click and success toast.
3. No API, schema, auth policy, role, PII, or phase 2 changes.

## Code touchpoints

- `src/layouts/default.vue`
  - Current structure: fixed `.navbar` at `:64`; unverified banner at `:179-203`; `<div class="pt-16"><slot /></div>` at `:204-206`.
  - New structure: one wrapper `<div :class="user && !user.emailVerified ? 'pt-20' : 'pt-16'">` around the existing `v-if="user && !user.emailVerified"` banner (unchanged selector/markup) and `<slot />`. Keep the banner copy, resend button, handler, and verified layout padding unchanged. No new DOM marker is added.
- `cypress/e2e/profile-access.cy.ts`
  - Add test `keeps the unverified banner and resend button below the fixed navbar and clickable` (token-gated via `requireSessionToken.call(this)`).
  - Intercept `POST /api/users/me/resend-verification` with `{ sent: true }` as `@resend`; use `visitInstallWithSession(unverifiedViewerSession)` so the unverified banner renders after the session refresh.
  - Assert `.alert.alert-warning` is visible; compare `getBoundingClientRect().top` of the banner with `getBoundingClientRect().bottom` of `.navbar` in the same document and assert `bannerTop >= navbarBottom` at 1280x800. On current HEAD this red run fails on geometry (`top` 0 vs navbar bottom 80), not on a missing selector.
  - Click `[data-cy="resend-verification"]` without `force`; wait `@resend`; assert toast title `Verification email sent` is visible. Before the layout fix this would also be blocked by the navbar.
  - Resize to 390x844 and repeat the banner/navbar non-overlap geometry assertion.
- `docs/audits/2026-12-25-access-hardening-audits.md`: update final verification counts (unit 53/53, full Cypress 118/118) and note validation-driven banner fix.
- `docs/specs/2026-12-24-access-hardening-phase-1-review-2.md`: mark frontmatter `status: superseded` and `Superseded by` review-3 after challenge pass.
- Reports: this revision, challenge, write-spec, implementation review-3; update validation/review reports after fresh runs.
- No production data/interface/schema/migration changes. A4 advisory remains unchanged.

## Data and interface shapes

No data or API shape changes. The test uses the existing `.alert.alert-warning` banner selector and `resend-verification` marker; no DOM marker is added. Layout padding changes only the vertical offset of the unverified banner/slot; verified pages keep `pt-16`.

## Test cases

1. **Banner geometry at desktop:** with `unverifiedViewerSession` and 1280x800, `.alert.alert-warning` is visible and its `top` is greater than or equal to `.navbar` `bottom`; fails before the fix on geometry (`top` 0 vs navbar bottom 80), not missing selector.
2. **Resend clickability:** normal Cypress click on `[data-cy="resend-verification"]` (no `force`) succeeds after intercepting POST; `@resend` fires and `Verification email sent` toast appears; fails before the fix because the fixed navbar link covers the button.
3. **Banner geometry at mobile:** after `cy.viewport(390, 844)`, `.alert.alert-warning` `top` is still greater than or equal to navbar `bottom`.
4. **Regression:** existing profile-access tests (profile edit/avatar guards, reactive verification transitions, viewer controls) remain green; full Cypress suite passes (118/118 expected).
5. **Built-server real-account check:** temporary unverified account logs in on the built server and dev DB; banner visible below navbar at 1280x800, normal click (no forced) calls resend and shows success toast; verification link and visibility refresh clear banner and recover data; temp data cleaned up.

## Verification commands

From `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`; never print secrets. Record baseline before edits: `pnpm test` 53/53 passing on reviewed HEAD `ad1a4f9`.

1. After adding the Cypress test and before the layout fix, run targeted token-gated Cypress and confirm the new test fails on banner geometry (`top` 0 vs navbar bottom 80), with clickability as the secondary failure (expected red).
2. Implement `src/layouts/default.vue`; `pnpm exec prettier --write src/layouts/default.vue cypress/e2e/profile-access.cy.ts`.
3. `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`; expected all exit 0, unit 53/53.
4. Built-server targeted Cypress on free port (e.g. 3011) with local `.env`, generated EDITOR session token (never printed), temp user cleanup: `profile-access.cy.ts` expected 6/6 including new geometry/click test; full Cypress with temp Firebase/Prisma ADMIN + EDITOR expected 118/118; clean up temp accounts/data.
5. Built-server real unverified-account browser check (or reuse temporary QA script adapted to remove `force: true`): login, desktop/mobile banner geometry, non-forced resend click toast, verification-link recovery; cleanup temp Prisma/Firebase users.
6. Update audit/report counts; `git status` clean except report artifacts; commit locally; no push/PR.

## Docs and generated updates

Create this revision and mark review-2 spec superseded after challenge pass; record challenge/write-spec/implementation reports; update audit record counts; update validation and review reports after fresh runs. No glossary/ADR/schema/migration/generated/infrastructure updates.

## Rollback and stop points

Rollback: revert the layout wrapper change and the new Cypress test. Stop and route to planning if the 80px offset is insufficient at any required viewport or if verified-page layout regresses; do not change navbar positioning or global page padding outside this targeted wrapper without replanning.

## Open gaps

None. Production signed-in smoke remains post-deploy release validation; phase 2 policy remains deferred; documented audit limits remain (Letterboxd live Cloudflare block, IAM #324, Pulumi #334).
