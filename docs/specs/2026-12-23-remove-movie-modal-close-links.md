---
title: Fix Remove Movie modal close links
status: active
date: 2026-12-23
---

# Fix Remove Movie modal close links

## Source

- Ticket: [#312 Fix Remove Movie modal close links to return to the event or watch list](https://github.com/dierkens-dev/basement-of-stinkology/issues/312)
- Plan: `docs/plans/2026-12-23-remove-movie-modal-close-links.md` (status `active`, approved 2026-12-23)
- Glossary and ADRs: `GLOSSARY.md` unchanged (no new domain term); no ADR required (routine reversible bug fix)
- Discovery: `docs/discoveries/2026-12-23-post-public-shell-member-follow-ups.md` candidate 3 (ranked 2); latest discovery challenge round 3 pass/proceed confidence 90; plan challenge round 2 pass/proceed confidence 88

## Change summary

Point both Remove Movie modal backdrop links at their existing parent pages instead of `/admin/users`:

- Event Remove Movie backdrop goes to `/events/${slug}`, matching its Cancel link and `escapeDialog(path)`.
- Watch-list Remove Movie backdrop goes to `/users/me/watch-list`, matching its Cancel link and `escapeDialog(path)`.

Add one credential-gated Cypress spec covering both backdrop links, their navigation, and the missing/error modal-data path. No other source behavior changes.

## Code touchpoints

1. **`src/pages/events/[slug]/remove-movie.vue:68-70`**
   - Current:
     ```html
     <div class="modal-backdrop bg-black bg-opacity-30">
       <NuxtLink to="/admin/users">Close Modal</NuxtLink>
     </div>
     ```
   - Change only the link target to:
     ```html
     <div class="modal-backdrop bg-black bg-opacity-30">
       <NuxtLink :to="`/events/${slug}`">Close Modal</NuxtLink>
     </div>
     ```
   - Keep the `slug` source (`const slug = params.slug;` at `:8`), the Cancel link at `:54` (`:to="`/events/${slug}`"`), Escape at `:46`, Confirm at `:15-35`, and all dialog/markup classes unchanged.

2. **`src/pages/users/me/watch-list/remove-movie.vue:66-68`**
   - Current:
     ```html
     <div class="modal-backdrop bg-black bg-opacity-30">
       <NuxtLink to="/admin/users">Close Modal</NuxtLink>
     </div>
     ```
   - Change only the link target to:
     ```html
     <div class="modal-backdrop bg-black bg-opacity-30">
       <NuxtLink to="/users/me/watch-list">Close Modal</NuxtLink>
     </div>
     ```
   - Keep Cancel at `:52` (`to="/users/me/watch-list"`), Escape at `:43`, Confirm at `:17-32`, and all dialog/markup classes unchanged.

3. **`cypress/e2e/remove-movie-modal.cy.ts` (new)**
   - Add a `requireAdmin(this: Mocha.Context)` helper matching `cypress/e2e/events.cy.ts:3-7` and `cypress/e2e/add-movie.cy.ts:8-12`: skip when `Cypress.env("admin_user")` or `Cypress.env("admin_password")` is missing.
   - Log in with `cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"))` (`cypress/support/commands.ts:14-26`), call `cy.viewport(1280, 800)`, and explicitly call `cy.visit("/")` in every test. `cy.login` uses `cy.session`; on a cached-session test restore the page can remain `about:blank`, so each test needs the signed-in visit before clicking anything.
   - Set up `cy.intercept` fixtures for the parent page and modal page APIs, then reach each modal through client-side Nuxt navigation from signed-in pages. Do not use `cy.visit` on a modal route for fixture data: both modal pages use top-level `await useFetch`, so that fetch runs during SSR and browser `cy.intercept` stubs do not apply to it.
   - Reveal the hover/focus-only remove link by focusing the enclosing `.group` MovieCard (the cards have `tabindex="0"` and `group` at `src/pages/events/[slug].vue:119-164` and `src/pages/users/me/watch-list.vue:48-75`), then click the visible remove link. The modal fetch runs client-side during that navigation and is satisfied by the intercept fixture.
   - Assert the backdrop link `href` and text, assert the Cancel link `href` and text where the modal box renders, assert no `a[href^="/admin"]` link exists inside the dialog, then click the backdrop link and assert the resulting route. Separate tests cover missing/error modal data where the modal box is absent but the backdrop link still renders.

No other source or test files need changes. Do not edit admin user modals, other event/watch-list/profile/add-movie/add-event modals, server middleware, APIs, Prisma schema, `docs/agents/release.md`, `GLOSSARY.md`, or ADR files.

## Data and interface shapes

- No API, schema, database, query parameter, prop, event, or validation changes.
- Route shapes remain:
  - `/events/[slug]/remove-movie?id=<viewingId>` with backdrop link `href="/events/<slug>"`.
  - `/users/me/watch-list/remove-movie?id=<watchListMovieId>` with backdrop link `href="/users/me/watch-list"`.
- DOM shape in both templates is unchanged; only the two backdrop link `href` values change.
- Cypress fixture shapes match the current client-side `useFetch` consumers:
  - Event archive `GET /api/events`: `{ data: [{ id: "e1", name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } }] }`.
  - Event detail `GET /api/events/stinkfest-26`: `{ data: { id: "e1", name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, backdropUrl: null } }`.
  - Event movies `GET /api/events/stinkfest-26/movies`: `{ data: { movieViewing: [{ id: "viewing-1", viewingTime: "2026-12-23T12:00:00.000Z", movie: { id: "movie-1", title: "The Matrix", releaseDate: "1999-03-31", tagline: "", overview: "", poster: "/p.jpg" } }] } }`.
  - Event watch list `GET /api/events/stinkfest-26/watch-list`: `[]` (editor page loads it alongside events).
  - Event viewing modal `GET /api/movie-viewings/viewing-1`: `{ id: "viewing-1", movie: { id: "movie-1", title: "The Matrix", poster: "/p.jpg" }, viewingTime: "2026-12-23T12:00:00.000Z" }`.
  - Own watch list `GET /api/users/me/watch-list`: `[{ id: "watch-1", movie: { id: "movie-1", title: "The Matrix", poster: "/p.jpg" } }]`.
  - Watch-list modal `GET /api/users/me/watch-list/movies/watch-1`: `{ id: "watch-1", movie: { id: "movie-1", title: "The Matrix", poster: "/p.jpg" } }`.
  - Optional active-event stabilizer for layout/watch-list composables: `GET /api/events/active*` with `{ data: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`.
- No new environment variables, cookies, headers, or production mocks are introduced.

## Test cases

Add `cypress/e2e/remove-movie-modal.cy.ts` with four tests. Every test calls `requireAdmin.call(this)` first, so missing admin credentials skip through the existing Mocha pattern. Every test calls `cy.login(...)`, `cy.viewport(1280, 800)`, and `cy.visit("/")` before clicking anything.

1. **Event Remove Movie backdrop and Cancel point to the event page, and the backdrop navigates there.**
   - After `cy.login`/viewport, `cy.visit("/")`.
   - Register intercepts for `GET /api/events` (event archive fixture), `GET /api/events/stinkfest-26` (event detail fixture), `GET /api/events/stinkfest-26/movies` (event movies fixture), `GET /api/events/stinkfest-26/watch-list` (empty array), `GET /api/events/active*` (active-event fixture), and `GET /api/movie-viewings/viewing-1` (event viewing modal fixture). Give each an alias; register the exact detail path so it does not shadow the movies or watch-list paths.
   - From the signed-in home page, click the desktop navbar Events link with `cy.get('.navbar a[href="/events"]:visible').first().click()` (not a page-content `/events` link). Assert the event card link `a[href="/events/stinkfest-26"]` is visible and click it.
   - On the event page, assert a remove link `a[href="/events/stinkfest-26/remove-movie?id=viewing-1"]` exists; focus its enclosing `.group` card, then assert the remove link is visible and click it.
   - Wait for the modal GET alias; assert `cy.get("dialog[open]").should("exist")`.
   - Assert `cy.get("dialog .modal-backdrop a").should("contain", "Close Modal").and("have.attr", "href", "/events/stinkfest-26")`.
   - Assert `cy.get('dialog .modal-action a[href="/events/stinkfest-26"]').should("contain", "Cancel")`.
   - Assert `cy.get('dialog a[href^="/admin"]').should("not.exist")`.
   - Click the backdrop link (`cy.get("dialog .modal-backdrop a").click({ force: true })`) and assert `cy.location("pathname").should("eq", "/events/stinkfest-26")`.
   - Before the implementation this fails because the backdrop `href` is `/admin/users` and clicking it navigates to `/admin/users` (or hits the admin gate), not the event path.

2. **Watch-list Remove Movie backdrop and Cancel point to the watch list, and the backdrop navigates there.**
   - After `cy.login`/viewport, `cy.visit("/")`.
   - Register intercepts for `GET /api/events/active*` (active-event fixture), `GET /api/users/me/watch-list` (own watch-list fixture), and `GET /api/users/me/watch-list/movies/watch-1` (watch-list modal fixture), each with an alias.
   - Open the desktop Watch Lists dropdown (`cy.contains("summary", "Watch Lists").click()`) and click `a[href="/users/me/watch-list"]` inside `.dropdown-content`.
   - On the watch-list page, assert a remove link `a[href="/users/me/watch-list/remove-movie?id=watch-1"]` exists; focus its enclosing `.group` card, then assert the remove link is visible and click it.
   - Wait for the modal GET alias; assert `cy.get("dialog[open]").should("exist")`.
   - Assert `cy.get("dialog .modal-backdrop a").should("contain", "Close Modal").and("have.attr", "href", "/users/me/watch-list")`.
   - Assert `cy.get('dialog .modal-action a[href="/users/me/watch-list"]').should("contain", "Cancel")`.
   - Assert `cy.get('dialog a[href^="/admin"]').should("not.exist")`.
   - Click the backdrop link (`cy.get("dialog .modal-backdrop a").click({ force: true })`) and assert `cy.location("pathname").should("eq", "/users/me/watch-list")`.
   - Before the implementation this fails because the backdrop `href` is `/admin/users` and clicking it navigates to `/admin/users`, not the watch-list path.

3. **Event Remove Movie backdrop stays correct when modal data is missing or fails.**
   - After `cy.login`/viewport, `cy.visit("/")`.
   - Register the same event navigation intercepts as test 1, but make `GET /api/movie-viewings/viewing-1` return HTTP 404 with an error body (or a 200 response whose body is `null`) with an alias. Do not use an empty object `{}`: it is truthy, would render the modal box, and would fail on missing `.movie.title`.
   - Navigate to `/events/stinkfest-26` via the navbar Events link and event card, focus the `.group` card, and click the visible remove link.
   - Wait for the modal GET alias; assert `cy.get("dialog[open]").should("exist")` and `cy.get("dialog .modal-box").should("not.exist")`.
   - Assert `cy.get("dialog .modal-backdrop a").should("contain", "Close Modal").and("have.attr", "href", "/events/stinkfest-26")` and `cy.get('dialog a[href^="/admin"]').should("not.exist")`.
   - Click the backdrop link and assert `cy.location("pathname").should("eq", "/events/stinkfest-26")`.
   - This covers the plan's resolved empty/error modal fetch path where the dialog backdrop still renders outside the `v-if` modal box; before the implementation it fails on the `/admin/users` href.

4. **Watch-list Remove Movie backdrop stays correct when modal data is missing or fails.**
   - After `cy.login`/viewport, `cy.visit("/")`.
   - Register the same watch-list navigation intercepts as test 2, but make `GET /api/users/me/watch-list/movies/watch-1` return HTTP 404 with an error body (or a 200 response whose body is `null`) with an alias. Do not use an empty object `{}`: it is truthy, would render the modal box, and would fail on missing `.movie.title`.
   - Navigate to `/users/me/watch-list` through the Watch Lists dropdown, focus the `.group` card, and click the visible remove link.
   - Wait for the modal GET alias; assert `cy.get("dialog[open]").should("exist")` and `cy.get("dialog .modal-box").should("not.exist")`.
   - Assert `cy.get("dialog .modal-backdrop a").should("contain", "Close Modal").and("have.attr", "href", "/users/me/watch-list")` and `cy.get('dialog a[href^="/admin"]').should("not.exist")`.
   - Click the backdrop link and assert `cy.location("pathname").should("eq", "/users/me/watch-list")`.
   - This covers the watch-list missing/error modal-data path and fails before the implementation on the `/admin/users` href.

Escape and Confirm behavior are unchanged by the two-link template diff and remain covered by the ticket's manual QA checklist.

## Verification commands

Run from the worktree root `/Users/chris/.local/share/opencode/worktree/5180d9/312-remove-movie-modal-close-links-2`. This worktree currently has no `node_modules`; run `pnpm install` first. Create or check out a named branch before committing because the worktree is detached at `9d40945`.

1. Build:

   ```bash
   pnpm build
   ```

   Expected: exit 0.

2. Typecheck against a fresh baseline:

   ```bash
   pnpm typecheck > /tmp/bos-312-typecheck.log 2>&1; echo "typecheck exit=$?"
   grep -c "error TS" /tmp/bos-312-typecheck.log
   grep -E "src/pages/events/\[slug\]/remove-movie\.vue|src/pages/users/me/watch-list/remove-movie\.vue|cypress/e2e/remove-movie-modal\.cy\.ts" /tmp/bos-312-typecheck.log || true
   ```

   Expected: record the pre-existing error count before editing; after editing there are no new errors in the two touched Vue files or the new spec. Prior #307 plan recorded 107 pre-existing errors at `5006cb3`; compare against the fresh baseline at `9d40945` rather than assuming the old count is exact.

3. Start the dev server on port 3000 before any Cypress command:

   ```bash
   pnpm dev
   ```

   Wait until `http://localhost:3000` responds. `cypress.config.ts:8` sets `baseUrl: "http://localhost:3000"`, and `pnpm e2e` runs `cypress run` (`package.json:9`). Use a separate terminal or background process for the server.

4. New Cypress spec with admin credentials:

   ```bash
   CYPRESS_admin_user=<email> CYPRESS_admin_password=<password> pnpm exec cypress run --spec cypress/e2e/remove-movie-modal.cy.ts
   ```

   Expected: 4 passing. If credentials are absent, the spec skips; record that and complete manual QA instead of claiming the tests passed. Never print credentials or secrets.

5. Regression Cypress specs when credentials are available:

   ```bash
   CYPRESS_admin_user=<email> CYPRESS_admin_password=<password> pnpm exec cypress run --spec cypress/e2e/events.cy.ts,cypress/e2e/add-movie.cy.ts,cypress/e2e/public-shell.cy.ts
   ```

   Expected: existing specs pass. In `public-shell.cy.ts`, the test at lines 839-841 also requires `CYPRESS_BOS_TEST_SESSION_TOKEN` and skips without it even when admin credentials are present; record that skipped test separately. Other credential-dependent tests skip only when admin credentials are absent.

6. Manual signed-in QA from ticket #312:
   - Open Remove Movie from an event as an editor; click the backdrop and Close Modal and confirm return to `/events/[slug]`.
   - Open Remove Movie from the watch list as an editor; click the backdrop and Close Modal and confirm return to `/users/me/watch-list`.
   - Confirm Cancel and Escape still return to the same parent pages and Confirm still removes the movie.

## Docs and generated updates

- Update ticket #312 with spec link, challenge verdict and confidence, decision overview, approval record, and report link as the write-spec stage runs.
- Write `docs/specs/2026-12-23-remove-movie-modal-close-links.md` and `docs/reports/write-spec-2026-12-23-remove-movie-modal-close-links.report.json`; challenge reports go in `docs/reports/`.
- No glossary, ADR, release-contract, README, generated client, migration, or infrastructure updates. Keep the copied untracked discovery and report files with the ticket record; do not include them in the code commit unless the stage explicitly asks.

## Rollback and stop points

- **Rollback:** revert the two backdrop `to` edits and delete `cypress/e2e/remove-movie-modal.cy.ts`. No data migration, generated artifact, or schema change to undo.
- **Stop and return to planning if:** client-side navigation to a modal route does not allow the modal GET fixture to satisfy top-level `await useFetch`; the routes or response shapes differ from the cited files; or tests require middleware/auth/API changes to run. Do not widen the fix beyond the two backdrop links.
- **Verification gaps:** if admin credentials, `CYPRESS_BOS_TEST_SESSION_TOKEN`, or the local dev server are unavailable, tests skip and manual QA remains pending; record that explicitly.

## Open gaps

None.
