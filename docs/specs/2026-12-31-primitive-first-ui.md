---
title: Add primitive-first UI guidelines, component catalog, and lint enforcement
status: superseded
date: 2026-12-31
---

# Add primitive-first UI guidelines, component catalog, and lint enforcement

## Source

- **Ticket:** [#362](https://github.com/dierkens-dev/basement-of-stinkology/issues/362), direct ticket with `Source artifact: None`; linked #358; epic #365.
- **Plan:** `docs/plans/2026-12-31-primitive-first-ui.md` (active, approved by Chris on 2026-12-31 after challenge round 4 passed with confidence 90).
- **Approval:** Chris replied "Approved" on 2026-12-31, approving this spec for implementation; status set `active`.
- **Glossary and ADRs:** `GLOSSARY.md` unchanged; ADRs 0001 through 0003 unchanged. No new glossary term or ADR.

## Change summary

Create `src/components/ui/` as the primitive folder and migrate all shared controls and the route modal into it with typed, tested contracts. Add `UiButton` (`variant`, `size`, `shape`, `block`, `loading`, `disabled`, including `variant="plain"`), `UiButtonLink`, `UiSubmitButton` (defaults to primary), `UiInput`, `UiLabel`, `UiFormControl`, `UiTextField`, `UiSelect`, `UiToggle`, `UiFileInput`, `UiModal`, `UiModalBox`, and `UiModalActions`. Move existing root primitives there and remove the obsolete files.

Update the auth card components for #358 (page gutter, full-width fields, action spacing, link wrapping) and migrate every raw control and DaisyUI control/modal class in non-primitive UI to the primitives while preserving current visuals, behavior, and `data-cy` markers. Add `@vue/test-utils`, `happy-dom`, and `@vitejs/plugin-vue-jsx` for component tests; add a dev-only `/dev/ui` catalog page; write `docs/agents/ui-guidelines.md` and `.agents/skills/primitive-first-ui/SKILL.md`; add repo-local ESLint rules that reject new raw controls and control classes outside `src/components/ui/`.

## Code touchpoints

### Primitive files and deletions

- Create `src/components/ui/Button.tsx`, `ButtonLink.tsx`, `SubmitButton.tsx`, `Input.tsx`, `Label.tsx`, `FormControl.tsx`, `TextField.tsx`, `Select.tsx`, `Toggle.tsx`, `FileInput.tsx`, `Modal.tsx`, `ModalBox.tsx`, and `ModalActions.tsx`.
- Delete `src/components/Button.tsx`, `src/components/SubmitButton.tsx`, `src/components/Input.tsx`, `src/components/Label.tsx`, `src/components/FormControl.tsx`, `src/components/TextField.tsx`, `src/components/Select.tsx`, and `src/components/Modal.tsx` after moving their responsibilities. Keep `H1.tsx` through `H6.tsx`, `P.tsx`, `Toast.vue`, layout components, and `movie/*` in place.
- Use explicit imports from `"vue"` and `"@vueuse/core"` inside `src/components/ui/*.tsx` and inside `src/components/auth/Card.tsx`, `CardActions.tsx`, and `CardLinks.tsx` instead of relying on Nuxt auto-import globals, so component tests can mount those files under Vitest without Nuxt transform. Nuxt auto-imports the `ui/` files as `Ui*` from the folder path.

### Auth components and pages

- Update `src/components/auth/Card.tsx`, `CardActions.tsx`, and `CardLinks.tsx`; keep `CardBody.tsx` and `CardTitle.tsx` unless a class adjustment is required for width.
- Update auth pages to use `UiTextField`, `UiSubmitButton`, `UiButton` for buttons, and `UiButtonLink` for button-styled links such as the sign-up Sign In link: `src/pages/sign-in.vue`, `sign-up.vue`, `password-reset.vue`, `password-update.vue`, `sign-in-with-email.vue`, and `email-verified.vue` where links or controls apply. Keep text action links as `NuxtLink` with `class="link hover:link-primary inline-flex items-center whitespace-nowrap"`; they are text links, not `UiButtonLink` controls.
- In `sign-in.vue` and `sign-in-with-email.vue`, group each separator text with the following link inside one `<span class="inline-flex items-center gap-2 whitespace-nowrap">` item so `or` cannot orphan when the links wrap. `password-reset.vue` has no separator to group.

### All non-primitive control migration files

Migrate every raw control tag and `btn*` class in these UI files to the listed primitives. Preserve all existing `data-cy` values on the same semantic elements where possible.

- Components: `src/components/HomeHub.vue` (`UiButton`, `UiButtonLink`), `src/components/PublicHeader.vue` (`UiButtonLink`; keep the summary trigger exception), `src/components/PublicLanding.vue` (`UiButtonLink`), `src/components/Toast.vue` (`UiButton`), `src/components/movie/AddMovie.vue` (`UiTextField`, `UiButton`, `UiSubmitButton`, `UiModal`, `UiModalBox`, `UiModalActions`).
- Layout: `src/layouts/default.vue` (`UiButton`, `UiButtonLink`; keep documented exceptions for the drawer checkbox, drawer trigger label, Watch Lists summary, and avatar dropdown label).
- Admin pages: `src/pages/admin/users.vue`, `admin/users/delete.vue`, `admin/users/edit.vue`, `admin/users/invite-user.vue`, `admin/users/send-verification-email.vue`.
- Event pages: `src/pages/events/index.vue`, `events/add-event.vue`, `events/[slug].vue`, `events/[slug]/edit-movie.vue`, `lock-event.vue`, `log-movie.vue`, `remove-movie.vue`, `set-event-active.vue`, `unlock-event.vue`, `upload-backdrop.vue`.
- Member and auth pages: `src/pages/install.vue`, `movies/what-to-watch.vue`, `password-reset.vue`, `password-update.vue`, `sign-in.vue`, `sign-in-with-email.vue`, `sign-up.vue`, `email-verified.vue` where applicable, `users/me/profile.vue`, `users/me/profile/edit.vue`, `users/me/profile/upload-avatar.vue`, `users/me/watch-list.vue`, `users/me/watch-list/remove-movie.vue`.
- `src/pages/password-update.vue:93` keeps the raw hidden input `type="hidden"` as the documented hidden-input exception. `src/pages/events/[slug]/upload-backdrop.vue` and `src/pages/users/me/profile/upload-avatar.vue` use `UiFileInput` and remove their manual error div after moving errors into the primitive.

### Specific current class mappings

- `AddMovie.vue` and `log-movie.vue` search result rows keep `class="flex w-full min-w-0 max-w-full items-center gap-2 p-2"` on `UiButton variant="plain"` and keep their `data-cy` values on the button. No `.btn` token is added.
- `layouts/default.vue` menu refresh buttons become `UiButton variant="plain"` with no `.btn` token and keep `data-cy="refresh-movie-json"` and `data-cy="refresh-movie-json-mobile"` plus disabled binding.
- `admin/users.vue` disabled placeholder becomes `<UiButton disabled shape="circle" size="sm">` with the existing icon and neutral icon class; no `btn-disabled` class is written in the page.
- `what-to-watch.vue` add control becomes `<UiSubmitButton variant="primary" shape="circle" :loading="isSubmitting === movie.themoviedbId" :disabled="isSubmitting === movie.themoviedbId" class="relative text-neutral-content rounded-full w-10 h-10 min-h-fit ring-3 ring-primary ring-offset-base-100 ring-offset-2" ...>`. The `btn` and `btn-*` tokens come only from the primitive.
- `sign-in.vue` Google control becomes `<UiButton variant="outline" block class="mb-3" :disabled="isGoogleSubmitting" ...>`. `what-to-watch.vue` retry and other retry controls use `UiButton` with default type button and `size="sm"`.
- Every `NuxtLink` with `btn` or `btn-*` classes becomes `UiButtonLink` with typed `variant` (`outline` or `ghost` where applicable), `size`, and `shape` props as mapped from the existing classes. Layout classes may stay in `class`.

### Modal migration

- Migrate `src/components/movie/AddMovie.vue`, `src/pages/events/[slug]/log-movie.vue`, and the remaining 14 page modal files named above (16 route modals total) from `<dialog>` to `UiModal` with `UiModalBox` only where current box markup or a loading box renders, and `UiModalActions` for `.modal-action`.
- Each page passes its existing close destination as `closeTo` and keeps `Close Modal` as the backdrop link text; remove per-page `escapeDialog(path)` imports and calls when `closeTo` covers Esc navigation.
- Missing-data states in `src/pages/events/[slug]/remove-movie.vue`, `src/pages/users/me/watch-list/remove-movie.vue`, `src/pages/admin/users/delete.vue`, and `src/pages/admin/users/send-verification-email.vue` keep no `.modal-box` in the DOM. `lock-event.vue`, `unlock-event.vue`, and `set-event-active.vue` keep their bare loading spinner outside `UiModalBox` where they currently render it; pages with a loading box keep it inside `UiModalBox`.

### Tooling, tests, docs, and catalog

- `package.json` and `pnpm-lock.yaml`: add devDependencies `@vue/test-utils`, `happy-dom`, and `@vitejs/plugin-vue-jsx` at compatible current versions.
- `vitest.config.ts`: add the Vue JSX plugin and include `test/unit/**/*.spec.ts` and `test/component/**/*.spec.ts`; keep default `environment: "node"` and put `// @vitest-environment happy-dom` at the top of component spec files.
- `eslint.config.mjs` and new `eslint-rules/ui-primitives.mjs`: register `no-raw-controls`, `no-control-classes`, and `require-disable-reason`; the two control rules apply to `src/**/*.{vue,tsx}` with `ignores: ["src/components/ui/**"]`, while `require-disable-reason` applies to source files.
- New tests: `test/component/button.spec.ts`, `text-field.spec.ts`, `select.spec.ts`, `toggle.spec.ts`, `file-input.spec.ts`, `auth-card.spec.ts`, `modal.spec.ts`, `test/unit/ui-primitives-eslint.spec.ts`, and `test/e2e/auth-layout.spec.ts`. Update `scripts/check-e2e-results.mjs` `EXPECTED_TESTS`.
- New docs and catalog: `docs/agents/ui-guidelines.md`, `.agents/skills/primitive-first-ui/SKILL.md`, `src/pages/dev/ui.vue`, update `AGENTS.md` Agent skills section.
- Existing branch config change `docs/agents/issue-tracker.md` from setup-repo refresh stays as repository configuration; do not undo it.

## Data and interface shapes

### Shared prop and class shapes

```ts
type ButtonVariant =
  | "default"
  | "plain"
  | "primary"
  | "secondary"
  | "accent"
  | "success"
  | "error"
  | "ghost"
  | "outline";
type ButtonSize = "default" | "sm" | "lg";
type ButtonShape = "default" | "circle" | "square";
```

- All primitives keep `defaultProps` (`class`, `id`) where useful and forward `data-cy`, `aria-*`, and listeners to the native control.
- `UiButton` defaults `variant="default"`, `size="default"`, `shape="default"`, `type="button"`, `block=false`, `loading=false`, `disabled=false`.
- Class composition for `UiButton` and `UiButtonLink`:
  - `variant`: `default` -> no extra variant class plus base `btn`; `plain` -> no `btn` and no `btn-*`; `primary`, `secondary`, `accent`, `success`, `error`, `ghost`, `outline` -> base `btn` plus `btn-<variant>`.
  - `size`: `sm` -> `btn-sm`; `lg` -> `btn-lg`; `default` -> no size class.
  - `shape`: `circle` -> `btn-circle`; `square` -> `btn-square`; `default` -> no shape class.
  - `block`: adds `btn-block` for non-plain variants and `w-full` for `plain`.
  - `disabled` on non-plain adds `btn-disabled` and native disabled; `plain` uses only native `disabled`.
  - `loading` adds `disabled`, `aria-busy="true"`, the existing `loading-spinner absolute` spinner with `loading` class while active, and wraps the slot label in a `span` with `invisible` while loading. `UiButton` type stays `button`; `UiSubmitButton` type is `submit` and defaults `variant="primary"`.
- `UiButtonLink` props: `to` (string or route location), `variant`, `size`, `shape`, `block`, `class`, `id`. It renders `NuxtLink` with the same class map as `UiButton` and no native `type` or disabled attributes. It preserves `data-cy` and `aria-*` through NuxtLink. Resolve `NuxtLink` inside `setup` with `resolveComponent("NuxtLink")` and render it through the resolved local reference; component tests register an anchor-rendering `NuxtLink` stub in `global.components` so both the real Nuxt runtime and Vitest resolve the same component without Nuxt auto-import transform.

### Field primitives

```ts
type FieldErrors = string | string[];

interface FieldProps {
  label?: string;
  description?: string;
  errors?: FieldErrors;
  id?: string;
  name?: string;
  disabled?: boolean;
}
```

- `UiTextField` props are `...defaultProps` (`class`, `id`), `label`, `description`, `errors`, and `...inputProps` (`autoFocus`, `type`, `name`, `value`, `disabled`, `onInput`, `onBlur`). `UiSelect` props are `...defaultProps`, `label`, `description`, `errors`, `autoFocus`, `disabled`, `onChange`, `name`, `value`, `onBlur`.
- `UiTextField` and `UiSelect` compute the control id as `props.id || props.name || generatedId` using a stable Vue-generated id fallback. The label `for` and control `id` use that computed id. `hintId = `${controlId}-hint`` when `description` exists; `errorId = `${controlId}-error`` when normalized errors are non-empty. The control gets `aria-describedby` as the space-joined ids present and `aria-invalid="true"` when errors exist. Normalize `errors` with the current string/array logic. Preserve the current behavior: typing or changing emits `update:value`, calls the `onInput` or `onChange` callback, and blur emits `blur`; keep the declared `input` emit and legacy `inputValue` computed property for compatibility, but typing does not emit `input` directly. `UiInput` and `UiSelect` classes include `w-full`; errors add `input-error` or `select-error`.
- `UiInput` props include `autoFocus`, `type`, `name`, `value`, `disabled`, `onInput`, `onBlur`, plus `id` and `class`; class is `clsx("input w-full", className)`.
- `UiLabel` renders a `<label>` with `for`, class `label`, and a span around the default slot. `UiFormControl` renders a div with `flex flex-col mb-3` plus `class` and the default slot.
- `UiSelect` props include `label`, `description`, `errors`, `autoFocus`, `disabled`, `onChange`, `name`, `value`, `onBlur`, plus `id` and `class`; the select class is `clsx("select w-full", {"select-error": errors.length}, className)`. `option` children remain in the default slot.
- `UiToggle` props: `modelValue` boolean default false, `label` string, `name` string, `id` string, `disabled` boolean. Do not declare a `class` prop. Emits `update:modelValue` with boolean. Root is the label with `label cursor-pointer gap-2`; the checkbox input has `toggle`, `type="checkbox"`, `checked={modelValue}`, `name`, `id`, and `disabled`. Use `inheritAttrs: false` and `useAttrs` so caller `data-cy`, `aria-*`, and `class` land on the checkbox input; merge caller `class` with `toggle` through `clsx` on the input, not the wrapper label.
- `UiFileInput` props: `label`, `description`, `errors`, `accept`, `name`, `id`, `disabled`, `class`. Emits `change` with the native Event. Root wrapper has `w-full` and optional `class`; label/description/error markup follows the same id, `for`, `aria-describedby`, and `aria-invalid` contract as `UiTextField`; input has `file-input w-full`, `type="file"`, `accept`, `name`, `id`, `disabled`, and `data-cy`/`aria-*` forwarded through `useAttrs`. Errors render with `text-sm text-error py-2`. No manual error div remains in the two upload pages.

### Modal primitives

- `UiModal` props: `open` boolean default true, `closeTo` optional string or route location, `closeLabel` string default `"Close Modal"`, `class`, `id`. Emits `close`.
  - Resolves `NuxtLink` inside `setup` with `resolveComponent("NuxtLink")` for the backdrop, matching `UiButtonLink`; tests register the same anchor stub in `global.components` and stub `navigateTo` with `vi.stubGlobal`.
  - Renders `<dialog class="modal modal-top sm:modal-middle" class:modal-open={open} open={open}>` plus any passed class; default slot; then `<div class="modal-backdrop bg-black/30">` containing a `NuxtLink` to `closeTo` with `closeLabel` when `closeTo` exists, or a plain button invoking `emit("close")` when it does not. Esc invokes `navigateTo(closeTo)` when `closeTo` exists, otherwise emits `close`. No `.modal-box` is rendered by `UiModal`.
- `UiModalBox` props: `prose` boolean default false, `class`, `id`; renders `<div class={clsx("modal-box", {"prose": prose}, className)}>` with default slot. Forward `data-cy` and `aria-*` attributes to the `.modal-box` root element.
- `UiModalActions` props: `class`, `id`; renders `<div class={clsx("modal-action", className)}>` with default slot. Forward `data-cy` and `aria-*` attributes to the `.modal-action` root element.

### Auth component shapes

- `AuthCard`: root class becomes `card w-[calc(100%-2rem)] max-w-lg mx-auto my-6 bg-base-100 shadow-xl border border-neutral` or equivalent classes that preserve existing card styling while keeping at least 16px side gutter at 320px and 375px and never exceeding `max-w-lg`. Component test asserts the gutter class and Playwright measures card bounds.
- `AuthCardActions`: root class `card-actions mb-3 flex flex-col items-start gap-3` (or equivalent with 12px vertical gap) so the submit action and link block are separate vertical items at all target widths. `AuthCardLinks` is constrained full width inside it.
- `AuthCardLinks`: root class `flex w-full flex-wrap items-center justify-center gap-x-2 gap-y-1`. Text links keep the DaisyUI text link treatment with class `link hover:link-primary inline-flex items-center whitespace-nowrap`; they are not `UiButtonLink`. Page templates wrap separator text and following link in one `<span class="inline-flex items-center gap-2 whitespace-nowrap">` so a separator never separates from its link at a wrap boundary. Component and Playwright tests assert the text-link class includes `inline-flex` and `whitespace-nowrap`, the separator groups contain their adjacent link, and link boxes do not wrap inside a single label.

### Lint rule shapes

- `no-raw-controls` checks Vue template `VElement` nodes and JSX/TSX `JSXOpeningElement` nodes for `input`, `button`, `select`, and `textarea`. Static `type="hidden"` on `input` passes. Reports the offending tag with message naming `src/components/ui/` and the primitive path.
- `no-control-classes` checks static `class` attributes, bound Vue `class` expressions (string literals, template literal chunks, and object keys), and TSX `class`/`className` literals and template chunks/object literals. A token fails when it matches `^(?:btn|input|select|textarea|file-input|toggle|checkbox|radio|range|modal)(?:-[a-z0-9-]+)?$`. Non-matching Tailwind layout and semantic classes pass. Reports the offending token.
- Both rules are disabled for `src/components/ui/**` through ESLint config `ignores`. Hidden inputs are allowed by the rule itself. Documented inline disables are allowed in `src/layouts/default.vue` (drawer checkbox, drawer trigger label, Watch Lists summary, avatar dropdown label) and `src/components/PublicHeader.vue` (mobile menu summary), each containing a short reason comment.
- Add a third repo-local rule `require-disable-reason` in the same plugin, active for `src/**/*.{vue,tsx}`. It scans the source text for `eslint-disable`, `eslint-disable-line`, and `eslint-disable-next-line` directive comments and reports any directive without a non-empty `-- <reason>` description. This makes the documented-reason exception contract enforced instead of advisory: a bare inline disable fails, and an inline disable with `-- reason` passes.
- Rule tests use `vue-eslint-parser` for Vue templates and Espree with `ecmaFeatures: { jsx: true }` for JSX rule samples; `eslint` API config inspection confirms `src/components/ui/**` files do not receive the two control rules while `require-disable-reason` still applies to source files. A documented inline disable with a reason passes; a bare inline disable fails `require-disable-reason`.

### Catalog route shape

- `src/pages/dev/ui.vue` uses `definePageMeta({ auth: false, layout: false })`. At the top of setup, when `!import.meta.dev`, throw `createError({ statusCode: 404, statusMessage: "Page Not Found" })` before rendering any demo.
- Page root carries `data-cy="dev-ui"`. Sections carry `data-cy="dev-ui-buttons"`, `dev-ui-fields"`, `dev-ui-toggle"`, `dev-ui-file-input"`, `dev-ui-modal"`, and `dev-ui-auth"`. Sections render every variant/size/shape/loading/disabled state, field hint/error/disabled states, a local toggle state, and a file input example. The modal section includes three local-state demos: normal `UiModal` with `UiModalBox` and `UiModalActions` (`data-cy="dev-ui-modal-normal"` opener), missing-data `UiModal` with no `UiModalBox` (`data-cy="dev-ui-modal-missing"`), and loading `UiModal` with a bare loading state outside the box (`data-cy="dev-ui-modal-loading"`). Each demo uses a local ref and closes through `closeTo="/dev/ui"` or a local close handler without navigating away. The auth section shows an `AuthCard` with `AuthCardLinks` wrapping examples. The guidelines inventory documents every feature component (`HomeHub`, `PublicHeader`, `PublicFooter`, `PublicLanding`, `Toast`, `movie/Card`, `movie/WatchProviders`, `movie/AddMovie`) with its purpose, composed primitives, and non-exempt status, in addition to every `src/components/ui/*` entry, `AuthCard*`, and `H1` through `H6`/`P`.

## Test cases

1. **`UiButton` default and visual props** (`test/component/button.spec.ts`): renders a native `button` with `type="button"`, class `btn`, slot text, and forwarded `id`/`data-cy`/`aria-label`. Each variant maps to expected `btn`/`btn-<variant>` classes; `plain` contains no `btn`, `btn-*`, or `btn-disabled` and preserves caller `class="flex w-full min-w-0 items-center gap-2 p-2"`. Size `sm`/`lg`, shape `circle`/`square`, and `block` map to `btn-sm`/`btn-lg`/`btn-circle`/`btn-square`/`btn-block`, with `block` adding `w-full` for `plain`.
2. **`UiButton` disabled and loading** (`button.spec.ts`): disabled button has `disabled` and `btn-disabled`, and a click does not call the handler. Loading button has `disabled`, `aria-busy="true"`, spinner with `loading-spinner` and `loading`, label span with `invisible`, and still `type="button"`; click does not fire. Caller `onClick` works when enabled.
3. **`UiSubmitButton` primary default and overrides** (`button.spec.ts`): default renders `type="submit"` with `btn btn-primary`; custom `variant="outline"`, `size="sm"`, `shape="circle"`, `block`, `loading`, and `disabled` forward to `UiButton`; loading keeps submit type and disables.
4. **`UiButtonLink` rendering** (`button.spec.ts`): with an anchor-rendering `NuxtLink` stub registered in `global.components`, renders the href from `to`, slot, `data-cy`, and the same class mapping as `UiButton` for variant, size, shape, block, and `plain`; no native `type` attribute is rendered.
5. **`UiTextField` label, hint, and error wiring** (`test/component/text-field.spec.ts`): with `name="email"`, `label="Email"`, and `description="Use your invite email"`, input id is `email`, label `for` is `email`, input has class `input w-full`, description has id `email-hint`, and input `aria-describedby="email-hint"` with no `aria-invalid`. With `errors="Required"`, error div has id `email-error`, text `Required`, input has `input-error`, `aria-invalid="true"`, and `aria-describedby` contains both `email-hint` and `email-error`. Array errors join with spaces. Explicit `id="custom"` wins over name; missing id and name still generate one matching id and label `for`. Disabled input has `disabled`.
6. **`UiTextField` events, slot, and normalization** (`text-field.spec.ts`): typing emits `update:value` and calls `onInput` without asserting a direct `input` emit, matching current behavior; blur emits `blur`; empty string/array errors render no error node and no `input-error`; default slot renders after error/hint content. `autoFocus`, `type`, `name`, `value`, `onInput`, and `onBlur` props forward to the native input.
7. **`UiSelect` contract** (`test/component/select.spec.ts`): label/id/for, `select w-full` class, hint and error ids plus `aria-invalid`/`aria-describedby`, `select-error`, disabled attr, option slot rendering, and `update:value`/`blur` emits match the field contract.
8. **`UiLabel` and `UiFormControl`** (`text-field.spec.ts`): label renders `<label class="label" for="x">` with span-wrapped slot; form control renders `flex flex-col mb-3` with merged caller class and slot.
9. **`UiToggle` contract** (`test/component/toggle.spec.ts`): label text renders; input is `type="checkbox"` with class `toggle`; `data-cy` and caller `class="extra-toggle"` land on the input merged with `toggle`, not on the wrapper label; checking emits `update:modelValue` true and unchecking false; changing `modelValue` updates checked; disabled disables input; label wrapping input associates them.
10. **`UiFileInput` contract** (`test/component/file-input.spec.ts`): with label/description/errors, input has `type="file"`, class `file-input w-full`, matching id/for, `accept`, `disabled`, `aria-invalid`, `aria-describedby`, and `data-cy` on input; error div has error id/text; firing change emits `change` with the event; no error node when errors empty.
11. **Auth card contracts** (`test/component/auth-card.spec.ts`): `AuthCard` includes the gutter class and card styling with slot; `AuthCardActions` has flex-col/gap classes and slot; `AuthCardLinks` has flex-wrap/justify-center classes, slot, and renders multiple text links with class `link hover:link-primary inline-flex items-center whitespace-nowrap`, separator groups with `inline-flex items-center gap-2 whitespace-nowrap`, and no internal wrapping classes on the link text.
12. **`UiModal` shell, backdrop, and Esc** (`test/component/modal.spec.ts`): with an anchor-rendering `NuxtLink` stub registered in `global.components`, default renders `dialog.modal.modal-open.modal-top.sm:modal-middle` with `open`, default slot, and backdrop link to `closeTo` with default or custom `closeLabel`; `open=false` removes `modal-open` and open attr; pressing Escape calls `vi.stubGlobal` `navigateTo(closeTo)`; it never renders `.modal-box` itself.
13. **`UiModal` missing route and `UiModalBox` states** (`modal.spec.ts`): without `closeTo`, backdrop click emits `close` and Esc emits `close` without calling `navigateTo`; `UiModalBox` renders `.modal-box` with `prose` only when true, default slot, and forwarded `data-cy`/`aria-*`; a parent conditional test confirms when `v-if` is false, `dialog .modal-box` count is 0 for both remove-movie modal patterns (event and watch-list) and admin missing-data patterns; a bare loading div renders inside `UiModal` without creating `.modal-box`; a loading-box pattern keeps `.modal-box` inside `UiModalBox`.
14. **`UiModalActions`** (`modal.spec.ts`): renders `.modal-action` with caller class, default slot, and forwarded `data-cy`/`aria-*`.
15. **ESLint `no-raw-controls` Vue templates** (`test/unit/ui-primitives-eslint.spec.ts`): input, button, select, and textarea in a Vue template each fail with the tag name; `<input type="hidden" name="code">` passes; a primitive folder config check shows no rule error for `src/components/ui/Example.tsx`; an inline disable with a reason on a raw button passes.
16. **ESLint `no-raw-controls` JSX/TSX** (`ui-primitives-eslint.spec.ts`): `<button />`, `<input />`, `<select />`, `<textarea />` fail; `<input type="hidden" />` passes; `<UiButton />` passes; inline disable with reason passes.
17. **ESLint `no-control-classes` Vue** (`ui-primitives-eslint.spec.ts`): static `class="btn btn-primary"`, `class="input w-full"`, `class="modal-box"`, `:class="{ 'toggle': active }"`, and template literal tokens fail; `class="flex w-full p-2 link link-hover"` passes; inline disable with reason passes.
18. **ESLint `no-control-classes` JSX/TSX** (`ui-primitives-eslint.spec.ts`): `class="btn btn-sm"`, `className="modal-backdrop"`, and template literal `btn-circle` fail; `class="flex w-full"` and `className="card-body"` pass; inline disable with reason passes.
19. **Playwright auth layout at 320x568** (`test/e2e/auth-layout.spec.ts`): guest opens `/sign-in`, `/sign-in?error=CredentialsSignin`, `/sign-up`, `/password-reset`, `/sign-in-with-email`, `/password-update?oobCode=test`, and `/email-verified`; each responds and renders; document `scrollWidth <= viewport width`; card has at least 12px computed side gutter and stays within viewport; visible non-hidden inputs fit the card content width within 2px and stay inside the card; action links and separator groups stay inside the card, links are not clipped, and no separator sits alone; submit button and links below it have at least 8px vertical gap. Each text action link has class tokens `link`, `hover:link-primary`, `inline-flex`, `items-center`, and `whitespace-nowrap`, has `getClientRects().length === 1`, and has `scrollWidth <= clientWidth + 1` so it does not wrap inside its own label; each `or` separator is inside a `span.inline-flex` group that contains an adjacent `a` link, with `group.getClientRects().length === 1` and `group.scrollWidth <= group.clientWidth + 1`.
20. **Playwright auth layout at 375x812** (`auth-layout.spec.ts`): same assertions at 375x812, including link class tokens, single-line link geometry, and separator-group containment for the Add to Home Screen link.
21. **Playwright auth layout at 768x1024** (`auth-layout.spec.ts`): same assertions at 768x1024, including link class tokens, single-line link geometry, and separator-group containment; card stays max-width constrained and inputs fill content width.
22. **Playwright auth layout at 1280x800** (`auth-layout.spec.ts`): same assertions at 1280x800, including link class tokens, single-line link geometry, and separator-group containment.
23. **ESLint rule config and primitive folder exemption** (`ui-primitives-eslint.spec.ts`): `ESLint.calculateConfigForFile` confirms `no-raw-controls`, `no-control-classes`, and `require-disable-reason` are active for `src/pages/sign-in.vue` and `src/components/HomeHub.vue`; the two control rules are absent for `src/components/ui/Button.tsx` while `require-disable-reason` still applies to source files; this is a test assertion, not a repository-wide disable.
24. **ESLint `require-disable-reason`** (`ui-primitives-eslint.spec.ts`): cover all three directive forms in both Vue template comments and JS/JSX comments: `<!-- eslint-disable-next-line ui-primitives/no-raw-controls -->` and `<!-- eslint-disable ui-primitives/no-raw-controls -->` fail bare in a Vue template and pass with `-- DaisyUI drawer toggle needs raw input`; `// eslint-disable-next-line ui-primitives/no-control-classes` and `// eslint-disable-line ui-primitives/no-control-classes` fail bare in a JSX sample and pass with `-- keep disclosure summary style`; block `/* eslint-disable ui-primitives/no-control-classes */` fails bare and passes with `-- keep disclosure summary style`. Every failing directive reports the directive line, and every reason-bearing directive passes.

## Verification commands

- `pnpm install` after adding the three devDependencies; confirm `pnpm-lock.yaml` updates only for those dependencies and resolved versions work with Node 24.24.0 in CI and local Node 26.5.0.
- `pnpm test` after each slice and at the end. Expected: existing 29 files / 220 tests plus new component and ESLint rule tests all pass.
- `pnpm typecheck`
- `pnpm lint` (must pass on the cleaned tree with the new rules active)
- `pnpm build`
- `pnpm test:e2e` with Docker and Playwright Chromium available; `scripts/check-e2e-results.mjs` has `EXPECTED_TESTS` updated by 4 for `auth-layout.spec.ts` from 17 to 21. Record any environment failure separately from code failure.
- Targeted Cypress checks with a running app and existing credentials/session where available: `pnpm exec cypress run --spec cypress/e2e/movie-dto-ui.cy.ts`, `add-movie.cy.ts`, `log-movie.cy.ts`, `what-to-watch.cy.ts`, `remove-movie-modal.cy.ts`, `profile-access.cy.ts`, `public-shell.cy.ts`, `auth.cy.ts`, `home.cy.ts`, `home-preview.cy.ts`, `movie-refresh.cy.ts`, `install.cy.ts`, `events-states.cy.ts`, `auth-recovery.cy.ts`; record credential/token-gated pending specs without changing them.
- Built-server production guard check: build the app, start `node --env-file=.env .output/server/index.mjs` on a spare port (for example `PORT=3456 node --env-file=.env .output/server/index.mjs` in the background), wait for `GET /` readiness, assert `GET /dev/ui` returns HTTP 404, then stop the server. `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3456/dev/ui` must print `404`.
- Dev catalog smoke: run `pnpm dev --port 3457` in the background if needed, fetch `http://127.0.0.1:3457/dev/ui`, assert 200 and `data-cy="dev-ui"` plus section markers; stop the dev server. Do not leave long-running processes after validation.
- Grep verification before the lint gate: no raw `<input>`/`<button>`/`<select>`/`<textarea>` outside `src/components/ui/` except `src/layouts/default.vue` drawer checkbox and hidden inputs; no `btn*`, `input*`, `select*`, `textarea*`, `file-input*`, `toggle`, `checkbox`, `radio`, `range`, or `modal*` tokens outside `src/components/ui/` except documented inline-disable lines.

## Docs and generated updates

- Add `docs/agents/ui-guidelines.md` with the primitive-first rule, control contract, mandatory pending/empty/error states, page-layout-to-primitive criteria, folder and naming convention, primitive inventory with every `src/components/ui/*` entry plus `AuthCard*` and `H1` through `H6`/`P`, feature component inventory (`HomeHub`, `PublicHeader`, `PublicFooter`, `PublicLanding`, `Toast`, `movie/Card`, `movie/WatchProviders`, `movie/AddMovie`) with purpose/composed primitives/non-exempt status, lint rules and exceptions list including `require-disable-reason`, list pattern contract, catalog instructions, and review checklist.
- Add `.agents/skills/primitive-first-ui/SKILL.md` with frontmatter `name` and `description`, the workflow to inspect guidelines/inventory, extend a primitive before use, add tests, update catalog, run verification, and document exceptions.
- Update `AGENTS.md` Agent skills section to link `docs/agents/ui-guidelines.md` and `.agents/skills/primitive-first-ui/SKILL.md`.
- Add `src/pages/dev/ui.vue` catalog with the `data-cy` markers and demo states listed above, including normal, missing-data, and loading modal demos plus an auth link wrapping example.
- Keep `docs/agents/issue-tracker.md` branch refresh committed; no CHANGELOG update in this plan stage (release stage decides whether the member-visible auth layout fix is noted in a release entry).

## Rollback and stop points

- No database, API, or data migration; rollback is a git revert of the implementation commits. Reverting slices in reverse order restores old components without data loss.
- Stop and return to planning if adding the three test devDependencies requires changing Nuxt, Vue, Vite, or Vitest versions, or if component TSX mounting cannot work with `happy-dom` after evaluating jsdom.
- Stop if any migrated search-result row, menu refresh button, admin disabled placeholder, or What to Watch add button changes layout or behavior not fixable by the documented mappings; do not add a new one-off class exception.
- Stop if `UiModal` cannot preserve conditional `.modal-box` absence or bare loading markup verified by `remove-movie-modal.cy.ts` and related specs.
- Stop if #358 auth layout assertions fail after primitive changes; do not add page-level one-off CSS.
- Stop if the ESLint rule cannot inspect Vue template nodes/classes or TSX without breaking existing config; fix rule tests before enabling the rules, and do not add blanket disables.
- Stop if `/dev/ui` returns anything other than 404 in a built production server; do not ship the catalog without the production guard.

## Open gaps

None.
