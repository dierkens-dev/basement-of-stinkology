---
title: Give member pages consistent loading, empty, and error states
status: active
date: 2026-12-24
Supersedes: docs/specs/2026-12-24-member-page-states-review-1.md
---

# Give member pages consistent loading, empty, and error states

## Source

- Ticket: [issue #311](https://github.com/dierkens-dev/basement-of-stinkology/issues/311)
- Plan: `docs/plans/2026-12-23-member-page-states.md` (status `active`)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-23-member-page-states-round-5.report.json` (`pass`, recommendation `proceed`, confidence 84)
- Review-fix source: `docs/reports/review-change-311-member-page-states-round-1.report.json` findings F1-F6 and `docs/reports/review-change-311-member-page-states-round-2.report.json` findings T1-T3
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode` only); no new glossary term or ADR
- Discovery: `docs/discoveries/2026-12-23-post-public-shell-member-follow-ups.md` candidate 2 (ranked 1)
- Baseline: prior #307 reports record `pnpm build` exit 0, `pnpm typecheck` exit 1 with 107 pre-existing errors using existing generated/symlinked deps, and uncredentialed targeted Cypress passing 41/41. A fresh install requires `pnpm install --frozen-lockfile` and `pnpm prisma generate` (Dockerfile runs `pnpm prisma generate` after install); a sibling fresh-install log recorded 173 errors before client generation, and generated-client runs still contain pre-existing errors in `src/pages/events/[slug].vue`. This worktree has no `node_modules`, so implementation must capture its own pre-change baseline after install plus Prisma generate and compare normalized error sets as specified in Verification command 1 rather than assuming a fixed count.

## Change summary

Add explicit fetch states and failure feedback to Log Movie, What to Watch, the Events archive, and event detail without changing Home hub, Add Movie, auth, or role permissions. Log Movie mirrors Add Movie search handling and shows an inline error when logging fails. What to Watch consumes loading/error/empty/no-active-event/all-watched states, shows the add button only to verified editors with a read-only note for others, and shows an inline error when adding fails. `/api/watch-lists/movies` returns HTTP 200 with `{ results, hasActiveEvent }` in both active-event states through `loadWatchListMovies`/`buildWatchListResponse` in a new pure helper with injected lookup callbacks. Events archive shows loading, empty, and error/retry states while keeping the playlist and the independent Add Event link. Event detail shows page loading/not-found/event error states, section loading/error/retry for Movies Watched and Your Watch List, and hides floating controls unless event data exists. Add one handler-helper Cypress spec, three token-gated client-navigation Cypress specs, and additive `data-cy` markers. Review-fix revision 1 removed the event-detail `retry: false` deviation, shared watch-list response types, strengthened sort/selected-preview tests, added child-route state coverage, and added playlist-order assertion. Review-fix revision 2 is test-only: adds populated event-detail card coverage (using `moviesFixture` and a non-empty `watchListFixture`), padded Log Movie trim query assertions, and What to Watch opposite-role negative assertions. No production source changes in revision 2 and no schema, migration, auth, or role changes.

## Code touchpoints

This review-fix revision 2 is a test-only delta against HEAD `082d7bd` (following revision 1's delta from `03403da`, already applied). No production source files change in revision 2.

0. **`cypress/e2e/member-page-fixtures.ts` (add query to handler type and non-empty watch-list fixture)**
   - Update `InterceptHandler` so the test 34 handler can read the Cypress request query:
     `ts
export type InterceptHandler = (req: {
  query: Record<string, string | string[] | undefined>;
  reply: (response: unknown) => void;
}) => void | Promise<void>;
     `
   - After `moviesFixture`, export:
     ```ts
     export const watchListFixture = [
       {
         id: "watch-1",
         movie: {
           id: "movie-2",
           title: "Heat",
           releaseDate: "1995-12-15",
           tagline: "",
           overview: "",
           poster: "/p.jpg",
         },
       },
     ];
     ```

0a. **`cypress/e2e/log-movie.cy.ts` (add padded trim test)**

- Add test 34 from the Test cases section using a handler that records `req.query.search` values for the padded input `" matrix "`, replies with `{ body: { results: [matrixMovie] } }` only when `search === "matrix"` and `{ body: { results: [] } }` otherwise, then asserts every recorded query is trimmed and the final query is `"matrix"`.

0b. **`cypress/e2e/events-states.cy.ts` (add populated detail test)**

- Import `moviesFixture` and `watchListFixture` from `./member-page-fixtures`. Add test 35 from the Test cases section using those fixtures on `/events/stinkfest-25`, asserting watched and watch-list cards render (existing DOM via `Edit The Matrix.`/`Remove The Matrix.`, distinct poster sources containing `/m.jpg` and `/p.jpg`, and absence of both empty messages).

0c. **`cypress/e2e/what-to-watch.cy.ts` (add opposite-role negative assertions)**

- In test 11 (editor success) add `cy.get('[data-cy="what-to-watch-readonly-note"]').should("not.exist")`.
- In tests 17 and 18 (viewer/unverified editor) add `cy.get('a[href="/movies/what-to-watch/add-movie"]').should("not.exist")`.

The following revision 1 delta against `03403da` is already applied at `082d7bd` and is verify-only for revision 2:

This review-fix revision is a delta against HEAD `03403da`. Code already implemented by the original spec stays as-is unless listed here; verify existing behavior but do not reapply it. Files with no review-fix changes: `src/server/api/watch-lists/movies.get.ts`, `src/pages/events/index.vue`, and the already-present state branches in `log-movie.vue` and `what-to-watch.vue`.

1. **`src/pages/events/[slug].vue:17-38` (remove `retry` options)**
   - Remove the three `retry: false,` option lines from the event, movies, and watch-list `useFetch` calls so each has only its `key` option and keeps ofetch's default GET retry.
   - Keep `eventNotFound`, `retryEvent`, `<NuxtPage />` at line 56, page/section state branches, and controls unchanged.

2. **`src/features/watch-lists/watch-list-response.ts` (add shared page types)**
   - Keep `WatchListMovieRow`, `ActiveEventLookup`, `WatchListRowsLookup`, `WithUsers`, `WatchListResponse`, `loadWatchListMovies`, and `buildWatchListResponse` unchanged.
   - Add exports:

     ```ts
     export type WatchListUser = {
       id: string;
       email: string;
       avatar?: string | null;
       nickname?: string | null;
       name?: string | null;
     };

     export type WatchListMovie = {
       id: string;
       themoviedbId: number;
       title: string;
       poster: string;
       backdrop: string;
       genres: string[];
       runtime: number | null;
       releaseDate: string | null;
       tagline: string | null;
       voteAverage: number | null;
       _count: { movieViewing: number; watchListMovies?: number };
     };

     export type WatchListResultItem = {
       movieId: string;
       users: WatchListUser[];
       movie: WatchListMovie;
     };

     export type WatchListMoviesResponse = {
       results: Record<string, WatchListResultItem>;
       hasActiveEvent: boolean;
     };
     ```

3. **`src/pages/movies/what-to-watch.vue:9-44` (use shared page contract)**
   - Remove the local `WhatToWatchUser`, `WhatToWatchMovie`, `WhatToWatchResult`, and `WhatToWatchResponse` type declarations at lines 9-40.
   - Add `import type { WatchListMoviesResponse } from "../../features/watch-lists/watch-list-response";` near the top imports. Use the relative path because eslint restricts `~/features/*/*` imports in this repo.
   - Change the fetch at lines 42-44 to `const { data, error, pending, refresh } = useFetch<WatchListMoviesResponse>("/api/watch-lists/movies");`.
   - Keep all existing state branches, role gating, read-only note, add error, `<NuxtPage />` placement, selectors, and template behavior unchanged.

4. **`src/pages/events/[slug]/log-movie.vue:192-195` (selected-preview marker)**
   - Add `data-cy="log-movie-selected"` to the existing outer `<div v-if="selectedMovie">` preview block. Keep all other markup and behavior unchanged.

5. **`cypress/e2e/watch-list-response.cy.ts:46-72` (strengthen sort test)**
   - Reorder the row fixture so insertion order differs from sorted order: movie D (voteAverage null), movie C (voteAverage 5), movie B (voteAverage 9), then movie A rows for user-1 and user-4 with voteAverage 1. Keep expected key order A, B, C, D and assert exact result object fields for A, B, C, and D as specified in test 3.

6. **`cypress/e2e/log-movie.cy.ts:82-85` (scope selection assertion)**
   - Keep result-list assertions and replace the final dialog-only containment assertion with `cy.get('[data-cy="log-movie-selected"]').should("be.visible").and("contain", "The Matrix")` after clicking the result.

7. **`cypress/e2e/events-states.cy.ts` (archive playlist order and child-route states)**
   - Add the archive success playlist order assertion from test 21 (`events-playlist` prevAll contains `Stinkfest 25`) while keeping existing archive assertions.
   - Update test 28 request-count assertions to match default ofetch GET retry (`@event` 2 before retry click, 3 after; `@movies` 1 then 2; `@watchList` 1 then 2).
   - Add `pushClientRoute(path)` helper and tests 31-33 from the Test cases section: client router push to `/events/stinkfest-25/log-movie` while parent event is loading (held gate), erroring (500), and not found (404), asserting the modal `dialog`/`log-movie-idle` renders alongside `event-loading`/`event-error`/`event-not-found`.

## Data and interface shapes

- **`/api/watch-lists/movies` response, no active event:** HTTP 200 `{ "results": {}, "hasActiveEvent": false }`.
- **`/api/watch-lists/movies` response, active event:** HTTP 200 `{ "results": Record<string, { movieId: string; movie: { _count: { movieViewing: number; watchListMovies: number }; backdrop: string | null; createdAt: string; genres: string[]; id: string; overview: string | null; poster: string | null; releaseDate: string | null; runtime: number | null; tagline: string | null; themoviedbId: number; title: string; updatedAt: string; voteAverage: number | null }; users: User[] }>, "hasActiveEvent": true }`. Existing fields and sorting are unchanged; `hasActiveEvent` is additive. The computed Prisma fields are serialized as their JSON values (`genres` array, numeric fields numbers, strings as strings); the helper types them loosely and only narrows `voteAverage` with `typeof === "number"` when sorting.
- **Helper contracts:** `loadWatchListMovies(lookupActiveEvent, lookupWatchListMovies)` returns the false branch without calling `lookupWatchListMovies` when `lookupActiveEvent()` resolves `null`; otherwise it calls `lookupWatchListMovies(eventId)` and delegates to `buildWatchListResponse(true, rows)`. `buildWatchListResponse(false, rows)` returns `{ results: {}, hasActiveEvent: false }`; `buildWatchListResponse(true, rows)` groups and sorts rows and returns `{ results, hasActiveEvent: true }`. Shared page types `WatchListUser`, `WatchListMovie`, `WatchListResultItem`, and `WatchListMoviesResponse` are exported from `src/features/watch-lists/watch-list-response.ts` and imported by What to Watch.
- **Log Movie local state:** `search: string`, `trimmedSearch: computed string`, `hasQuery: computed boolean`, `selectedMovie: Movie | null`, `submitError: string | null`; search query `search=trimmedSearch` is sent only when non-empty; submit body remains `{ moviedbId: selectedMovie.id, eventSlug: slug }`; failure message is `Couldn't log this movie. Try again.`.
- **What to Watch local state:** `actionError: string | null`; `results`, `visibleResults`, `hasResults`, `hasVisibleResults` computeds; no persistence; existing `showWatched` query param stays `String(boolean)`.
- **Events/Event detail local state:** fetch handles `error`/`pending`/`refresh` added to existing `useFetch` calls; no API response shape changes for `/api/events`, `/api/events/[slug]`, `/api/events/[slug]/movies`, or `/api/events/[slug]/watch-list`.
- **New `data-cy` markers:** `log-movie-idle`, `log-movie-loading`, `log-movie-error`, `log-movie-retry`, `log-movie-no-results`, `log-movie-results`, `log-movie-selected`, `log-movie-submit-error`; `what-to-watch-loading`, `what-to-watch-error`, `what-to-watch-retry`, `what-to-watch-no-active-event`, `what-to-watch-no-active-event-link`, `what-to-watch-empty`, `what-to-watch-all-watched`, `what-to-watch-readonly-note`, `what-to-watch-action-error`, `what-to-watch-card`, `what-to-watch-add`, `what-to-watch-show-watched`; `events-loading`, `events-error`, `events-error-retry`, `events-empty`, `events-list`; `event-loading`, `event-error`, `event-error-retry`, `event-not-found`, `event-not-found-back`, `event-movies-loading`, `event-movies-error`, `event-movies-error-retry`, `event-watch-list-loading`, `event-watch-list-error`, `event-watch-list-error-retry`. Existing Home hub and Add Movie selectors are untouched.
- **Backward compatibility:** existing `/api/watch-lists/movies` callers reading only `results` continue to work; `HomePreviewApiResponse` in `src/features/movies/home-preview.ts:21-37` stays unchanged; existing fixtures `{ results: ... }` remain valid.

## Test cases

All Cypress specs use the existing repo pattern. Define this helper in each UI spec and call it only inside a Mocha `function () { ... }` test body, never inside a navigation helper and never from an arrow function:

```ts
function requireSessionToken(this: Mocha.Context) {
  if (!Cypress.env("BOS_TEST_SESSION_TOKEN")) {
    this.skip();
  }
}
```

Each UI test begins `it("description", function () { requireSessionToken.call(this); ... })`; navigation helpers only take their handlers, set `cy.viewport(1280, 800)`, set `cy.setCookie("next-auth.session-token", Cypress.env("BOS_TEST_SESSION_TOKEN"))`, visit `/install`, register intercepts, and click. Register every `cy.intercept` before the click that triggers the request. For loading assertions use held response gates, not short delays: create a resolver with `let release!: () => void; const gate = new Promise<void>((resolve) => { release = resolve; });`, register `cy.intercept(url, (req) => gate.then(() => { req.reply(response); })).as(alias)` so the handler returns the waiting promise, assert the loading marker, release the gate inside `cy.then(() => release())`, and assert the loaded state. Release every gate created in a test. Define `triggerVisibilityRefresh()` exactly as in `cypress/e2e/home.cy.ts:340-346` (set `win.document.visibilityState` to `"visible"` with `configurable: true` and dispatch `new Event("visibilitychange")`).

### Shared fixtures and selectors

Define these constants in the relevant spec files (or a shared helper imported by them):

```ts
const matrixMovie = {
  id: 1,
  title: "The Matrix",
  poster_path: "/m.jpg",
  overview: "Neo",
  release_date: "1999-03-31",
};

const activeEventFixture = {
  data: {
    name: "Stinkfest 25",
    slug: "stinkfest-25",
    year: 2025,
    isLocked: false,
    _count: { movieViewing: 1 },
    _sum: { runtime: 120 },
  },
};

const archiveEventFixture = {
  id: "e1",
  name: "Stinkfest 25",
  slug: "stinkfest-25",
  year: 2025,
  isLocked: false,
  _count: { movieViewing: 1 },
  _sum: { runtime: 120 },
};

const missingEventFixture = {
  id: "e2",
  name: "Missing Event",
  slug: "missing-event",
  year: 2024,
  isLocked: false,
  _count: { movieViewing: 0 },
  _sum: { runtime: 0 },
};

const archiveEventsFixture = {
  data: [archiveEventFixture, missingEventFixture],
};

const eventDetailFixture = {
  data: {
    id: "e1",
    name: "Stinkfest 25",
    slug: "stinkfest-25",
    year: 2025,
    isLocked: false,
    backdropUrl: null,
    activeEvent: null,
    createdAt: "2025-01-01T00:00:00.000Z",
  },
};

const emptyMoviesFixture = { data: { movieViewing: [] } };

const moviesFixture = {
  data: {
    movieViewing: [
      {
        id: "viewing-1",
        viewingTime: "2025-01-01T12:00:00.000Z",
        movie: {
          id: "movie-1",
          title: "The Matrix",
          releaseDate: "1999-03-31",
          tagline: "Neo",
          overview: "Neo",
          poster: "/m.jpg",
        },
      },
    ],
  },
};

const baseMovie = {
  id: "movie-1",
  movieId: "movie-1",
  themoviedbId: 1,
  title: "The Matrix",
  poster: "/m.jpg",
  backdrop: "/b.jpg",
  genres: [],
  runtime: 120,
  releaseDate: "1999-03-31",
  tagline: "Neo",
  overview: "Neo",
  voteAverage: 8.7,
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2025-01-01T00:00:00.000Z",
  _count: { movieViewing: 0, watchListMovies: 0 },
};

const watchedMovie = {
  ...baseMovie,
  _count: { movieViewing: 1, watchListMovies: 1 },
};

const whatToWatchResult = (movie: typeof baseMovie, users: unknown[] = []) => ({
  movieId: movie.movieId,
  users,
  movie,
});

const whatToWatchSuccessFixture = {
  results: { "movie-1": whatToWatchResult(baseMovie) },
  hasActiveEvent: true,
};

const whatToWatchEmptyFixture = { results: {}, hasActiveEvent: true };
const whatToWatchNoActiveEventFixture = { results: {}, hasActiveEvent: false };
const whatToWatchAllWatchedFixture = {
  results: { "movie-1": whatToWatchResult(watchedMovie) },
  hasActiveEvent: true,
};

const viewerSession = {
  user: {
    id: "viewer-1",
    email: "viewer@example.com",
    emailVerified: true,
    role: "VIEWER",
    name: "Viewer",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

const unverifiedEditorSession = {
  user: {
    id: "unverified-1",
    email: "unverified@example.com",
    emailVerified: false,
    role: "EDITOR",
    name: "Unverified",
  },
  expires: "2099-01-01T00:00:00.000Z",
};
```

Exact selectors used below: Add Movie floating link `a[href="/movies/what-to-watch/add-movie"]`, Add Movie modal `dialog` with `[data-cy="add-movie-idle"]` and `input[name="search"]`; Show Watched checkbox `[data-cy="what-to-watch-show-watched"]`; Add Event link `a[href="/events/add-event"]`, Add Event dialog `dialog` with `h2` text `Add Event` and `input[name="name"]`; Log Movie submit button `cy.contains("button", "Log Movie")`; event detail log link `a[href="/events/stinkfest-25/log-movie"]`.

### Pure handler-helper spec: `cypress/e2e/watch-list-response.cy.ts`

1. **No active event returns the empty 200 shape and does not query rows.** Import `loadWatchListMovies`. Call with active lookup resolving `null` and a rows lookup that increments a counter. Assert result deep-equals `{ results: {}, hasActiveEvent: false }` and rows lookup called 0 times. Fails before implementation because the module does not exist; proves the no-active-event branch and no second query.
2. **Active event with no rows returns empty results with `hasActiveEvent: true`.** Call `loadWatchListMovies` with active lookup `{ eventId: "e1" }` and rows lookup returning `[]`; assert rows lookup received `"e1"` and result deep-equals `{ results: {}, hasActiveEvent: true }`. Fails before implementation; proves active event flag and delegation.
3. **Active event groups rows by movie and preserves sorting/users.** Call `buildWatchListResponse(true, rows)` with rows in scrambled order: movie D (user-5, voteAverage null), movie C (user-3, voteAverage 5), movie B (user-2, voteAverage 9), movie A (user-1, voteAverage 1), movie A (user-4, voteAverage 1). Assert result `hasActiveEvent` is true; `Object.keys(result.results)` order is A, B, C, D; assert exact objects: A has `id: "movie-a-user-1"`, `movieId: "movie-a"`, `movie: { id: "movie-a", title: "movie-a", voteAverage: 1 }`, `users: [{ id: "user-1" }, { id: "user-4" }]`; B has `id: "movie-b-user-2"`, `movieId: "movie-b"`, `movie: { id: "movie-b", title: "movie-b", voteAverage: 9 }`, `users: [{ id: "user-2" }]`; C has voteAverage 5 and user-3; D has voteAverage null and user-5. Also call `buildWatchListResponse(false, rows)` and assert `{ results: {}, hasActiveEvent: false }`. Fails before implementation; proves grouping, user-count priority, vote-average/null tie-break sorting, and both return flags.

### Log Movie spec: `cypress/e2e/log-movie.cy.ts`

Helper `visitLogMovie(searchHandler = { body: { results: [] } })`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set the token cookie, visit `/install`, intercept `GET /api/events` with `{ body: { data: [archiveEventFixture] } }` before clicking visible `a[href="/events"]`; before clicking `a[href="/events/stinkfest-25"]` intercept `GET /api/events/stinkfest-25` with `{ body: eventDetailFixture }`, `GET /api/events/stinkfest-25/movies` with `{ body: emptyMoviesFixture }`, `GET /api/events/stinkfest-25/watch-list` with `{ body: [] }`, and `GET /api/events/active*` with `{ body: activeEventFixture }`; click the event card. Before clicking `a[href="/events/stinkfest-25/log-movie"]` intercept `GET /api/movies/search*` with `searchHandler` as `searchRequest`; click the Log Movie link; assert `dialog` and `input[name="search"]` exist.

4. **Opens idle and sends no request for empty or whitespace input.** Use default helper. Assert `[data-cy="log-movie-idle"]` visible and contains `Search by title to log a movie.`; type `"   "`; assert idle remains, `@searchRequest.all` length 0, and `log-movie-results`, `log-movie-loading`, `log-movie-error`, `log-movie-no-results` do not exist. Fails before implementation because empty open sends a request and idle markup does not exist.
5. **Shows loading then results and keeps selection.** Use `searchHandler` returning a held gate that replies `{ body: { results: [matrixMovie] } }`; type `"matrix"`; assert `[data-cy="log-movie-loading"]` visible; release the gate; assert loading disappears, `[data-cy="log-movie-results"]` contains `The Matrix`, and idle/error/no-results are absent. Click the result button and assert `[data-cy="log-movie-selected"]` is visible and contains `The Matrix`; do not rely on the dialog/results list for this assertion. Fails before implementation because loading/results/selected markers do not exist.
6. **Shows no-results copy.** Use `searchHandler` `{ body: { results: [] } }`; type `"zzzzzz"`; assert `[data-cy="log-movie-no-results"]` visible with `No movies found for that title. Try another title.` and results absent. Fails before implementation because no-results state does not exist.
7. **Shows search error and retries successfully.** Use `searchHandler` with `let failSearch = true` returning 500 when true and `{ body: { results: [matrixMovie] } }` when false; type `"matrix"`; assert `[data-cy="log-movie-error"]` visible with `Couldn't search movies right now.`; then `cy.then(() => { failSearch = false; })`; click `[data-cy="log-movie-retry"]`; assert results contain `The Matrix` and error disappears. Fails before implementation because error/retry markup does not exist.
8. **Clearing results and failed searches returns to idle without new requests.** Use mutable `failSearch` handler starting with `{ body: { results: [matrixMovie] } }`; type `"matrix"`; after results appear read the current request count dynamically via `cy.get("@searchRequest.all").its("length").then((count) => { requestCountAfterResults = count; })` and assert it is at least 1; clear input; assert idle visible, results gone, and `cy.get("@searchRequest.all").its("length").should("eq", requestCountAfterResults)` (per-keystroke requests are allowed; only clearing must not add one); then `cy.then(() => { failSearch = true; })`; type `"matrix"`; assert `log-movie-error` visible; read the new count dynamically into `requestCountAfterError` and assert it is greater than `requestCountAfterResults`; clear input; assert idle visible, error gone, and count still equals `requestCountAfterError`. Fails before implementation because clearing still leaves the immediate query behavior.
9. **Failed log submit shows inline alert and stays on modal route.** Use helper with `{ body: { results: [matrixMovie] } }`; type `"matrix"` and click result button; intercept `POST /api/movies/log` with status 500 and body `{ statusCode: 500, statusMessage: "Internal Server Error" }` before clicking submit; click `cy.contains("button", "Log Movie")`; assert `[data-cy="log-movie-submit-error"]` visible with `Couldn't log this movie. Try again.`, pathname remains `/events/stinkfest-25/log-movie`, `cy.contains("button", "Log Movie")` is not disabled, and the dialog remains. Fails before implementation because the submit error is uncaught and no alert exists.

### What to Watch spec: `cypress/e2e/what-to-watch.cy.ts`

Helper `visitWhatToWatch(watchListHandler)`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set cookie, visit `/install`, intercept `GET /api/events/active*` with `{ body: activeEventFixture }` as `activeEvent`, intercept `GET /api/watch-lists/movies` with `watchListHandler` as `watchList`, then click visible `a[href="/movies/what-to-watch"]`. Helper `openAddMovieModal()` asserts the floating `a[href="/movies/what-to-watch/add-movie"]` is visible, clicks it, asserts pathname `/movies/what-to-watch/add-movie`, `dialog` exists, `[data-cy="add-movie-idle"]` is visible with `Search by title to add a movie.`, and `input[name="search"]` exists.

10. **Shows loading and keeps Add Movie modal while loading.** Register a held gate for `/api/watch-lists/movies` replying `whatToWatchSuccessFixture`; visit What to Watch; assert `[data-cy="what-to-watch-loading"]` visible, floating Add Movie link visible, and no cards/empty/error/no-active-event states. Call `openAddMovieModal()`; assert `[data-cy="what-to-watch-loading"]` is still rendered behind the modal; release the gate and close the modal via `dialog .modal-backdrop a`; assert pathname `/movies/what-to-watch` and `[data-cy="what-to-watch-card"]` contains `The Matrix`. Fails before implementation because loading marker and modal state branches do not exist.
11. **Renders cards for an active event with picks.** Use `{ body: whatToWatchSuccessFixture }`; assert loading disappears, `[data-cy="what-to-watch-card"]` length 1 contains `The Matrix`, error/empty/no-active-event/all-watched absent, `[data-cy="what-to-watch-readonly-note"]` absent, and floating Add Movie link visible. Fails before implementation because cards currently render without the new state markers/flag contract.
12. **Shows active-event empty state and keeps Add Movie modal.** Use `{ body: whatToWatchEmptyFixture }`; assert `[data-cy="what-to-watch-empty"]` visible with `No movies on the watch list yet.`, cards/no-active-event/error absent; call `openAddMovieModal()`. Fails before implementation because empty branch does not exist.
13. **Shows no-active-event state and keeps Add Movie modal.** Use `{ body: whatToWatchNoActiveEventFixture }`; assert `[data-cy="what-to-watch-no-active-event"]` visible with `No active event yet.` and `An admin can set an active event from an event page.`, `[data-cy="what-to-watch-no-active-event-link"]` has href `/events`, cards/empty/error absent; call `openAddMovieModal()`. Fails before implementation because no-active-event branch and `hasActiveEvent` UI handling do not exist.
14. **Shows all-watched guidance when Show Watched is off and cards when on.** Use `{ body: whatToWatchAllWatchedFixture }`; assert `[data-cy="what-to-watch-all-watched"]` visible with `All picks have been watched. Turn on Show Watched to see them.`, cards absent, floating Add Movie link present; call `openAddMovieModal()`; click `dialog .modal-backdrop a` and assert pathname `/movies/what-to-watch`; click `[data-cy="what-to-watch-show-watched"]`; assert URL contains `showWatched=true`, card appears with `grayscale` class and `Watched` badge, and all-watched message disappears. Fails before implementation because all watched cards are hidden leaving a blank area and no guidance marker exists.
15. **Shows request error, keeps Add Movie modal, and retries successfully.** Use watch-list handler with `let failRequest = true` returning status 500 while true and `{ body: whatToWatchSuccessFixture }` when false; assert `[data-cy="what-to-watch-error"]` visible with `Couldn't load What to Watch right now.`, floating Add Movie link visible; call `openAddMovieModal()`; click `dialog .modal-backdrop a` and assert pathname `/movies/what-to-watch`; `cy.then(() => { failRequest = false; })`; click `[data-cy="what-to-watch-retry"]`; assert card contains `The Matrix` and error gone. Fails before implementation because error/retry branches do not exist.
16. **Failed add shows inline alert, keeps cards, and is retryable.** Use `/api/watch-lists/movies` `{ body: whatToWatchSuccessFixture }`; intercept `POST /api/users/me/watch-list` with handler `let failAdd = true` returning 500 while true and `{ body: { result: { movie: { id: "movie-1" } } } }` when false as `addMovie`; click `[data-cy="what-to-watch-add"]`; assert `[data-cy="what-to-watch-action-error"]` visible with `Couldn't add this movie. Try again.`, card still exists, button not disabled; `cy.then(() => { failAdd = false; })`; click `[data-cy="what-to-watch-add"]`; wait until `cy.get("@addMovie.all").its("length").should("eq", 2)` and assert action error disappears and card remains. Fails before implementation because add errors are uncaught and no alert exists.
17. **Viewer sees read-only note and no add button.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, set viewport `1280x800`, set cookie, visit `/install`; intercept `GET **/api/auth/session*` with `{ body: viewerSession }` as `session`; call `triggerVisibilityRefresh()`; wait `@session`; then intercept `/api/events/active*` with `{ body: activeEventFixture }`, intercept `/api/watch-lists/movies` with `{ body: whatToWatchSuccessFixture }`, click visible `a[href="/movies/what-to-watch"]`; assert `[data-cy="what-to-watch-readonly-note"]` contains `can't add or vote`, `[data-cy="what-to-watch-add"]` does not exist, `a[href="/movies/what-to-watch/add-movie"]` does not exist, and card renders. Fails before implementation because the add button currently renders for all users and no read-only note exists.
18. **Unverified editor sees read-only note and no add button.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, use the same exact setup as test 17 but intercept `GET **/api/auth/session*` with `{ body: unverifiedEditorSession }`; assert note, no `[data-cy="what-to-watch-add"]`, no `a[href="/movies/what-to-watch/add-movie"]`, and card renders. Fails before implementation for the same reason.
19. **Live API contract matches active-event state.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, set viewport `1280x800`, set cookie, visit `/install`, wait for `#__nuxt` mount; call `cy.request("/api/events/active")` and `cy.request("/api/watch-lists/movies")`; assert watch-list response status 200, body has object `results` and boolean `hasActiveEvent`; assert `hasActiveEvent === (activeResponse.body.data !== null)`; when false assert `results` deep-equals `{}`. Fails before implementation because no-active-event requests receive 500 and active responses omit `hasActiveEvent`. If no local token is available, record this spec unrun, not pass.

### Events states spec: `cypress/e2e/events-states.cy.ts`

Helper `visitInstallWithEvents(eventsHandler)`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set cookie, visit `/install`, intercept `GET /api/events` with `eventsHandler` as `events`, click visible `a[href="/events"]`. Helper `openEventDetail()` registers `GET /api/events/stinkfest-25` as `event`, `GET /api/events/stinkfest-25/movies` as `movies`, `GET /api/events/stinkfest-25/watch-list` as `watchList` before clicking `a[href="/events/stinkfest-25"]`. Archive fixture is `archiveEventsFixture`; event detail success responses are `eventDetailFixture`, `emptyMoviesFixture`, and `[]`.

20. **Archive loading keeps playlist, Add Event link, and opens independent Add Event dialog.** Use held gate replying `archiveEventsFixture`; assert `[data-cy="events-loading"]` visible, `[data-cy="events-playlist"]` exists, and floating `a[href="/events/add-event"]` visible. Release the gate with `cy.then(() => release())`; assert `[data-cy="events-list"]` exists and loading disappears. Click `a[href="/events/add-event"]`; assert pathname `/events/add-event`, `dialog` contains `h2` `Add Event` and `input[name="name"]` exists, and `[data-cy="events-loading"]` and `[data-cy="events-list"]` do not exist (archive unmounted). Fails before implementation because archive loading/list markers do not exist.
21. **Archive success shows cards, playlist, and opens Add Event dialog.** Use `{ body: archiveEventsFixture }`; assert `[data-cy="events-list"]` exists, cards `a[href="/events/stinkfest-25"]` and `a[href="/events/missing-event"]` exist, `[data-cy="events-playlist"]` exists and `cy.get('[data-cy="events-playlist"]').prevAll().should("contain", "Stinkfest 25")` proves cards remain before the playlist, error/empty/loading absent, Add Event link present; click Add Event link and assert dialog markers on `/events/add-event` with `events-playlist` and cards absent. Fails before implementation because `events-list` marker does not exist.
22. **Archive empty keeps playlist and Add Event link and opens dialog.** Use `{ body: { data: [] } }`; assert `[data-cy="events-empty"]` visible with `No events yet.`, cards absent, `events-playlist` exists, Add Event link visible; click Add Event link and assert `/events/add-event` dialog markers with `events-empty` absent. Fails before implementation because empty state marker does not exist.
23. **Archive error keeps playlist and Add Event link and opens dialog.** Use `{ statusCode: 500, body: { statusCode: 500, statusMessage: "Internal Server Error" } }`; assert `[data-cy="events-error"]` visible with `Couldn't load events right now.`, retry button exists, cards absent, `events-playlist` exists, Add Event link visible; click Add Event link and assert `/events/add-event` dialog markers with `events-error` absent. Fails before implementation because error branch does not exist.
24. **Archive error retries successfully.** Use handler with `let failEvents = true` returning 500 while true and `{ body: archiveEventsFixture }` when false as `events`; assert error visible; `cy.then(() => { failEvents = false; })`; click `[data-cy="events-error-retry"]`; assert `[data-cy="events-list"]` contains `a[href="/events/stinkfest-25"]`, error gone, and `events-playlist` remains. Fails before implementation because retry branch does not exist.
25. **Event detail loading shows page spinner, section spinners, and hides controls until event loads.** Register held gates for event (`eventDetailFixture`), movies (`emptyMoviesFixture`), and watch-list (`[]`) before clicking the archive event card. Assert `[data-cy="event-loading"]` visible, floating `a[href="/events/stinkfest-25/log-movie"]` absent, and not-found/event-error/movies-error/watch-list-error absent. Release only the event gate with `cy.then(() => releaseEvent())`; assert event loading disappears, hero contains `Stinkfest 25`, and floating log link exists; assert `[data-cy="event-movies-loading"]` and `[data-cy="event-watch-list-loading"]` are visible. Release movies and watch-list gates with `cy.then(() => { releaseMovies(); releaseWatchList(); })`; assert both loading markers disappear and text `No movies watched yet` and `No movies in your watch list` render. Fails before implementation because no loading markers/control guard exist.
26. **Event detail not found from null event response.** Register archive success; before clicking `a[href="/events/missing-event"]` intercept `GET /api/events/missing-event` with `{ body: { data: null } }`, `GET /api/events/missing-event/movies` with `{ body: { data: null } }`, and `GET /api/events/missing-event/watch-list` with status 404. Assert `[data-cy="event-not-found"]` visible with `Event not found`, `[data-cy="event-not-found-back"]` href `/events`, floating `a[href="/events/missing-event/log-movie"]` absent, and event-error/movies-error/watch-list-error absent. Fails before implementation because no not-found branch exists.
27. **Event detail not found from 404 event response.** Same as test 26 but intercept `GET /api/events/missing-event` with status 404 and body `{ statusCode: 404, statusMessage: "Not Found" }`; assert the same not-found markers and absence of error/section-error markers. Fails before implementation for the same reason.
28. **Event detail event error shows alert, hides controls, and retries all reads.** Use handler `let failEvent = true` returning 500 while true and `{ body: eventDetailFixture }` when false as `event`; movies `{ body: emptyMoviesFixture }` as `movies`, watch-list `{ body: [] }` as `watchList`; click event card. Assert `[data-cy="event-error"]` visible with `Couldn't load this event.`, floating log link absent, hero absent, `event-error-retry` exists; assert `@event.all` length 2 (initial failed GET plus ofetch default retry), `@movies.all` length 1, and `@watchList.all` length 1; `cy.then(() => { failEvent = false; })`; click `event-error-retry`; assert hero `Stinkfest 25`, log link exists, event error gone, and `@event.all` length 3, `@movies.all` length 2, `@watchList.all` length 2 (retry refreshed all reads; event adds one successful request). Fails before implementation because event error/retry branch and control guard do not exist.
29. **Event detail movies section error is isolated and retryable.** Event success `{ body: eventDetailFixture }` as `event`; movies handler `let failMovies = true` returning 500 while true and `{ body: emptyMoviesFixture }` when false as `movies`; watch-list `{ body: [] }` as `watchList`; click event card. Assert `[data-cy="event-movies-error"]` visible with `Couldn't load watched movies.`, `[data-cy="event-movies-error-retry"]` exists, watch-list section text `No movies in your watch list` is rendered, hero exists, and watch-list error absent. `cy.then(() => { failMovies = false; })`; click `event-movies-error-retry`; assert movies error gone and `No movies watched yet` visible while watch-list remains. Fails before implementation because section error/retry branch does not exist.
30. **Event detail watch-list section error is isolated and retryable.** Event success `{ body: eventDetailFixture }` as `event`; movies `{ body: emptyMoviesFixture }` as `movies`; watch-list handler `let failWatchList = true` returning 500 while true and `{ body: [] }` when false as `watchList`; click event card. Assert `[data-cy="event-watch-list-error"]` visible with `Couldn't load the watch list.`, retry button exists, movies section text `No movies watched yet` rendered, hero exists, and movies error absent. `cy.then(() => { failWatchList = false; })`; click `event-watch-list-error-retry`; assert watch-list error gone and `No movies in your watch list` visible while movies section remains. Fails before implementation because section error/retry branch does not exist.

Helper `pushClientRoute(path)`: wait for `#__nuxt` to have `__vue_app__`, then call the Nuxt router programmatically and assert the new pathname:

```ts
function pushClientRoute(path: string) {
  cy.get("#__nuxt")
    .should(($el) => {
      expect(($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__).to
        .exist;
    })
    .then(($el) => {
      const app = (
        $el[0] as unknown as {
          __vue_app__: {
            config: {
              globalProperties: {
                $router: { push: (path: string) => Promise<unknown> };
              };
            };
          };
        }
      ).__vue_app__;
      return app.config.globalProperties.$router.push(path);
    });
  cy.location("pathname").should("eq", path);
}
```

Use exact setup for tests 31-33: call `requireSessionToken.call(this)`, viewport `1280x800`, set cookie, visit `/install`, wait for `#__nuxt` mount, then register the listed intercepts before calling `pushClientRoute`.

31. **Child modal renders while parent event detail is loading.** Register a held gate replying `eventDetailFixture` for `GET /api/events/stinkfest-25` as `event`, `emptyMoviesFixture` for `/api/events/stinkfest-25/movies` as `movies`, and `[]` for `/api/events/stinkfest-25/watch-list` as `watchList`; call `pushClientRoute("/events/stinkfest-25/log-movie")`. Assert `[data-cy="event-loading"]` visible, `dialog` exists, and `[data-cy="log-movie-idle"]` visible; release the event gate with `cy.then(() => release())`; assert event loading disappears and `dialog` still exists. This is regression coverage added by review F5; current source places `<NuxtPage />` outside branches, and the test fails if `<NuxtPage />` moves inside `v-else` or a state branch.
32. **Child modal renders while parent event detail errors.** Register event handler returning status 500 and body `{ statusCode: 500, statusMessage: "Internal Server Error" }` as `event`, `emptyMoviesFixture` as `movies`, and `[]` as `watchList`; call `pushClientRoute("/events/stinkfest-25/log-movie")`. Assert `[data-cy="event-error"]` visible, `dialog` exists, and `[data-cy="log-movie-idle"]` visible. Regression coverage for review F5.
33. **Child modal renders when parent event detail is not found.** Register `GET /api/events/stinkfest-25` with status 404 and body `{ statusCode: 404, statusMessage: "Not Found" }` as `event`, `/api/events/stinkfest-25/movies` with `{ data: null }` as `movies`, and `/api/events/stinkfest-25/watch-list` with status 404 as `watchList`; call `pushClientRoute("/events/stinkfest-25/log-movie")`. Assert `[data-cy="event-not-found"]` visible, `dialog` exists, and `[data-cy="log-movie-idle"]` visible. Regression coverage for review F5.

34. **Log Movie trims surrounding whitespace before searching.** In `cypress/e2e/log-movie.cy.ts`, use handler that pushes `String(req.query.search ?? "")` into `requestedSearches`, replies `{ body: { results: [matrixMovie] } }` only when `search === "matrix"` and `{ body: { results: [] } }` otherwise; call `visitLogMovie(handler)`, type `" matrix "` into `input[name="search"]`, and assert `[data-cy="log-movie-results"]` contains `The Matrix`. Then in `cy.then` assert `requestedSearches.length > 0`, every value satisfies `value === value.trim()`, `requestedSearches` does not include `" matrix "` or `"matrix "`, and the last value equals `"matrix"`. Regression coverage for review T2; fails if the query uses raw `search` instead of `trimmedSearch`.
35. **Event detail renders populated Movies Watched and Your Watch List cards.** In `cypress/e2e/events-states.cy.ts`, call `requireSessionToken.call(this)`, open `/events/stinkfest-25` via `visitInstallWithEvents({ body: archiveEventsFixture })` then register `GET /api/events/stinkfest-25` `{ body: eventDetailFixture }`, `GET /api/events/stinkfest-25/movies` `{ body: moviesFixture }`, and `GET /api/events/stinkfest-25/watch-list` `{ body: watchListFixture }`, then click `a[href="/events/stinkfest-25"]`. Assert `cy.contains("Edit The Matrix.").should("exist")`, `cy.contains("Remove The Matrix.").should("exist")`, and inspect `img` `src` attributes to assert one contains `/m.jpg` (watched card) and another contains `/p.jpg` (watch-list card); assert `cy.contains("No movies watched yet").should("not.exist")` and `cy.contains("No movies in your watch list").should("not.exist")`. Regression coverage for review T1; fails if either populated card branch stops rendering.

## Verification commands

Run from the repo root; do not print secrets.

1. Install, generate the Prisma client, capture the pre-change baseline before editing, then compare after editing. Run the first block before any source edits:

   ```bash
   (
     set -e
     pnpm install --frozen-lockfile
     pnpm prisma generate
     pnpm build
     pnpm typecheck > /tmp/bos-311-baseline.log 2>&1 || true
     baseline=$(grep -c "error TS" /tmp/bos-311-baseline.log || true)
     echo "baseline typecheck errors: $baseline"
     grep -E "src/pages/events/\[slug\]\.vue" /tmp/bos-311-baseline.log || true
   )
   ```

   Expected: install, `pnpm prisma generate`, and `pnpm build` succeed; record the observed pre-change error count and note any pre-existing `src/pages/events/[slug].vue` TS2339 errors (`activeEvent`/`backdropUrl`) present in the baseline. Prior #307 reports recorded 107 errors with existing generated deps; a sibling fresh install recorded 173 before generation, so never hardcode a count.

   After editing, run the comparison block:

   ```bash
   (
     set -e
     pnpm prisma generate
     pnpm build
     if pnpm typecheck > /tmp/bos-311-typecheck.log 2>&1; then
       echo "expected pnpm typecheck to exit nonzero"; exit 1
     fi
     normalize() {
       sed -E 's/\([0-9]+,[0-9]+\)//g' "$1" |
         { grep "error TS" || true; } | sort
     }
     normalize /tmp/bos-311-baseline.log > /tmp/bos-311-baseline.norm
     normalize /tmp/bos-311-typecheck.log > /tmp/bos-311-after.norm
     new_errors=$(comm -13 /tmp/bos-311-baseline.norm /tmp/bos-311-after.norm || true)
     if [ -n "$new_errors" ]; then
       echo "$new_errors"
       echo "new typecheck errors"
       exit 1
     fi
     touched='src/(pages/events/(\[slug\]/log-movie|index|\[slug\])\.vue|pages/movies/what-to-watch\.vue|features/watch-lists/watch-list-response\.ts|server/api/watch-lists/movies\.get\.ts)'
     if grep -E "$touched" /tmp/bos-311-after.norm |
       grep -Fvx -f /tmp/bos-311-baseline.norm; then
       echo "new touched-file type errors"
       exit 1
     fi
     echo "typecheck baseline comparison ok: no new errors"
   )
   ```

   Expected: block exits 0; `pnpm build` succeeds; the normalized post-change `error TS` set has no lines absent from the pre-change baseline; any error in a touched file is new only if its normalized line is absent from the baseline. The baseline may contain the two pre-existing `events/[slug].vue` TS2339 errors; those are filtered by the baseline comparison. The touched regex intentionally excludes `remove-movie.vue`, which this spec does not change.

2. Run the pure handler-helper spec without credentials or a server token:

   ```bash
   pnpm exec cypress run --spec cypress/e2e/watch-list-response.cy.ts
   ```

   Expected: all 3 tests pass. This spec covers `loadWatchListMovies` with stubbed lookups, both `hasActiveEvent` branches, grouping/sorting, and the no-rows-query assertion without DB mutation.

3. Start the app server with the local `.env`/database and run the new token-gated UI specs plus existing uncredentialed specs. Obtain `BOS_TEST_SESSION_TOKEN` without printing it from a verified `EDITOR` or `ADMIN` user in local DB via Prisma + `next-auth/jwt.encode({ token: { sub: <user id> }, secret: BOS_SESSION_STORAGE_SECRET })`, or supply an authorized login cookie. If no suitable token is available, record the token-gated specs as unrun, not pass.

   ```bash
   (
     set -e
     set -a; . ./.env; set +a
     export AUTH_ORIGIN=http://localhost:3000 PORT=3000
     [ -n "${BOS_TEST_SESSION_TOKEN:-}" ] || { echo "BOS_TEST_SESSION_TOKEN required"; exit 1; }
     if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then
       echo "port 3000 already serving before server start"; exit 1
     fi
     node .output/server/index.mjs > /tmp/bos-311-server.log 2>&1 &
     SERVER_PID=$!
     trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
     for i in $(seq 1 30); do
       if ! kill -0 "$SERVER_PID" 2>/dev/null; then
         echo "server exited during startup"; tail -20 /tmp/bos-311-server.log; exit 1
       fi
       if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then break; fi
       sleep 1
     done
     kill -0 "$SERVER_PID" 2>/dev/null || { echo "server not running after readiness"; tail -20 /tmp/bos-311-server.log; exit 1; }
     export CYPRESS_BOS_TEST_SESSION_TOKEN="$BOS_TEST_SESSION_TOKEN"
     pnpm exec cypress run \
       --spec cypress/e2e/log-movie.cy.ts,cypress/e2e/what-to-watch.cy.ts,cypress/e2e/events-states.cy.ts
     pnpm exec cypress run \
       --spec cypress/e2e/public-shell.cy.ts,cypress/e2e/install.cy.ts,cypress/e2e/active-event-response.cy.ts,cypress/e2e/home-preview.cy.ts
     if [ -n "${CYPRESS_admin_user:-}" ] && [ -n "${CYPRESS_admin_password:-}" ]; then
       pnpm exec cypress run \
         --spec cypress/e2e/home.cy.ts,cypress/e2e/add-movie.cy.ts,cypress/e2e/events.cy.ts,cypress/e2e/auth.cy.ts
     else
       echo "credentialed Cypress specs not run: admin credentials unavailable"
     fi
   )
   ```

   Expected: the three new token-gated specs pass (log-movie 7, what-to-watch 10, events-states 15 = 32 tests), including the live API `hasActiveEvent` check, padded trim query assertions, populated and empty event detail cards, playlist ordering, and child-route state coverage. Pure spec remains 3 tests; total new tests 35; with existing 41 uncredentialed tests total 76 passing. Existing uncredentialed specs remain 41/41. Credentialed `home.cy.ts`, `add-movie.cy.ts`, `events.cy.ts`, and `auth.cy.ts` run when credentials exist; record them unrun otherwise. The pure spec from command 2 runs separately and does not need the token.

4. Manual QA after implementation/validation: cover the #311 checklist for Log Movie idle/loading/no-results/error/retry and failed submit, What to Watch loading/cards/empty/no-active-event/all-watched/error/retry, failed add and viewer/unverified read-only states, Events archive loading/empty/error/retry with playlist and Add Event dialog, event detail loading/not-found/error/retry and section states, and confirm Home hub and Add Movie are unchanged.

## Docs and generated updates

- Update plan/spec/write-spec reports and ticket #311 stage/gate record only.
- No glossary or ADR change: existing active-event, watch-list, and What to Watch vocabulary is sufficient and changes are reversible presentation/fetch-state behavior.
- No `docs/agents/release.md` change; its generic changed-flow post-release check still applies.
- No Prisma schema migration or committed generated files; run `pnpm prisma generate` locally after install (as in Dockerfile and Verification command 1). No release note or dependency change.

## Rollback and stop points

- **Slice 1 rollback:** Revert `src/pages/events/[slug]/log-movie.vue` and delete `cypress/e2e/log-movie.cy.ts`. Add Movie and `/api/movies/log` stay unchanged.
- **Slice 2 rollback:** Revert `src/features/watch-lists/watch-list-response.ts`, `src/server/api/watch-lists/movies.get.ts`, and `src/pages/movies/what-to-watch.vue`; delete `cypress/e2e/watch-list-response.cy.ts` and `cypress/e2e/what-to-watch.cy.ts`. No data migration or schema state to undo; Home hub is unaffected.
- **Slice 3 rollback:** Revert `src/pages/events/index.vue` and `src/pages/events/[slug].vue`; delete `cypress/e2e/events-states.cy.ts`. Event APIs and child modal routes remain unchanged.
- **Stop if:** a child modal route (`/events/[slug]/log-movie`, `edit-movie`, `remove-movie`, `lock-event`, `unlock-event`, `upload-backdrop`, `set-event-active`, or `/movies/what-to-watch/add-movie`) is hidden or broken by state branches; the `watch-list-response` helper cannot preserve Prisma inference/typecheck without changing API behavior; Home hub/preview fixtures or selectors regress; `events.cy.ts` playlist assertions regress; `#309` changes role policy in a way that conflicts with the read-only note; or the token-gated Cypress chains require app test hooks or DB seeding to work. Route those cases back to `write-plan` and the human instead of deciding them in implementation.

## Open gaps

None.
