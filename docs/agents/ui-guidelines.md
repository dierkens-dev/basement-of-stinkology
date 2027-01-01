# Primitive-first UI guidelines

Use these rules for any Nuxt, Vue, Tailwind v4, or DaisyUI UI change in this repository.

## Core rules

1. Never hand-roll a raw `<input>`, `<button>`, `<select>`, or `<textarea>` outside `src/components/ui/`. Use the matching `Ui*` primitive.
2. Never add DaisyUI control or modal classes (`btn`, `btn-*`, `input`, `input-*`, `select`, `select-*`, `textarea`, `textarea-*`, `file-input`, `file-input-*`, `toggle`, `toggle-*`, `checkbox`, `checkbox-*`, `radio`, `radio-*`, `range`, `range-*`, `modal`, `modal-*`, `modal-box`, `modal-backdrop`, `modal-action`) outside `src/components/ui/`. Use typed primitive props and Tailwind layout utilities for positioning and spacing.
3. Add or extend a primitive before using a new control shape. Extend the shared primitive with a prop, slot, state, and test rather than forking a one-off in a page.
4. Preserve existing `data-cy` markers on the same semantic element. Add new markers when a test or review needs them.
5. Keep pending, empty, and error states explicit on pages and feature components. Reuse the existing loading, alert, and empty-state patterns unless the feature has a documented state contract.
6. Make a page-level layout a primitive when the same layout and accessibility contract appears in multiple places, has behavior worth testing once, or would otherwise duplicate control markup. One-off composition stays in the page.

## Primitive folder and naming

- Shared interactive primitives live in `src/components/ui/` and auto-import as `Ui*` (`UiButton`, `UiTextField`, `UiModal`, and so on).
- Auth layout patterns live in `src/components/auth/` (`AuthCard*`).
- Movie feature components live in `src/components/movie/`.
- Typography helpers `H1` through `H6` and `P` remain at `src/components/` as typography primitives.
- Page and feature components may compose primitives but do not own raw controls or DaisyUI control or modal classes.

## Control contract

Every control primitive documents and tests its contract:

- **Width:** form controls fill their container. `UiInput`, `UiTextField`, `UiSelect`, and `UiFileInput` provide full-width behavior; callers do not add missing width classes.
- **Label association:** labels use `for` and controls use a matching `id`. `UiTextField`, `UiSelect`, and `UiFileInput` use an explicit `id`, then `name`, then a stable generated id.
- **Hint and error:** `description` and `errors` render with ids and wire `aria-describedby`; errors also set `aria-invalid="true"` and `input-error`/`select-error`. Errors accept a string or string array.
- **Disabled and loading:** disabled controls set the native `disabled` attribute. `UiButton` and `UiSubmitButton` accept `loading`, render the spinner, hide the label, set `aria-busy="true"`, and disable interaction.
- **Focus ring and tokens:** primitives own DaisyUI classes and focus behavior. Variants, sizes, and shapes use typed props. Tailwind layout utilities may stay in `class`; DaisyUI control classes may not.
- **Slots and attributes:** default slots render as expected. `data-cy`, `aria-*`, `id`, and listeners forward to the native control or the documented root element.

## Primitive inventory

### Form and action primitives (`src/components/ui/`)

| Primitive        | Purpose and contract                                                                                                                                                                                                                                                                                                  | States and notes                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UiButton`       | Native action button. Props: `variant` (`default`, `plain`, `primary`, `secondary`, `accent`, `success`, `error`, `ghost`, `outline`), `size` (`default`, `sm`, `lg`), `shape` (`default`, `circle`, `square`), `block`, `loading`, `disabled`, `type`, `class`, `id`. Defaults `type="button"`, `variant="default"`. | `plain` renders no `.btn` tokens and keeps caller layout classes for list/menu actions. Styled disabled adds `btn-disabled`. Loading sets disabled, spinner, hidden label, and `aria-busy`.                                                                                                                                                                                                                           |
| `UiButtonLink`   | NuxtLink action styled with the same visual props as `UiButton` plus `to`. No native `type` or disabled attribute.                                                                                                                                                                                                    | Resolves `NuxtLink` from Nuxt or the component test stub. Supports `plain`, size, shape, and block.                                                                                                                                                                                                                                                                                                                   |
| `UiSubmitButton` | Form submit button composing `UiButton`. Defaults `type="submit"` and `variant="primary"`. Accepts variant, size, shape, block, loading, disabled, class, and id.                                                                                                                                                     | Loading keeps submit type and disables. Use for all form submits.                                                                                                                                                                                                                                                                                                                                                     |
| `UiFormControl`  | Vertical field wrapper with `flex flex-col mb-3` and merged `class`.                                                                                                                                                                                                                                                  | Accepts default slot and forwarded attrs.                                                                                                                                                                                                                                                                                                                                                                             |
| `UiLabel`        | Real `<label class="label">` with `for` and span-wrapped slot.                                                                                                                                                                                                                                                        | Preserve label association through `for` and the control `id`.                                                                                                                                                                                                                                                                                                                                                        |
| `UiInput`        | Native input primitive with `input w-full`, `autoFocus`, `type`, `name`, `value`, `disabled`, `onInput`, `onBlur`, and attrs forwarding.                                                                                                                                                                              | Used by `UiTextField`; aria attributes and data attributes go to the input.                                                                                                                                                                                                                                                                                                                                           |
| `UiTextField`    | Complete field primitive: label, description hint, string/array errors, id derivation, input props, `update:value` and `blur` behavior, legacy `input` emit and `inputValue` compatibility.                                                                                                                           | Hint and error ids, `aria-describedby`, `aria-invalid`, `input-error`, disabled and full width. Default slot renders after hint/error.                                                                                                                                                                                                                                                                                |
| `UiSelect`       | Select field with label, description, errors, `autoFocus`, `disabled`, `onChange`, `name`, `value`, `onBlur`, option slot, id derivation, and update/blur emits.                                                                                                                                                      | Full width `select w-full`, error id/aria wiring, `select-error`.                                                                                                                                                                                                                                                                                                                                                     |
| `UiToggle`       | Checkbox toggle in a `label.label.cursor-pointer.gap-2` wrapper. Props: `modelValue`, `label`, `name`, `id`, `disabled`; emits `update:modelValue` with boolean.                                                                                                                                                      | Caller `class`, `data-cy`, and aria attrs land on the checkbox input and merge with `toggle`.                                                                                                                                                                                                                                                                                                                         |
| `UiFileInput`    | File input with optional label, description, string/array errors, `accept`, `name`, `id`, `disabled`, `class`; emits `change` with the native event.                                                                                                                                                                  | Full width `file-input w-full`, id/for, hint/error aria wiring, error div, attrs forwarding to input.                                                                                                                                                                                                                                                                                                                 |
| `UiModal`        | Route dialog shell: `dialog.modal.modal-top.sm:modal-middle` with `modal-open` and `open` when open, `role="dialog"`, `aria-modal="true"`, `tabindex="-1"`. Props: `open` (default true), `closeTo`, `closeLabel` (default `Close Modal`), `class`, `id`; emits `close`.                                              | Renders default slot and backdrop link to `closeTo`, or a close button when absent. Attaches a document keydown handler while open: Escape navigates to `closeTo` or emits `close`; Tab/Shift+Tab traps focus among visible dialog content controls (excluding `.modal-backdrop`); focuses the first content control or the dialog on open. Removes the listener on close/unmount. Never renders `.modal-box` itself. |
| `UiModalBox`     | Conditional modal content box: `.modal-box` with optional `prose`, class, id, and forwarded `data-cy`/aria attrs.                                                                                                                                                                                                     | Render with `v-if` where missing data must omit the box. Loading boxes stay inside; bare loading states stay outside.                                                                                                                                                                                                                                                                                                 |
| `UiModalActions` | `.modal-action` wrapper with class, id, and forwarded attrs.                                                                                                                                                                                                                                                          | Use inside forms or modal content for action rows.                                                                                                                                                                                                                                                                                                                                                                    |

### Auth layout primitives (`src/components/auth/`)

| Primitive         | Contract                                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthCard`        | Card shell with `w-[calc(100%-2rem)] max-w-lg mx-auto my-6` gutters and card styling.                                                                                                                                                 |
| `AuthCardBody`    | Card body wrapper; content uses full-width form primitives.                                                                                                                                                                           |
| `AuthCardTitle`   | Auth card heading styling.                                                                                                                                                                                                            |
| `AuthCardActions` | `card-actions mb-3 flex flex-col items-start gap-3`; stacks submit action and link block with 12px vertical gap.                                                                                                                      |
| `AuthCardLinks`   | `flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-1`; text links use `link hover:link-primary inline-flex items-center whitespace-nowrap` and separator groups use `inline-flex items-center gap-2 whitespace-nowrap`. |

### Typography and feature components

- Typography primitives: `H1`, `H2`, `H3`, `H4`, `H5`, `H6`, and `P` in `src/components/`. They are non-interactive and not exempt from control rules.
- Feature components (documented, not lint-exempt): `HomeHub` (home loading, empty, error, retry, preview, and links), `PublicHeader` (public navigation and disclosure summary exception), `PublicFooter`, `PublicLanding`, `Toast` (uses `UiButton`), `movie/Card`, `movie/WatchProviders`, and `movie/AddMovie` (uses field, button, and modal primitives).

## UX audit test markers

Additive layout/test markers used by the Playwright UX audit suite. Keep them on the same semantic elements when editing these components; they are not styling hooks.

- `data-ux-card`: movie card root; reports `new` badge and card child containment.
- `data-ux-scroll="horizontal"`: intentional horizontal scroll container (for example the admin users table wrapper); descendants are exempt from nested/page horizontal overflow checks.
- `data-ux-fixed-actions`: fixed bottom action control or container; fixed-action clearance checks overlap at maximum scroll.
- `data-ux-hover-only`: card action container hidden until hover/focus; touch layouts must expose it.
- `data-ux-fixed-header`: fixed signed-in navbar; checked against main content top.
- `data-ux-main-content`: layout content wrapper whose first visible child is compared with the fixed header.
- `data-cy="movie-new-badge"`, `data-cy="event-stats-<slug>"`, `data-cy="avatar-upload-input"`, `data-cy="backdrop-upload-input"`, per-user `data-cy="admin-user-edit-<id>"` / `admin-user-delete-<id>` / `admin-user-send-verification-<id>`, and other existing/new `data-cy` markers remain stable target identities for report baselines; do not rely on Vue-generated `useId` values or positional row selectors.

## States

- Pending, empty, and error states are required for new pages and feature components. Use spinner/loading markup for pending, a clear message for empty, and an alert with a retry action where recovery is possible.
- Modal pending and error states follow the page pattern: conditional `UiModalBox` for content or a loading box, bare loading where the route modal already uses it, and no `.modal-box` when data is missing.
- Do not hide a failed state behind an empty message or a silent disabled control.

## Lists and repeated markup

List containers and rows are full width with `min-w-0` and `max-w-full` where content can overflow. Each row keeps fixed columns fixed and lets the flexible content column shrink and wrap. Loading, empty, and error states belong to the list surface, not individual rows. When the same feature list markup appears in multiple places, extract a feature component or shared primitive and add tests; the movie search-result extraction remains a follow-up on #362.

## Lint rules and exceptions

`eslint.config.mjs` enables these repo-local rules from `eslint-rules/ui-primitives.mjs` for `src/**/*.{vue,tsx}`:

- `ui-primitives/no-raw-controls`: rejects raw `input`, `button`, `select`, and `textarea`. Static `type="hidden"` inputs pass.
- `ui-primitives/no-control-classes`: rejects banned DaisyUI control and modal class tokens outside `src/components/ui/`, including variant-prefixed tokens such as `hover:btn-primary` or `dark:modal-box`. Tailwind `select-none`, `select-text`, `select-all`, and `select-auto` utilities are allowed.
- `ui-primitives/require-disable-reason`: rejects any `eslint-disable`, `eslint-disable-line`, or `eslint-disable-next-line` directive without a non-empty `-- <reason>` description, inspecting comment directives rather than raw source text.

The two control rules are disabled for `src/components/ui/**`; `require-disable-reason` still applies to source files. Allowed inline exceptions with reasons are limited to the current disclosure triggers and drawer toggle:

- `src/layouts/default.vue` `input#main-nav-drawer.drawer-toggle`: DaisyUI drawer checkbox requires a raw checkbox input.
- `src/layouts/default.vue` `label[for="main-nav-drawer"].btn`: drawer trigger label needs a `label for` target.
- `src/layouts/default.vue` Watch Lists `summary`: dropdown disclosure uses `<summary>`.
- `src/layouts/default.vue` avatar dropdown `label`: trigger label uses `label` focus behavior.
- `src/components/PublicHeader.vue` mobile menu `summary`: disclosure uses `<summary>`.

Any new exception needs an inline disable with a clear reason and must be added to this list with review justification. Never disable a rule globally or with a bare directive.

## Review checklist

- Does every control use a primitive, and does every new page avoid raw controls and banned classes?
- Was an existing primitive extended instead of a page-level copy created?
- Are label, hint, error, disabled, loading, full-width, and width contracts tested where relevant?
- Are pending, empty, and error states present and recoverable?
- Are existing `data-cy` markers preserved and new ones purposeful?
- Are lint exceptions documented with reasons and listed above?
- If a primitive was added or changed, are its component tests, inventory table, and `/dev/ui` catalog entry updated?

## Dev catalog

Run `pnpm dev`, open `/dev/ui`, and inspect every primitive and its states. The page uses a local-only modal demo for normal, missing-data, and loading modal states plus an auth card wrapping example; its Modal section includes the focus/Escape contract copy (`data-cy="dev-ui-modal-contract"`). The route is guarded by `import.meta.dev`, sets `auth: false` and `layout: false`, and returns 404 in a built production server.
