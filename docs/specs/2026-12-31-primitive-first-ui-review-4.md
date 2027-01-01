---
title: Primitive-first UI review-fix revision 4
status: superseded
date: 2027-01-01
Supersedes: docs/specs/2026-12-31-primitive-first-ui-review-3.md
---

# Primitive-first UI review-fix revision 4

## Source

- Ticket: #362; linked #358. Plan: `docs/plans/2026-12-31-primitive-first-ui.md`.
- Supersedes: `docs/specs/2026-12-31-primitive-first-ui-review-3.md`.
- Review input: `docs/reports/review-change-362-primitive-first-ui-round-4.report.json` finding R4-F1; human authorized another fix round after fix-loop cap.
- Glossary and ADRs unchanged.

## Change summary

Close the remaining `UiModal` `closeTo` validation bypass with a strict rooted-path check.

## Code touchpoints

- **R4-F1 strict rooted path:** In `src/components/ui/Modal.tsx`, replace `isRootedPath` with a check that accepts only a string starting `/`, rejects a second `/` (`//`), and rejects any backslash, control/Unicode control character (\p{Cc}), or whitespace anywhere in the string. Use lint-clean regular expression `/^\/(?!\/)[^\\\s\p{Cc}]*$/u`. Strings and object `path` use this check; object `name` stays allowed when non-empty string. Escape catches `navigateTo` rejection and emits `close`; invalid targets render the backdrop close button and never call `navigateTo`.
- **R4-F1 tests:** In `test/component/modal.spec.ts`, add invalid string and object path cases for runtime strings with tab, LF, CR at index 1, and tab+backslash combinations: `"/\t/evil.example"`, `"/\n/evil.example"`, `"/\r/evil.example"`, `"/\t\\evil.example"`, and `{ path: ... }` equivalents. Assert backdrop button renders, Escape and click emit `close`, and `navigateTo` is not called. Keep valid `/events/x` and `{ path: "/events" }` / `{ name: "events" }` tests passing.

## Data and interface shapes

Only single-slash rooted paths with no backslash, control, or whitespace characters are valid string/object path targets; non-empty route names remain valid.

## Test cases

1. Modal invalid control-character/path cases emit close and render close button without navigation.
2. Existing valid path and named-route cases still navigate/render links.
3. pnpm unit/component/lint/typecheck/build/Playwright verification remains green.

## Verification commands

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm exec prettier --check pnpm-lock.yaml`, `pnpm test:e2e` (21).

## Docs and generated updates

After pass, set this review-4 spec active and review-3 superseded; write `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-4.report.json` and implementation report.

## Rollback and stop points

Revert review-4 commit on regression; no API/data changes.

## Open gaps

None.
