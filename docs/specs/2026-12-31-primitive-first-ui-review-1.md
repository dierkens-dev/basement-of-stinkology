---
title: Primitive-first UI review-fix revision
status: superseded
date: 2026-12-31
Supersedes: docs/specs/2026-12-31-primitive-first-ui.md
---

# Primitive-first UI review-fix revision

## Source

- **Ticket:** [#362](https://github.com/dierkens-dev/basement-of-stinkology/issues/362); linked #358.
- **Plan:** `docs/plans/2026-12-31-primitive-first-ui.md` (active).
- **Supersedes:** `docs/specs/2026-12-31-primitive-first-ui.md`.
- **Review input:** `docs/reports/review-change-362-primitive-first-ui-round-1.report.json` accepted findings F1-F19, all within approved plan behavior and scope.
- **Glossary and ADRs:** unchanged.

## Change summary

Apply the accepted review findings to the implementation and tests. The original spec remains the base contract; this revision adds or corrects the following exact requirements.

## Code touchpoints

- **F1 blur once:** Remove `onBlur` from `inputProps`/`UiSelect` prop surface and remove the direct `props.onBlur(event)` call after `context.emit("blur")` in `UiTextField` and `UiSelect`; emit `"blur"` once with the native event. Keep `UiInput`'s internal `onBlur` callback prop used by the wrappers. Update text-field and select tests to pass an `onBlur` listener (vnode attr) and assert it is called once with the event while `emitted("blur")` has one entry.
- **F2 class forwarding:** Merge caller `props.class` into `UiTextField`'s native input class alongside `input-error`; add a component test passing `class="custom-field-class"` and asserting it lands on the input (matching `UiInput`/`UiSelect`).
- **F7 shared field contract:** Add `src/composables/useFieldMeta.ts` (outside the Nuxt component folder, so it is not auto-scanned as a component) exporting `useFieldMeta(input: () => FieldMetaInput)` where `FieldMetaInput` has `id?`, `name?`, `description?`, and `errors?: string | string[]`; it returns `{ errors, controlId, hintId, errorId, describedBy }` as computed refs and uses `useId()` internally for the generated fallback. Call it in `UiTextField`, `UiSelect`, and `UiFileInput` with a getter reading reactive props so validation errors and aria updates stay reactive after prop changes. Keep existing wrapper/label behavior and class targets: TextField/Select classes on native controls; FileInput class on wrapper. Add tests for all three meta behaviors plus a reactive update test (change errors/hint props after mount and assert aria-describedby/aria-invalid/error node update).
- **F3 catalog select:** In `src/pages/dev/ui.vue`, bind the role select with `v-model:value="selectedRole"` (or explicit `:value`/`@update:value`) so it starts on `EDITOR` and updates.
- **F4 catalog modals close:** For all three catalog modal demos, omit `close-to` and use `@close="modal = null"` on `UiModal`; backdrop button and Escape emit `close` and reset local state.
- **F5 invalid closeTo:** In `UiModal`, validate `closeTo` before navigating: accept a non-empty string starting with `/`, or a non-null object with a non-empty string `path` or `name`. If invalid, emit `close` and do not call `navigateTo`. If `navigateTo` rejects or throws, catch and emit `close`. Backdrop renders a close button when `closeTo` is missing or invalid. Add component tests for invalid object/string and rejected navigation.
- **F8 lint token matching:** In `eslint-rules/ui-primitives.mjs`, normalize each token by taking the segment after the last `:` for matching (so `hover:btn-primary`, `sm:input-error`, `dark:modal-box` fail). Exempt Tailwind `select-none`, `select-text`, `select-all`, and `select-auto` while still rejecting `select` and other `select-*`. Traverse `CallExpression` arguments in `collectClassStrings` so `clsx("btn btn-primary")` fails. Add rule tests for variant-prefixed tokens, Tailwind select utilities, and a `clsx(...)` JSX class expression; update guidelines/spec text to describe variant normalization and select utility exemptions.
- **F9 disable reason comments:** Replace the raw source regex in `require-disable-reason` with comment inspection: use `sourceCode.getAllComments()` for JS/TS comments and scan actual HTML comments (`<!-- ... -->`) for Vue templates. Check only directive comments; accept a non-empty `-- <reason>` on the directive line, or anywhere in a block `/* eslint-disable ... */` comment. Report at the directive comment line/column. Add tests with ordinary copy containing `eslint-disable` text (must pass), multi-line block reason (must pass), and bare directives (must report the exact line).
- **F10 dead utility:** Delete `src/utils/escapeDialog.ts`; verify no imports remain.
- **F11 lockfile:** Regenerate/format `pnpm-lock.yaml` with the project's `pnpm@10.17.1` and Prettier so `pnpm exec prettier --check pnpm-lock.yaml` passes and the diff is limited to the added dependencies plus unavoidable transitive updates. If `eslint-plugin-vue` is added as a direct devDependency for F12, include it as the fourth devDependency and record any transitive updates.
- **F12 test dependency:** Add `eslint-plugin-vue` at the resolved version as a direct devDependency (preferred) or replace its use in the rule test with a declared dependency; remove `createRequire` traversal through `@nuxt/eslint-config`. Keep the rule test configuration passing with Vue template comment directives.
- **F13 Playwright auth assertions:** In `test/e2e/auth-layout.spec.ts`, inspect all card anchors, assert expected link hrefs per auth route (`/sign-in` and its error state: `/password-reset`, `/sign-in-with-email`, `/install`; `/sign-up`: `/sign-in`; `/password-reset`: `/sign-in`; `/sign-in-with-email`: `/sign-in`, `/password-reset`; `/email-verified`: `/sign-in`), assert exact visible input counts (sign-in/error 2, password-reset 1, sign-in-with-email 1, password-update 1, others 0), exact separator group counts (sign-in/error 2, sign-in-with-email 1, others 0), assert every non-button anchor has `link hover:link-primary inline-flex items-center whitespace-nowrap` and single-line geometry, and require `submitToLinksGap` to be non-null and at least 8 on routes that have both `.card-actions` and `AuthCardLinks` (sign-in, error state, password-reset, sign-in-with-email); `/password-update` has `.card-actions` without links and is excluded.
- **F14 modal tests:** Add component tests for every missing-data page pattern: event remove-movie and watch-list remove-movie conditional boxes (absent when data false), admin delete/send-verification conditional boxes (absent when data false), bare loading outside `.modal-box`, loading box inside `UiModalBox`, `prose=false` absence, and non-Escape key no-op on `UiModal`.
- **F15 config severity:** In `ui-primitives-eslint.spec.ts` config checks, assert each active rule severity is error (`2` or `"error"`) and the primitive folder absence checks remain.
- **F16 directive lines:** Return full lint messages in `require-disable-reason` tests and assert exact reported line for each bare directive form in Vue template and JS/JSX samples.
- **F17 text-field tests:** Assert default slot DOM order after hint/error content (compareDocumentPosition or child order) and add `errors: []` asserting no error node, no `input-error`, and no `aria-invalid`.
- **F18 toggle label:** Assert label element contains the checkbox input (and label click toggles if supported by DOM environment), proving implicit association.
- **F19 add-event target:** Change `src/pages/events/add-event.vue` `close-to` from `/events/` to `/events`.

## Data and interface shapes

- `UiTextField`/`UiSelect` emit `blur` once with the native `Event`; caller `onBlur` listener is invoked once through Vue's event listener path. `UiInput` keeps its internal callback prop.
- `UiTextField` native input class is `clsx("input w-full", {"input-error": ...}, props.class)`.
- `UiModal` recognizes valid `closeTo` values and emits `close` on invalid target or failed navigation; catalog demos use `@close`.
- Lint token matcher applies after stripping Tailwind variant prefixes and exempts the four select user-select utilities; call expression arguments are scanned for class strings.

## Test cases

1. TextField/Select blur listener runs once with the native event; `blur` emitted once.
2. TextField caller class lands on input.
3. useFieldMeta behavior covered via TextField, Select, FileInput id/hint/error/aria tests.
4. Catalog bindings compile; Playwright catalog smoke still returns 200 markers and modal demos close (component/DOM test or dev smoke).
5. UiModal invalid `closeTo` and rejected `navigateTo` emit `close`; non-Escape key does nothing; backdrop close button appears for invalid/missing target.
6. Lint rule tests: `hover:btn-primary`, `sm:input-error`, `dark:modal-box`, `clsx("btn btn-primary")` fail; `select-none`, `select-text`, `select-all`, `select-auto` pass; bare and reasoned disable directives report correct lines; ordinary `eslint-disable` copy passes.
7. Modal tests cover event/watch-list remove-movie conditional box absence, admin missing-data box absence, loading box inside UiModalBox, bare loading, `prose=false`, and non-Escape key.
8. Playwright auth layout tests assert route-specific links, input counts, separator counts, non-empty arrays, link classes/single-line geometry, and non-null submit-to-links gap only on routes with both `.card-actions` and `AuthCardLinks`.
9. TextField slot order and `errors: []`; Toggle label contains input.
10. Add Event modal `close-to="/events"`.

## Verification commands

- `pnpm test` all component/unit tests, including new assertions.
- `pnpm typecheck`
- `pnpm lint`
- `pnpm build`
- `pnpm exec prettier --check pnpm-lock.yaml`
- `pnpm test:e2e` (21 tests) with updated assertions.
- Built server `/dev/ui` 404 and dev `/dev/ui` 200 marker smoke; targeted Cypress movie-dto-ui 19/19 and previously passing specs; record any environment-gated pending/failure.

## Docs and generated updates

- Update `docs/agents/ui-guidelines.md` exception references to current selectors/lines and note select utility exemptions and variant-prefix matching.
- After this revision passes its challenge, set this revision `status: active` and update original spec frontmatter status to `superseded` in the same commit/record transition.
- Add `eslint-plugin-vue` devDependency if needed for rule tests.
- Update `docs/reports/write-spec-2026-12-31-primitive-first-ui-review-1.report.json` and review-fix commit/report evidence.

## Rollback and stop points

Revert the review-fix commit if any fix regresses previous checks; stop and route to planning only if a fix changes approved plan behavior or scope. No database/API changes.

## Open gaps

None.
