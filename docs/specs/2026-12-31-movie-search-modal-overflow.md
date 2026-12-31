---
title: Fit movie search results inside Add Movie and Log Movie modals
status: active
date: 2026-12-31
---

# Fit movie search results inside Add Movie and Log Movie modals

## Source

- Ticket: [#347 Fix movie search results overflow in Add Movie and Log Movie modals](https://github.com/dierkens-dev/basement-of-stinkology/issues/347)
- Plan: `docs/plans/2026-12-31-movie-search-modal-overflow.md` (`active`; approved 2026-12-31; plan challenge round 4 pass/proceed confidence 87)
- Approval: Chris replied "approved" on 2026-12-31, approving this spec for implementation; status set `active`.
- Glossary and ADRs: None. No new domain term or architecture decision.

## Change summary

Constrain the duplicated movie search result rows in `AddMovie.vue` and `events/[slug]/log-movie.vue` so a long result cannot widen the `ul.menu` or `modal-box`. Keep the existing `menu` look, constrain the list and rows to the modal content width, make the poster and year columns fixed, let the middle column shrink, and clamp overview text to two lines. Add additive `data-cy` markers and extend the mocked-session `movie-dto-ui.cy.ts` spec with responsive layout assertions plus uncredentialed Add Movie and Log Movie search, selection, clear-to-idle, client-navigation, failed-submit, and Add Movie success POST-body coverage.

No API, server, database, schema, auth, dependency, modal sizing, selected-panel class, submit payload, analytics, or navigation behavior changes.

## Code touchpoints

### 1. `src/components/movie/AddMovie.vue`

Current results markup: `src/components/movie/AddMovie.vue:137-174`. Apply these exact changes without touching script behavior or selected-preview classes:

- Results `ul` (currently `class="menu px-1 bg-base-200 max-h-52 rounded-box overflow-y-auto flex-nowrap gap-1"`) becomes `class="menu px-1 bg-base-200 max-h-52 rounded-box overflow-y-auto flex-nowrap gap-1 w-full max-w-full min-w-0"`.
- Each result `li` (`<li v-for="movie in data.results" :key="movie.tmdbId">`) adds `class="w-full min-w-0"`.
- Each result `button` (currently `class="flex justify-between w-full items-center p-2"`) becomes `class="flex w-full min-w-0 max-w-full items-center gap-2 p-2"` and adds `data-cy="add-movie-result"`.
- Poster container `<div class="w-[44px] h-[60px] shadow-xs overflow-hidden">` adds `shrink-0`, becoming `class="w-[44px] h-[60px] shrink-0 shadow-xs overflow-hidden"`.
- Middle text span (currently `class="basis-full min-w-0 flex flex-col"`) becomes `class="min-w-0 flex-1 flex flex-col"`.
- Title span keeps `class="overflow-hidden whitespace-nowrap text-ellipsis"` and adds `data-cy="add-movie-result-title"`.
- Overview span changes from `class="overflow-hidden whitespace-nowrap text-ellipsis text-xs"` to `class="line-clamp-2 break-words text-xs"` and adds `data-cy="add-movie-result-overview"`.
- Year wrapper span (currently `class="w-[38px] font-mono text-sm"`) becomes `class="w-[38px] shrink-0 whitespace-nowrap text-right font-mono text-sm"`.
- Inner year span inside `<span v-if="movie.releaseDate">` adds `data-cy="add-movie-result-year"` and keeps the existing `new Date(movie.releaseDate).toLocaleDateString(undefined, { year: "numeric" })` text.
- Selected preview `<div v-if="selectedMovie" class="flex ...">` adds `data-cy="add-movie-selected"` only; classes and children stay unchanged.

### 2. `src/pages/events/[slug]/log-movie.vue`

Current results markup: `src/pages/events/[slug]/log-movie.vue:136-173`. Apply the same exact class changes as Add Movie with these selectors:

- Results `ul` adds `w-full max-w-full min-w-0`.
- Each `li` adds `class="w-full min-w-0"`.
- Each result `button` becomes `class="flex w-full min-w-0 max-w-full items-center gap-2 p-2"` and adds `data-cy="log-movie-result"`.
- Poster container adds `shrink-0`.
- Middle text span becomes `class="min-w-0 flex-1 flex flex-col"`.
- Title span keeps its classes and adds `data-cy="log-movie-result-title"`.
- Overview span becomes `class="line-clamp-2 break-words text-xs"` and adds `data-cy="log-movie-result-overview"`.
- Year wrapper span becomes `class="w-[38px] shrink-0 whitespace-nowrap text-right font-mono text-sm"`; inner year span adds `data-cy="log-movie-result-year"` while keeping the existing year text expression.
- Existing `data-cy="log-movie-selected"` on the selected preview and all script behavior stay unchanged.

### 3. `cypress/e2e/movie-dto-ui.cy.ts`

Current helpers and tests: `cypress/e2e/movie-dto-ui.cy.ts:1-191`. Extend this spec; do not add credentials or session tokens:

- Add `makeGate` to the import list from `./member-page-fixtures` alongside the existing fixtures.
- Add a local `longSearchMovie` fixture:
  - `tmdbId: 347`
  - `title: "Star Wars: Episode IV - A New Hope Long Search Result Title"`
  - `poster: "https://image.tmdb.org/t/p/w185/m.jpg"`
  - `overview: "A long overview sentence that repeats to force clamping across lines. " + "Supercalifragilisticexpialidocious".repeat(4)`
  - `releaseDate: "1977-05-25"`
- Update `visitAdminArea` to accept optional `width = 1280` and `height = 800` and call `cy.viewport(width, height)` instead of the hard-coded `cy.viewport(1280, 800)`. Existing calls without arguments keep the 1280x800 behavior.
- Add local layout assertion helpers or inline assertions; do not change `visitAdminArea` auth/session mocking or `pushClientRoute`.
- Keep existing tests and selectors passing; extend the Add Movie null-poster/failed-submit test and Log Movie results/selection test as listed below.

## Data and interface shapes

- `MovieSearchResult` in `src/features/movies/movie-response.ts:5-11` stays unchanged: `{ tmdbId: number; title: string; overview: string | null; releaseDate: string | null; poster: string | null }`.
- No API request/response, Prisma schema, migration, or storage changes.
- New DOM contract in both modals:
  - result row button: `add-movie-result` / `log-movie-result`
  - title span: `add-movie-result-title` / `log-movie-result-title`
  - overview span: `add-movie-result-overview` / `log-movie-result-overview`
  - rendered year span: `add-movie-result-year` / `log-movie-result-year`
  - Add Movie selected preview: `add-movie-selected` (Log Movie already has `log-movie-selected`)
- Existing `add-movie-results`, `log-movie-results`, idle/loading/error/no-results/submit-error/selected selectors remain unchanged.

## Test cases

All tests below run in `cypress/e2e/movie-dto-ui.cy.ts` with the mocked admin session from `visitAdminArea` and route pushes with `pushClientRoute`; no admin credentials or session token are required.

1. **Add Movie layout fits at 320, 375, 768, and 1280px.**
   - For each `[width, height]` in `[320x568, 375x812, 768x1024, 1280x800]`, call `visitAdminArea(width, height)`, intercept `GET /api/movies/search*` with `{ results: [matrixMovie, longSearchMovie] }`, push `/users/me/watch-list/add-movie`, type `star`, and wait for `[data-cy="add-movie-results"]`.
   - In the modal box, assert `scrollWidth <= clientWidth + 1` before selection.
   - For the results `ul`: `scrollWidth <= clientWidth + 1`; bounding rect left >= modal box left - 1 and right <= modal box right + 1.
   - For every result `li` and `[data-cy="add-movie-result"]` button: row/button `scrollWidth <= clientWidth + 1`; rect left >= modal box left - 1 and right <= modal box right + 1; button rect left/right inside its `li` or equal within 1px.
   - For `[data-cy="add-movie-result-title"]`: non-empty text, rect width > 0 and height > 0, rect within its row button bounds.
   - For `[data-cy="add-movie-result-overview"]`: rect width > 0 and height > 0, rect within its row button bounds; for the long movie row, computed `webkitLineClamp` or `lineClamp` equals `"2"`, computed line-height is positive, and rendered height is >= `lineHeight - 1` and <= `lineHeight * 2 + 2`.
   - For the long movie row's `[data-cy="add-movie-result-year"]`: text matches `/1977/`, rect width > 0 and height > 0, rect inside the modal box and its row button.
   - Click the long movie row button; assert `[data-cy="add-movie-selected"]` is visible and contains the long title; then repeat the pre-selection layout assertions: modal box `scrollWidth <= clientWidth + 1`, results `ul` and every `li`/`[data-cy="add-movie-result"]` button `scrollWidth <= clientWidth + 1`, and those list/row rects remain inside the modal box bounds.
   - This fails before the fix because the list/button expands beyond the modal and the year sits off-screen; it fails if overview reverts to one line or height is unbounded.

2. **Log Movie layout fits at 320, 375, 768, and 1280px.**
   - Same viewport loop; `visitAdminArea(width, height)`, intercept `GET /api/events/stinkfest-25`, `/api/events/stinkfest-25/movies`, `/api/events/stinkfest-25/watch-list`, and `GET /api/movies/search*` with `[matrixMovie, longSearchMovie]`, push `/events/stinkfest-25/log-movie`, type `star`, and wait for `[data-cy="log-movie-results"]`.
   - Run the same list/row/title/overview/year/modal-box assertions using `log-movie-result*` markers and `log-movie-results`, including the long movie overview computed clamp of `"2"` and rendered height >= `lineHeight - 1` and <= `lineHeight * 2 + 2`; click the long movie row, assert `[data-cy="log-movie-selected"]` visible with the long title, and repeat the pre-selection layout assertions after selection: modal box `scrollWidth <= clientWidth + 1`, results `ul` and every `li`/`[data-cy="log-movie-result"]` button `scrollWidth <= clientWidth + 1`, and those list/row rects remain inside the modal box bounds.

3. **Add Movie idle, whitespace, and client-navigation send no search request.**
   - `visitAdminArea()`, intercept `GET /api/users/me/watch-list` with `[]`, intercept `GET /api/movies/search*` as `searchRequest`, intercept active event/active event preview as needed by the watch-list route, and `pushClientRoute("/users/me/watch-list")`.
   - Click `a[href="/users/me/watch-list/add-movie"]:visible`; assert `[data-cy="add-movie-idle"]` visible and `@searchRequest.all` length 0.
   - Type `"   "`; assert idle remains visible and `@searchRequest.all` length still 0; assert results/loading/error/no-results markers do not exist.

4. **Add Movie shows loading, results, no-results, and clear-to-idle.**
   - `visitAdminArea()`, intercept search with a handler that returns `makeGate` delayed `[matrixMovie]` for `search=matrix` and `[]` for other queries, push Add Movie route.
   - Type `matrix`; assert `[data-cy="add-movie-loading"]` visible; release gate; assert loading absent, results visible containing `The Matrix`, idle/error/no-results absent.
   - Clear input; assert idle visible, results/loading/error/no-results absent, and no extra empty query request is sent.
   - Type `zzzzzz`; assert `[data-cy="add-movie-no-results"]` contains `No movies found for that title. Try another title.` and results absent.

5. **Add Movie search error retries, and clearing after error returns to idle.**
   - `visitAdminArea()`, intercept search with a handler that returns HTTP 500 while `failSearch` is true and `[matrixMovie]` after; push Add Movie route.
   - Type `matrix`; assert `[data-cy="add-movie-error"]` visible containing `Couldn't search movies right now.` and no results.
   - Set `failSearch = false`, click `[data-cy="add-movie-retry"]`, assert results contain `The Matrix` and error absent.
   - Clear input; assert idle visible, results/error/loading/no-results absent, and no extra search request from clearing.

6. **Add Movie null-poster display, selection, and failed submit remain intact (extend existing test).**
   - Keep the existing `shows Add Movie null poster safely and displays submit errors` test; after clicking `The Matrix`, assert `[data-cy="add-movie-selected"]` is visible and contains `The Matrix`.
   - In the `POST /api/users/me/watch-list` intercept, assert `req.body` deep equals `{ moviedbId: 1 }`, reply HTTP 502, and keep the existing assertions for `[data-cy="add-movie-submit-error"]` containing `Couldn't add this movie. Try again.`, `cy.get("dialog").should("exist")`, and the Add Movie button re-enabled.

7. **Add Movie successful submit sends expected POST body without asserting post-reload hash.**
   - `visitAdminArea()`, intercept search with `{ results: [matrixMovie] }`, push Add Movie route, type `matrix`, click `The Matrix`, assert `[data-cy="add-movie-selected"]` visible.
   - Intercept `POST /api/users/me/watch-list` with a handler that asserts `req.body` deep equals `{ moviedbId: 1 }` and replies `{ result: { movie: { id: "movie-uuid-1" } } }`, alias `addMovie`.
   - Click `button` text `Add Movie`; wait for `@addMovie`. Do not assert `/users/me/watch-list#movie-uuid-1` in this uncredentialed test; the external reload to an auth-protected route is covered by credential-gated `add-movie.cy.ts` and manual QA per approved Option A.

8. **Log Movie uncredentialed idle, whitespace, loading, results, no-results, error retry, clear, and trimmed query.**
   - `visitAdminArea()`, intercept event fixtures, push `/events/stinkfest-25/log-movie`.
   - Intercept search with a handler recording query strings and returning gated `[matrixMovie]` for trimmed `matrix`; assert idle visible on open, type `"   "` sends no requests, then type `" matrix "` shows loading, release gate, results contain `The Matrix`, recorded query is trimmed `matrix` (no surrounding spaces), loading absent.
   - Assert error state with 500 then retry succeeds (can be a second test or second phase with a fresh route): error alert contains `Couldn't search movies right now.`, click retry after failure flag clears, results appear, clear input returns to idle with error/results/loading/no-results absent.
   - Assert `zzzzzz` returns `[data-cy="log-movie-no-results"]` with `No movies found for that title. Try another title.` and results absent.

9. **Log Movie selection and failed submit remain intact.**
   - Keep existing `renders Log Movie search results and selection with the app DTO` assertions and selection showing `[data-cy="log-movie-selected"]`.
   - Add `cy.intercept("POST", "/api/movies/log", { statusCode: 500, body: { statusCode: 500, statusMessage: "Internal Server Error" } }).as("logMovie")`; select `The Matrix`, click `button` text `Log Movie`, wait for `@logMovie`; assert `[data-cy="log-movie-submit-error"]` visible containing `Couldn't log this movie. Try again.`, pathname remains `/events/stinkfest-25/log-movie`, button `Log Movie` not disabled, and dialog still exists.

10. **Existing What to Watch and MovieCard null-poster tests stay unchanged and pass.**
    - Keep the current `renders What to Watch null poster/backdrop without broken images` and `renders a MovieCard with null poster without a broken image` tests and selectors unchanged.

## Verification commands

Run from the ticket worktree `.worktrees/fix-347-movie-search-overflow` on branch `fix/347-movie-search-overflow`:

```sh
# Only if node_modules is absent after checkout; ignored scripts skip prisma/nuxt generation.
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec prisma generate
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Expected: `pnpm test` 22 files/154 tests pass (no unit tests are added in this ticket); `pnpm typecheck`, `pnpm lint`, and `pnpm build` exit 0.

Start the built server with the ignored local env (copy `../../.env` into the worktree if absent; never commit or print secrets):

```sh
cp ../../.env .env  # if absent; ignored local env
AUTH_ORIGIN=http://localhost:3101/api/auth PORT=3101 node --env-file=.env .output/server/index.mjs > /tmp/bos-347-server.log 2>&1 &
# wait until: curl -sf http://localhost:3101/sign-in >/dev/null
pnpm exec cypress run --config baseUrl=http://localhost:3101,video=false --spec cypress/e2e/movie-dto-ui.cy.ts
```

Expected: every test in `movie-dto-ui.cy.ts` passes with 0 pending and 0 skipped. This is the required gate.

Optional extra regression when credentials/token are present (never print values; inspect Cypress output to confirm tests ran, not pending/skipped):

```sh
CYPRESS_BOS_TEST_SESSION_TOKEN=<token> pnpm exec cypress run --config baseUrl=http://localhost:3101,video=false --spec cypress/e2e/log-movie.cy.ts,cypress/e2e/what-to-watch.cy.ts
CYPRESS_admin_user=<email> CYPRESS_admin_password=<password> pnpm exec cypress run --config baseUrl=http://localhost:3101,video=false --spec cypress/e2e/add-movie.cy.ts
```

If env vars are absent, record those optional specs as not run rather than passed; the accepted residual gated coverage is the post-reload navigation hash, real-login session behavior, and direct-visit hydration warning check.

## Docs and generated updates

None. No glossary term, ADR, migration, or generated file changes. Ticket #347 Manual QA covers post-deploy visual checks at 320, 375, 768, and 1280px.

## Rollback and stop points

- Rollback: revert the class and `data-cy` edits in `AddMovie.vue` and `log-movie.vue`, and revert the `movie-dto-ui.cy.ts` test additions. No data, API, or dependency rollback.
- Stop and return to planning if any results list, row, or modal box still has horizontal overflow at 320px after the class changes; if the two-line clamp overlaps or clips title/year; if year text is missing or squeezed to non-zero-width failure; if adding `w-full max-w-full min-w-0` does not override DaisyUI `.menu` fit-content and an explicit list class would change visual styling; or if selection/submit behavior changes.
- Stop if the uncredentialed Add Movie success test cannot assert the POST body `{ moviedbId: 1 }` before external navigation without adding auth assumptions or asserting the hash; route the issue back to planning rather than weakening another behavior.

## Open gaps

None. The only residual gated coverage is explicit approved Option A scope: post-reload navigation hash, real-login session behavior, and direct-visit hydration warning check stay in credential-gated tests and manual QA. Chris accepted that gap on 2026-12-31.
