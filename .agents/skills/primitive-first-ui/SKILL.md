---
name: primitive-first-ui
description: Use when adding or changing UI controls, forms, modals, auth cards, or page layouts in Basement of Stinkology. Enforces the primitive-first rules, tests, inventory, catalog, and lint exceptions.
---

# Primitive-first UI

Before editing UI, read `docs/agents/ui-guidelines.md` and inspect the primitive inventory in that file.

## Workflow

1. Check whether the needed control or layout already exists in `src/components/ui/` or `src/components/auth/`. Reuse the matching `Ui*` or `AuthCard*` component.
2. If the contract is missing a prop, slot, state, or accessibility wire, extend the primitive in `src/components/ui/` and add component tests under `test/component/`. Do not copy the control into a page or add a DaisyUI control class there.
3. Use typed props (`variant`, `size`, `shape`, `block`, `loading`, `disabled`, `errors`, `description`, and so on) and Tailwind layout utilities only. Keep `data-cy` markers on the same semantic elements.
4. Include pending, empty, and error states on pages and feature components.
5. If a raw element or control class is unavoidable, use an inline ESLint disable with a clear `-- reason` and add the exception to `docs/agents/ui-guidelines.md`. Never use a bare disable.
6. Update the inventory table and `src/pages/dev/ui.vue` when adding or changing a primitive.
7. Run `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`; run relevant Cypress or Playwright specs when the change touches shared flows or routes.

## Constraints

- Keep DaisyUI and Tailwind v4; do not introduce a second component library.
- Do not change unrelated page visuals or behavior while extracting primitives.
- Do not add raw controls or DaisyUI control/modal classes outside `src/components/ui/`.
- Do not weaken lint rules with blanket disables.
- The `/dev/ui` catalog must stay dev-only and return 404 in production.
