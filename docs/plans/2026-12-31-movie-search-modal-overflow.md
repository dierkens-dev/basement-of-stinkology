---
title: Fit movie search results inside Add Movie and Log Movie modals
status: active
date: 2026-12-31
---

# Fit movie search results inside Add Movie and Log Movie modals

## Ticket

[Issue #347](https://github.com/dierkens-dev/basement-of-stinkology/issues/347): Fix movie search results overflow in Add Movie and Log Movie modals.

- **Problem:** Searching for `star` in either movie search modal produces a 3234px wide results list and 3226px wide result buttons inside 320px, 375px, or 512px modal boxes. The release year lands around x=3337 to 3374 and overview text clips at the modal edge.
- **Intended outcome:** Search results fit the modal from 320px phones through desktop, with poster, title, readable overview or clamped snippet, release year, and row selection usable without horizontal scrolling.
- **Done criteria:** Results list and every row stay inside the modal at 320, 375, 768, and 1280px; title and year stay visible; overview wraps or clamps without forcing overflow; selecting a result still populates the selected panel and Add Movie / Log Movie submit behavior is unchanged; both components use the same fixed layout.
- **Worktree:** Branch `fix/347-movie-search-overflow` at `.worktrees/fix-347-movie-search-overflow`, based on main `5c55d838349b7563baf23254e84080c84f4533d7`.
- **Approval:** Chris replied "approve the recomendation" on 2026-12-31, approving Option A and the plan. Uncredentialed Add Movie success coverage asserts the success POST body only; navigation-hash verification stays in credential-gated `add-movie.cy.ts` and manual QA with explicit human acceptance.

## Scope and non-goals

**In scope:**

- Constrain the result list, result rows, poster column, middle text column, and release-year column inside both `src/components/movie/AddMovie.vue` and `src/pages/events/[slug]/log-movie.vue`.
- Clamp long overviews to two lines while keeping title and release year readable at every required width.
- Add additive `data-cy` markers on result row/title/overview/year elements and on the Add Movie selected panel (`add-movie-selected`) so both modals have stable layout and selection selectors.
- Extend `cypress/e2e/movie-dto-ui.cy.ts` with layout assertions for both modals at 320x568, 375x812, 768x1024, and 1280x800 using a long search result fixture with a non-null release date.
- Add uncredentialed regression coverage in `movie-dto-ui.cy.ts` for the Add Movie and Log Movie search, selection, clear-to-idle, client-navigation, failed-submit, and Add Movie success POST-body behaviors that currently live in the credential-gated `add-movie.cy.ts` and token-gated `log-movie.cy.ts` specs, so the ticket's existing add/log search test criterion is satisfied without relying on optional credentials. The gated checks not duplicated are the real-login direct-visit hydration warning check in `add-movie.cy.ts`, real-login auth/session behavior, and the post-reload navigation hash assertion to `/users/me/watch-list#movie-uuid-1`; those remain extra regression when credentials are available and manual QA on dev, with human acceptance of that residual gated hash coverage recorded in Decisions.

**Non-goals:**

- No API, TMDB gateway, search response, database, schema, auth, or dependency changes.
- No changes to search debounce, request timing, loading/empty/error/retry states, submit payloads, analytics events, modal sizing, modal backdrop, selected-panel layout, or navigation behavior.
- No shared Add Movie / Log Movie search component extraction in this ticket. The existing #354 follow-up candidate remains separate.
- No unrelated responsive audit findings (navbar, drawer, public header, floating buttons, touch targets).

## Behavior and systems model

Both modals fetch `/api/movies/search` with the trimmed query and render the same result-row structure inside `ul.menu`. Each row has a fixed 44x60 poster container, a middle span (`basis-full min-w-0 flex flex-col`) with title and overview set to `whitespace-nowrap text-ellipsis`, and a 38px release-year span.

DaisyUI 5.8.3 `.menu` sets `width: fit-content`, `flex-flow: column wrap`, and row content sizing based on `max-content`. Because the result list has no width or max-width constraint and the overview is forced to one nowrap line, the intrinsic width of a long overview expands the list and every row far beyond the modal. The modal box then scrolls horizontally and the year column sits off-screen. This is a width/intrinsic-sizing failure, not a viewport breakpoint failure, so it happens at every width.

The fix constrains the same markup in both components:

- The results `ul` keeps its existing `menu`, background, radius, max-height, vertical scroll, padding, and gap classes, and adds `w-full max-w-full min-w-0`.
- Each `li` adds `w-full min-w-0`.
- Each result `button` uses `flex w-full min-w-0 max-w-full items-center gap-2 p-2` so the row fits the constrained list instead of sizing to the overview text.
- The poster container adds `shrink-0`; the middle column changes from `basis-full` to `min-w-0 flex-1`; the year column keeps a fixed width and adds `shrink-0 whitespace-nowrap text-right`.
- Title remains a single-line ellipsis. Overview becomes a two-line clamp (`line-clamp-2 break-words text-xs`) so it stays readable at 320px without expanding the row.
- Selected preview markup stays unchanged. The row click and submit handlers are untouched.

Failure paths: if a long title, long unbroken word, or long overview still widens the list, row, or modal box at 320px, stop the slice and adjust the flex constraints rather than hiding the year or truncating the overview to zero height. If the two-line clamp makes the row taller than the poster, that is acceptable as long as it does not overlap or clip the title/year or widen the row; stop if it does. Existing loading, no-results, error/retry, clear-to-idle, failed-submit, and selection behaviors must render unchanged at every required viewport.

## Approach and tradeoffs

Apply the existing Tailwind utility and responsive layout conventions directly in both modal templates rather than extracting a new shared component. Both modals already duplicate the search result row structure, and the audit explicitly asks for the same layout fix in both. Keeping the edit in place follows the #354 plan decision to leave shared search UI extraction as a follow-up and keeps this ticket a narrow, low-risk layout fix.

Testing stays in the uncredentialed `movie-dto-ui.cy.ts` spec using the existing mocked-session `visitAdminArea` pattern. That makes the required layout and search regression checks runnable without admin credentials or a session token. The existing gated specs remain additional regression checks when their env vars are supplied.

Tradeoffs and risks:

- Two copies of the same classes must stay in sync. The new layout assertions run against both modals so drift fails tests.
- Two-line clamped overviews take slightly more vertical space than the current one-line ellipsis. The row remains bounded by the list max-height and scroll, and the two lines stay readable at 320px.
- Keeping `menu` preserves existing hover, padding, radius, and background styling while `w-full max-w-full min-w-0` overrides the intrinsic fit-content width. Built CSS order confirms Tailwind utilities come after DaisyUI `.menu`, so the width utilities win.
- The uncredentialed spec duplicates some search-state coverage already present in the gated specs. That duplication is intentional: it makes the ticket's regression criterion verifiable without secrets and avoids relying on skipped tests.
- No migration, API, or rollback complexity; rollback is reverting template classes and tests.

## Decisions

- **Agent decision:** Keep `menu` styling and constrain the existing list/row markup in place in both components instead of replacing the list with a new component. This preserves the current look and keeps the diff reversible.
- **Agent decision:** Use a two-line `line-clamp-2` overview with `break-words` and keep the title as a single-line ellipsis. The audit allows a readable overview or clamped snippet, and two lines improves recognition at 320px while keeping row height bounded.
- **Agent decision:** Use `flex-1 min-w-0` for the middle column, `shrink-0` for poster and year, and `gap-2` between columns so the fixed columns never collapse and the text column absorbs all remaining width.
- **Agent decision:** Add additive `data-cy` markers on result row/title/overview/year elements and on the Add Movie selected panel (`add-movie-selected`) so both modals have stable layout and selection selectors. Existing selectors and behavior stay unchanged. The year marker is on the rendered year text inside the `v-if` so an absent or empty year fails the layout assertion.
- **Agent decision:** Add uncredentialed `movie-dto-ui.cy.ts` regression coverage for the existing Add Movie and Log Movie search, selection, clear-to-idle, client-navigation, failed-submit, and Add Movie success POST-body behaviors instead of narrowing the ticket's done criteria to optional credentialed runs. Chosen because it gives a deterministic local gate and matches the mocked-session pattern already in the spec.
- **Human decision, 2026-12-31:** Approved Option A. The uncredentialed Add Movie success test intercepts `POST /api/users/me/watch-list` and asserts the request body `{ moviedbId: 1 }`, without asserting the post-reload URL because submit uses `navigateTo(..., { external: true })` to an auth-protected route that browser-only session mocking cannot preserve. The navigation hash assertion to `/users/me/watch-list#movie-uuid-1` stays in credential-gated `add-movie.cy.ts` and manual QA; Chris accepted that residual gated navigation coverage gap.
- **Agent decision:** Scope out the credential-gated direct-visit SSR hydration warning check, real-login session behavior, and post-reload navigation hash assertion from uncredentialed duplication; the ticket changes client-rendered result-row classes inside existing modal routes and does not touch auth, SSR, or hydration. The gated specs remain extra regression when env vars are present, with passing/pending counts recorded rather than a skipped run claimed as passed.
- **Glossary and ADR:** No new domain term; no hard-to-reverse decision or ADR.

## Rejected alternatives

- **Remove `menu` and build a new list primitive:** changes hover/padding/background styling and adds a component not needed for the ticket; keeping `menu` plus width constraints is smaller and preserves the existing look.
- **Extract a shared `MovieSearchResults` component now:** solves duplication but expands scope into a refactor that #354 explicitly deferred to a follow-up; both modals in place are sufficient for this bug.
- **Hide the release year or allow horizontal scrolling inside the list:** violates the intended outcome that year stays visible and rows fit without horizontal scrolling.
- **Use `overflow-hidden` only on the modal box:** masks the row width instead of fixing the list and row sizing, and can still clip the year; rejected.
- **Record credential-gated add/log search runs as accepted gaps instead of uncredentialed coverage:** would narrow the ticket done criterion and leave the regression gate dependent on secrets; rejected in favor of mocked-session equivalents in `movie-dto-ui.cy.ts`.

## Repo facts

- `docs/reports/responsive-design-audit-2026-12-27.md:39-45` records the 3234px list, 3226px rows, 3337 to 3374 year position, and fix direction to constrain list/rows with `w-full max-w-full`, fixed poster/year columns, shrinkable middle column, and layout assertions for both components.
- `src/components/movie/AddMovie.vue:137-174` and `src/pages/events/[slug]/log-movie.vue:136-173` contain the duplicated result list markup; both use `ul.menu` with no width constraint, `button.flex justify-between w-full`, `span.basis-full min-w-0 flex flex-col`, nowrap title/overview spans, and `w-[38px]` year span.
- `src/components/movie/AddMovie.vue:88` and `src/pages/events/[slug]/log-movie.vue:87` use the same DaisyUI `modal-box` container; no modal width change is needed.
- `node_modules/daisyui/components/menu/object.js` for DaisyUI 5.8.3 sets `.menu` `display:flex`, `width:fit-content`, `flex-direction:column`, `flex-wrap:wrap`; built CSS in this worktree places Tailwind utility classes after `.menu`, so `w-full` and `max-w-full` override the fit-content width.
- `cypress/e2e/movie-dto-ui.cy.ts:1-150` already uses the mocked-session `visitAdminArea` and `pushClientRoute` helpers to open Add Movie and Log Movie without admin credentials; it is the natural home for layout and uncredentialed regression assertions. `cypress/e2e/add-movie.cy.ts` is admin-credential gated and covers idle/whitespace, client navigation with no search request, loading/results, no-results, error/retry, clear-to-idle, successful submit with POST body `{ moviedbId: 1 }` and hash navigation, null poster, failed submit, and direct-visit hydration; `cypress/e2e/log-movie.cy.ts` is session-token gated and covers idle/whitespace, loading/results/selection, no-results, error/retry, clear-to-idle, failed submit, and whitespace trimming; `cypress/e2e/member-page-fixtures.ts` supplies `makeGate`, fixtures, and the token gate helper.
- `cypress.config.ts` exposes `hasSessionToken` from `config.env.BOS_TEST_SESSION_TOKEN` and `hasAdminCredentials` from `config.env.admin_user`/`config.env.admin_password`; Cypress maps prefixed shell variables, so token-gated specs need `CYPRESS_BOS_TEST_SESSION_TOKEN` and credential-gated specs need `CYPRESS_admin_user` and `CYPRESS_admin_password`. `cypress/support/commands.ts` reads `BOS_TEST_SESSION_TOKEN` through `cy.env`.
- `src/assets/css/main.css` uses Tailwind 4.3.5 and DaisyUI 5.8.3; `package.json` scripts expose `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.
- Baseline on main `5c55d83` in this worktree after `pnpm install --frozen-lockfile --ignore-scripts` and `pnpm exec prisma generate`: `pnpm test` 22 files/154 tests pass, `pnpm typecheck` pass, `pnpm lint` pass, `pnpm build` pass. Without `prisma generate` after `--ignore-scripts`, build fails resolving `../generated/prisma/client`, so verification includes `pnpm exec prisma generate` before build.

## Planning lenses

- **Lenses:** UI lens, triggered by Tailwind class and template changes in `AddMovie.vue` and `log-movie.vue` plus responsive Cypress layout assertions.
- **Reused pieces:** Existing modal templates and search state markup in `src/components/movie/AddMovie.vue` and `src/pages/events/[slug]/log-movie.vue`; existing `data-cy` results/selected selectors; existing `visitAdminArea`, `pushClientRoute`, and fixtures in `cypress/e2e/movie-dto-ui.cy.ts` and `cypress/e2e/member-page-fixtures.ts`; existing Tailwind `flex`, `min-w-0`, `w-full`, `max-w-full`, `shrink-0`, and `line-clamp` utilities. Extend in place, no new component or design token.
- **Missing shared pieces:** None. Shared Add Movie / Log Movie search extraction remains an existing follow-up candidate from #354 and is not proposed here.

## Slices

### Slice 1: Constrain both movie search result lists and add layout and search regression coverage

- **Value:** Search results fit the modal at 320, 375, 768, and 1280px with visible title, readable clamped overview, and visible year, while selection and submit behavior remain intact and are covered without credentials.
- **Scope:** Update result list and row classes in `src/components/movie/AddMovie.vue` and `src/pages/events/[slug]/log-movie.vue`; add additive result row/title/overview/year `data-cy` markers and `data-cy="add-movie-selected"`; extend `cypress/e2e/movie-dto-ui.cy.ts` with:
  - layout fixtures including a long movie with long title, long overview (including a long unbroken token), and non-null `releaseDate: "1977-05-25"`;
  - layout tests at 320x568, 375x812, 768x1024, and 1280x800 for both modals before and after selecting a result;
  - uncredentialed Add Movie regression tests covering idle/whitespace sends no request, client navigation from watch list to Add Movie sends no search request, loading then results, no-results copy, search error with retry, clear-to-idle, selection showing `add-movie-selected`, failed submit showing `add-movie-submit-error` while keeping the modal open and button re-enabled, and successful submit asserting the intercept request body `{ moviedbId: 1 }` without relying on the post-reload destination URL;
  - uncredentialed Log Movie regression tests covering idle/whitespace sends no request, loading then results, no-results copy, search error with retry, clear-to-idle, trimmed query, selection showing `log-movie-selected`, and failed log submit showing `log-movie-submit-error` while staying on the modal route with button re-enabled.
- **Behavior and failure paths:** Search rows and modal box stay within viewport/modal width at every tested viewport; poster, title, overview, and year keep non-zero visible boxes; year text shows `1977`; overview clamps to two lines and wraps unbroken words without widening the row; list has no horizontal content overflow; selecting a result still shows the selected panel and keeps submit controls usable. If a row still overflows, check computed `ul`/`button`/modal-box widths and adjust constraints; if clamp overlaps title/year, stop and reassess. Existing idle, loading, no-results, error/retry, clear-to-idle, failed-submit, and selection states render as before.
- **Acceptance criteria:** At 320x568, 375x812, 768x1024, and 1280x800 in both Add Movie and Log Movie with the long fixture: `ul`, every `li`/row button, and the modal box have `scrollWidth <= clientWidth` before and after selection; list and row bounding boxes stay within the modal box bounds; the year text element shows `1977` with non-zero width/height inside the modal box; title and overview have non-zero width/height inside the row; overview computed line clamp is 2 (`webkitLineClamp` or `lineClamp`) and rendered height is between one and two line-heights plus rounding; selecting a result populates the selected panel. Uncredentialed `movie-dto-ui` regression tests pass for all listed Add/Log states, including Add Movie client-navigation no-request and success POST body `{ moviedbId: 1 }`; the post-reload hash `/users/me/watch-list#movie-uuid-1` is verified by credential-gated `add-movie.cy.ts` when credentials are available and by manual QA, with Chris's 2026-12-31 acceptance recorded. Existing `movie-dto-ui` tests, unit tests, typecheck, lint, and build pass. Optional gated `add-movie`, `log-movie`, and `what-to-watch` specs run when credentials/token are provided and report passing/pending counts; they are not required for acceptance because uncredentialed equivalents cover the ticket's add/log search criterion, with only the real-login hydration warning check, real-login session behavior, and post-reload navigation hash remaining extra/manual QA as recorded above.
- **Verification:** `pnpm exec prisma generate`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`; start built server and run `pnpm exec cypress run --spec cypress/e2e/movie-dto-ui.cy.ts` with no credentials and confirm all tests pass with no pending/skipped tests. When available, also run:
  - `CYPRESS_BOS_TEST_SESSION_TOKEN=<token> pnpm exec cypress run --spec cypress/e2e/log-movie.cy.ts,cypress/e2e/what-to-watch.cy.ts` and confirm tests actually ran rather than skipped;
  - `CYPRESS_admin_user=<email> CYPRESS_admin_password=<password> pnpm exec cypress run --spec cypress/e2e/add-movie.cy.ts` and confirm tests actually ran rather than skipped.
  Never print credential or token values; record the Cypress passing/pending counts.
- **Docs updates:** None required; ticket Manual QA sheet covers dev/production visual checks at 320, 375, 768, and 1280px.
- **Depends on:** None.
- **Rollback or stop:** Revert the two template class/marker edits and the Cypress spec changes; no data or API rollback. Stop if widths still overflow at 320px after applying the flex constraints, if overview clamping overlaps title/year, if year text is not visible, or if selection/submit behavior changes.

## Risks and stop points

- **DaisyUI `menu` intrinsic sizing:** `.menu` sets `width: fit-content`; verify computed list width at 320px and 1280px. Stop if `w-full max-w-full min-w-0` does not constrain it, then replace the `menu` width rule with an explicit list class while preserving visual styling.
- **Year visibility at 320px:** The fixed poster, gap, padding, and year column leave the middle column around 150px. Confirm long titles and clamped overviews do not push or collapse the year; stop if year width shrinks, wraps, or text is missing.
- **Layout test selectors:** Additive markers must not change existing `add-movie-results`, `log-movie-results`, `log-movie-selected`, or submit-error behavior; keep all existing selectors intact.
- **Test environment:** `pnpm install --ignore-scripts` skips `prisma generate`; run `pnpm exec prisma generate` before build. Credentialed/token-gated Cypress specs require `CYPRESS_BOS_TEST_SESSION_TOKEN` or `CYPRESS_admin_user`/`CYPRESS_admin_password`; read Cypress output to confirm they ran instead of skipping, and never report a skipped suite as passed. The required gate is the uncredentialed `movie-dto-ui` suite; the gated direct-visit hydration check, real-login session behavior, and post-reload navigation hash remain extra/manual QA as scoped above and accepted by Chris on 2026-12-31.
- **Overview clamp assertion:** Browser computed style may expose the clamp through `webkitLineClamp` or `lineClamp`; assert either property is 2 and that rendered height is bounded to two lines so the test does not depend on one property spelling.

## Open questions

None. Chris approved Option A and the plan on 2026-12-31 ("approve the recomendation"): uncredentialed `movie-dto-ui` coverage asserts the Add Movie success POST body only, while post-reload navigation hash coverage stays in credential-gated `add-movie.cy.ts` and manual QA. Remaining choices are routine reversible layout and test decisions recorded above.
