---
title: Primitive-first UI review-fix revision 3
status: superseded
date: 2026-12-31
Supersedes: docs/specs/2026-12-31-primitive-first-ui-review-2.md
---

# Primitive-first UI review-fix revision 3

## Source

- Ticket: #362; linked #358. Plan: `docs/plans/2026-12-31-primitive-first-ui.md`.
- Supersedes: `docs/specs/2026-12-31-primitive-first-ui-review-2.md`.
- Review input: `docs/reports/review-change-362-primitive-first-ui-round-3.report.json` findings R3-F1..R3-F3; human authorized another fix round after fix-loop cap.
- Glossary/ADRs unchanged.

## Change summary

Apply the three accepted round-3 findings.

## Code touchpoints

- **R3-F1 TSX important-modifier tests:** In `test/unit/ui-primitives-eslint.spec.ts`, add non-Vue TSX assertions for `btn!`, `hover:input-error!`, and allowed `!mt-0` alongside existing `!btn` TSX case and Vue cases.
- **R3-F2 report evidence:** In `docs/reports/implement-ticket-362-primitive-first-ui-review-2.report.json`, change removed duplicate `@babel/template` version from `7.28.2` to `7.27.2`.
- **R3-F3 closeTo path validation:** In `src/components/ui/Modal.tsx`, `validCloseTo` rejects strings starting with `//` or `/\` (runtime characters `\` is a backslash) and requires object `path` to start with single `/` (reject `//`, `/\`, relative paths like `events/x`, and empty string), while keeping non-empty `name` targets allowed. Add modal tests for string `"//evil.example"`, string with runtime characters `/\evil.example` (written as `"/\\evil.example"` in TypeScript), and object paths `{ path: "//evil.example" }`, `{ path: "/\\evil.example" }` (TypeScript literal with two backslashes representing one runtime backslash), `{ path: "events/x" }`, and `{ path: "" }`, covering backdrop rendering (close button) and Escape emitting close without navigateTo; keep valid single-slash path and name objects.

## Data and interface shapes

`validCloseTo` accepts non-empty single-slash-rooted path strings or route objects with single-slash-rooted path or non-empty name; rejects protocol-relative/backslash-prefixed targets.

## Test cases

1. TSX important modifier failing cases `btn!`, `hover:input-error!` and allowed `!mt-0`.
2. Modal invalid protocol-relative/backslash strings and object paths including relative `events/x` and empty path emit close, render backdrop button, and never call navigateTo.
3. Existing valid `/events/x`, `{ path: "/events" }`, `{ name: "events" }` targets continue to navigate/render links.

## Verification commands

`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm exec prettier --check pnpm-lock.yaml`, `pnpm test:e2e` (21).

## Docs and generated updates

- After pass, set this review-3 spec active and review-2 superseded; write `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-3.report.json`.
- Update/create review-3 implementation report with lockfile correction evidence.

## Rollback and stop points

Revert review-3 commit on regression; no API/data changes.

## Open gaps

None.
