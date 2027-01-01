---
title: Primitive-first UI review-fix revision 5
status: active
date: 2027-01-01
Supersedes: docs/specs/2026-12-31-primitive-first-ui-review-4.md
---

# Primitive-first UI review-fix revision 5

## Source

- Ticket #362, linked #358, plan `docs/plans/2026-12-31-primitive-first-ui.md`.
- Supersedes `docs/specs/2026-12-31-primitive-first-ui-review-4.md`.
- Review input: `docs/reports/review-change-362-primitive-first-ui-round-5.report.json` finding R5-F1; human authorized docs fix and review round 6.

## Change summary

Fix stale report filename references only. No code, test, dependency, or behavior changes.

## Code touchpoints

- Update `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-4.report.json` assumption/reference from `docs/reports/challenge-artifact-spec-2027-01-01-primitive-first-ui-review-4-round-2.report.json` to `docs/reports/challenge-artifact-spec-2026-12-31-primitive-first-ui-review-4-round-2.report.json` (and any `write-spec-2027-01-01` references to the actual `write-spec-2026-12-31` file).
- Update `docs/reports/challenge-artifact-spec-2026-12-31-primitive-first-ui-review-4-round-1.report.json` and `...round-2.report.json` stale `2027-01-01` references to the existing `2026-12-31` report filenames. Because editing the round-1 report changes its raw SHA-256, recompute its new raw SHA-256 after the text edit, update the two round-2 report fields that record the round-1 report hash (`9966d728...` references at lines 12 and 86) to that new hash, and update the round-2 report text references. Preserve schema/fields except these filename and round-1 hash references; note that historical hashes embedded inside older checker narrative remain historical snapshots.
- No production source/test changes.

## Data and interface shapes

None.

## Test cases

1. All referenced report paths in review-4 write-spec and challenge reports resolve to existing files. Verify the hash values recorded in the round-2 challenge report for round-1 report match the current raw SHA-256 of round-1 report after edits (except clearly labeled historical narrative snapshots), and record the final hashes.
2. Existing code/test state remains at code head a39864a5232d6364fc15ed1b6feaa786fe6bb34a.

## Verification commands

Check referenced files exist; run `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e` (21) as regression proof; confirm no source diff.

## Docs and generated updates

After pass, set review-5 spec active and review-4 superseded; write `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-5.report.json` and docs-only implementation report.

## Rollback and stop points

Revert docs commit on error. No code changes.

## Open gaps

None.
