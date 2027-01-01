---
title: Primitive-first UI review-fix revision 2
status: superseded
date: 2026-12-31
Supersedes: docs/specs/2026-12-31-primitive-first-ui-review-1.md
---

# Primitive-first UI review-fix revision 2

## Source

- Ticket: #362; linked #358. Plan: `docs/plans/2026-12-31-primitive-first-ui.md`.
- Supersedes: `docs/specs/2026-12-31-primitive-first-ui-review-1.md`.
- Review input: `docs/reports/review-change-362-primitive-first-ui-round-2.report.json` accepted J1-J8 within approved plan scope.
- Glossary and ADRs unchanged.

## Change summary

Apply review round 2 findings J1-J8. Original and review-1 spec remain base contract.

## Code touchpoints

- **J1 HTML comment scan:** Replace raw `<template` regex in `require-disable-reason` `directiveComments` with actual `context.sourceCode.ast.templateBody.comments` entries (value and loc.start) when present; keep `getAllComments()` for JS/TS comments and dedupe by line/column/text. Do not treat ordinary strings/attributes/interpolations in Vue or TSX as comments. Add regression tests for Vue script string, template attribute string, template interpolation, and TS string containing `<template><!-- eslint-disable --></template>`.
- **J2 important modifier:** In `bannedTokens`, after `split(":").at(-1)`, strip leading/trailing `!` before select utility exemption and `bannedClassPattern`. Add Vue and TSX tests for `btn!`, `!btn`, `hover:input-error!` failing while harmless `!mt-0` passes.
- **J3 modal closeTo tests:** Add modal component cases for invalid string (`""`, `"events/x"`) confirming backdrop close button renders, Escape/click emits close, navigateTo not called; and valid object `{ path: "/events" }` and `{ name: "events" }` confirming backdrop link renders and Escape calls navigateTo with that object.
- **J4 reactive hint/class test:** Extend TextField reactive test to change and remove `description` asserting `aria-describedby` and `#email-hint` update/removal, and assert `input-error` class appears on error and disappears when `errors: []` is set.
- **J5 primitive severity test:** Assert `primitive.rules` for `require-disable-reason` has severity `2` or `"error"` using the existing severity helper.
- **J6 admin modal cases:** Replace generic `admin missing-data` row with explicit `admin delete` and `admin send-verification` rows in modal conditional-box absence test.
- **J7 error slot ordering:** Add non-empty error case to TextField slot order test asserting `#notes-error` precedes the slot element via compareDocumentPosition (in addition to hint-before-slot).
- **J8 lockfile evidence:** Update `docs/reports/implement-ticket-362-primitive-first-ui-review-1.report.json` or the new review-2 implementation report with explicit lockfile evidence: direct `eslint-plugin-vue@10.14.0` addition, Prettier formatting, transitive updates (older `@babel/*` 7.27.1/7.28.3 duplicate removals, `@eslint-community/eslint-utils` 4.9.0->4.10.1, `semver` 7.7.2->7.8.6, `@types/node` 18.19.127->24.19.5 snapshot references), and unchanged core `nuxt`, `vue`, `vite`, `vitest` versions.

## Data and interface shapes

`require-disable-reason` uses parsed template comments; `bannedTokens` strips `:` variant prefixes and surrounding `!`; no runtime primitive API changes.

## Test cases

1. J1 false-positive regression tests for Vue script/attribute/interpolation and TSX string containing HTML comment text.
2. J2 important-modifier lint tests and allowed `!mt-0`.
3. J3 invalid-string and valid-object `closeTo` modal tests.
4. J4 reactive description/hint and `input-error` class test.
5. J5 primitive `require-disable-reason` severity assertion.
6. J6 explicit admin delete and admin send-verification conditional box tests.
7. J7 error-before-slot order assertion.
8. J8 lockfile transitive evidence recorded in implementation report.

## Verification commands

- `pnpm test` (37 files / new total tests), `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm exec prettier --check pnpm-lock.yaml`, `pnpm test:e2e` (21 tests), built `/dev/ui` 404 and dev `/dev/ui` 200 smoke, targeted Cypress checks with environment notes.

## Docs and generated updates

- After this revision passes check, set it `status: active` and set `docs/specs/2026-12-31-primitive-first-ui-review-1.md` `status: superseded`; write `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-2.report.json`.
- Update new implementation report lockfile evidence; no code docs changes beyond existing guidelines.

## Rollback and stop points

Revert review-fix 2 commit if checks regress; escalate if scope/behavior change. No API/data changes.

## Open gaps

None.
