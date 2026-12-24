---
title: Give member pages consistent loading, empty, and error states
status: superseded
date: 2026-12-24
---

# Give member pages consistent loading, empty, and error states

## Source

- Ticket: [issue #311](https://github.com/dierkens-dev/basement-of-stinkology/issues/311)
- Plan: `docs/plans/2026-12-23-member-page-states.md` (status `active`)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-23-member-page-states-round-5.report.json` (`pass`, recommendation `proceed`, confidence 84)
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode` only); no new glossary term or ADR
- Discovery: `docs/discoveries/2026-12-23-post-public-shell-member-follow-ups.md` candidate 2 (ranked 1)
- Baseline: prior #307 reports record `pnpm build` exit 0, `pnpm typecheck` exit 1 with 107 pre-existing errors using existing generated/symlinked deps, and uncredentialed targeted Cypress passing 41/41. A fresh install requires `pnpm install --frozen-lockfile` and `pnpm prisma generate` (Dockerfile runs `pnpm prisma generate` after install); a sibling fresh-install log recorded 173 errors before client generation, and generated-client runs still contain pre-existing errors in `src/pages/events/[slug].vue`. This worktree has no `node_modules`, so implementation must capture its own pre-change baseline after install plus Prisma generate and compare normalized error sets as specified in Verification command 1 rather than assuming a fixed count.

## Change summary

Add explicit fetch states and failure feedback to Log Movie, What to Watch, the Events archive, and event detail without changing Home hub, Add Movie, auth, or role permissions. Log Movie mirrors Add Movie search handling and shows an inline error when logging fails. What to Watch consumes loading/error/empty/no-active-event/all-watched states, shows the add button only to verified editors with a read-only note for others, and shows an inline error when adding fails. `/api/watch-lists/movies` returns HTTP 200 with `{ results, hasActiveEvent }` in both active-event states through `loadWatchListMovies`/`buildWatchListResponse` in a new pure helper with injected lookup callbacks. Events archive shows loading, empty, and error/retry states while keeping the playlist and the independent Add Event link. Event detail shows page loading/not-found/event error states, section loading/error/retry for Movies Watched and Your Watch List, and hides floating controls unless event data exists. Add one handler-helper Cypress spec, three token-gated client-navigation Cypress specs, and additive `data-cy` markers. No schema, migration, auth, or role changes.

## Code touchpoints

### Slice 1: Log Movie

1. **`src/pages/events/[slug]/log-movie.vue`**
   - In script setup, replace lines 9-17 with Add Movie parity:

     ```ts
     const search = ref("");
     const trimmedSearch = computed(() => search.value.trim());
     const hasQuery = computed(() => trimmedSearch.value.length > 0);
     const selectedMovie = ref<Movie | null>(null);

     const { data, error, pending, refresh } = await useFetch(
       `/api/movies/search`,
       {
         query: { search: trimmedSearch },
         immediate: false,
         watch: false,
       },
     );

     watch(trimmedSearch, (value) => {
       if (value.length > 0) {
         refresh();
       }
     });
     ```

     Keep `handleSearchUpdateValue`, `Movie`, `handleMovieClick` (including `trackEvent("event-movie-picked")`), `useFocus`, and `escapeDialog(path)` behavior unchanged.

   - Add `const submitError = ref<string | null>(null);` beside `isSubmitting`. In `handleLogMovieClick`, set `submitError.value = null` after the selected-movie guard, keep the existing try body, add `catch { submitError.value = "Couldn't log this movie. Try again."; }`, and keep `finally { isSubmitting.value = false; }`. On failure do not navigate; on success keep the existing external `navigateTo` to `/events/${slug}#${movie.result.movie.id}` and `refreshNuxtData` call unchanged.
   - In the template, replace the single results `v-if` list at lines 101-138 with these branches in order, keeping the existing result list markup in the final `v-else`:
     - `v-if="!hasQuery"` paragraph `data-cy="log-movie-idle"` class `text-sm text-base-content/70 py-4` text `Search by title to log a movie.`
     - `v-else-if="pending"` div `data-cy="log-movie-loading"` class `flex justify-center py-4` containing `<div class="loading loading-bars loading-lg"></div>`.
     - `v-else-if="error"` div `data-cy="log-movie-error"` class `alert alert-error flex justify-between items-center` with `<span>Couldn't search movies right now.</span>` and `<button type="button" class="btn btn-sm" data-cy="log-movie-retry" @click="refresh()">Try again</button>`.
     - `v-else-if="!data?.results?.length"` paragraph `data-cy="log-movie-no-results"` class `text-sm text-base-content/70 py-4` text `No movies found for that title. Try another title.`
     - `v-else` existing `<ul>` with `data-cy="log-movie-results"` and existing class/markup.
   - Keep the selected movie preview unchanged. Immediately before `.modal-action` add:
     ```html
     <div
       v-if="submitError"
       data-cy="log-movie-submit-error"
       class="alert alert-error mt-4"
     >
       <span>{{ submitError }}</span>
     </div>
     ```
   - Do not change Add Movie, the modal backdrop/escape links, or `/api/movies/log`.

### Slice 2: What to Watch and watch-list API

2. **`src/features/watch-lists/watch-list-response.ts` (new)**
   - Add this complete module. Prisma computed movie fields (`voteAverage`, `title`, `genres`, etc.) are loose `Prisma.JsonValue`/`unknown` values from `src/services/prisma.server.ts`, so `voteAverage` is typed `unknown` and narrowed with `typeof === "number"`; do not type it `number | null` and do not preserve the old local `Result` alias unchanged:

     ```ts
     export type WatchListMovieRow = {
       movieId: string;
       user: unknown;
       movie: { voteAverage?: unknown };
     };

     export type ActiveEventLookup = () => Promise<{ eventId: string } | null>;

     export type WatchListRowsLookup<T extends WatchListMovieRow> = (
       eventId: string,
     ) => Promise<T[]>;

     export type WithUsers<T extends WatchListMovieRow> = Omit<T, "user"> & {
       users: Array<T["user"]>;
     };

     export type WatchListResponse<T extends WatchListMovieRow> =
       | { results: Record<string, never>; hasActiveEvent: false }
       | { results: Record<string, WithUsers<T>>; hasActiveEvent: true };

     export async function loadWatchListMovies<T extends WatchListMovieRow>(
       lookupActiveEvent: ActiveEventLookup,
       lookupWatchListMovies: WatchListRowsLookup<T>,
     ): Promise<WatchListResponse<T>> {
       const activeEvent = await lookupActiveEvent();
       if (!activeEvent) {
         return { results: {}, hasActiveEvent: false };
       }
       const rows = await lookupWatchListMovies(activeEvent.eventId);
       return buildWatchListResponse(true, rows);
     }

     export function buildWatchListResponse<T extends WatchListMovieRow>(
       hasActiveEvent: boolean,
       watchListMovies: T[],
     ): WatchListResponse<T> {
       if (!hasActiveEvent) {
         return { results: {}, hasActiveEvent: false };
       }

       const results = watchListMovies.reduce<Record<string, WithUsers<T>>>(
         (acc, { user, ...value }) => {
           if (!acc[value.movieId]) {
             acc[value.movieId] = { ...value, users: [] } as WithUsers<T>;
           }
           acc[value.movieId].users.push(user as T["user"]);
           return acc;
         },
         {},
       );

       const sortedResults = Object.fromEntries(
         Object.entries(results).sort(([, a], [, b]) => {
           if (a.users.length === b.users.length) {
             const aVote = a.movie.voteAverage;
             const bVote = b.movie.voteAverage;

             if (typeof aVote !== "number" && typeof bVote === "number") {
               return 1;
             }
             if (typeof aVote === "number" && typeof bVote !== "number") {
               return -1;
             }
             if (typeof aVote === "number" && typeof bVote === "number") {
               return bVote - aVote;
             }
             return 0;
           }
           return b.users.length - a.users.length;
         }),
       );

       return { results: sortedResults, hasActiveEvent: true };
     }
     ```

   - This module replaces the handler's local grouping/sorting and adds `hasActiveEvent`; no storage or schema change. Keep Prisma lookup callbacks in the handler typed from Prisma inference, which is compatible with `WatchListMovieRow` because `movie.voteAverage` is accepted as `unknown`.

3. **`src/server/api/watch-lists/movies.get.ts`**
   - Replace the handler body with a thin Prisma lookup wrapper:

     ```ts
     import { loadWatchListMovies } from "~/features/watch-lists/watch-list-response";
     import { prisma } from "~/services/prisma.server";

     export default defineEventHandler(async () => {
       return loadWatchListMovies(
         () =>
           prisma.activeEvent.findFirst({
             where: { id: 1 },
             select: { eventId: true },
           }),
         (eventId) =>
           prisma.userWatchListMovie.findMany({
             where: { eventId },
             select: {
               movie: {
                 select: {
                   _count: true,
                   backdrop: true,
                   createdAt: true,
                   genres: true,
                   id: true,
                   overview: true,
                   poster: true,
                   releaseDate: true,
                   runtime: true,
                   tagline: true,
                   themoviedbId: true,
                   title: true,
                   updatedAt: true,
                   voteAverage: true,
                 },
               },
               user: true,
               movieId: true,
             },
             orderBy: {
               movie: {
                 watchListMovies: { _count: "desc" },
               },
             },
           }),
       );
     });
     ```

   - Remove the HTTP 500 `createError` for missing `ActiveEvent`; the `hasActiveEvent: false` return path replaces it. No other endpoint changes.

4. **`src/pages/movies/what-to-watch.vue`**
   - Change line 9 to `const { data, error, pending, refresh } = useFetch("/api/watch-lists/movies");`.
   - Add computed helpers beside `showWatched`:
     ```ts
     const results = computed(() => Object.values(data.value?.results ?? {}));
     const visibleResults = computed(() =>
       showWatched.value
         ? results.value
         : results.value.filter(({ movie }) => movie._count.movieViewing === 0),
     );
     const hasResults = computed(() => results.value.length > 0);
     const hasVisibleResults = computed(() => visibleResults.value.length > 0);
     ```
     Keep the `showWatched` query watcher and URL update unchanged. Add `data-cy="what-to-watch-show-watched"` to the existing Show Watched checkbox input at lines 65-68 without changing its label or `v-model`.
   - Add `const actionError = ref<string | null>(null);`. In `handleAddMovieClick` set `actionError.value = null` at start after setting `isSubmitting`, keep the existing POST/track/refresh body, add `catch { actionError.value = "Couldn't add this movie. Try again."; }`, and keep `finally { isSubmitting.value = null; }`.
   - Keep the `<NuxtPage />` at line 51 as the first child of the root div, outside every state branch, so `/movies/what-to-watch/add-movie` still renders. Keep the floating Add Movie link at lines 53-60 unchanged.
   - Inside the container after the divider (`line 71`), add:
     - Read-only note for viewers/unverified accounts, rendered above state content:
       ```html
       <p
         v-if="currentUser && !isEditor(currentUser)"
         data-cy="what-to-watch-readonly-note"
         class="text-sm text-base-content/70 mb-3"
       >
         Your account can view the list but can't add or vote. Ask an admin if
         you need edit access.
       </p>
       ```
     - Inline add error:
       ```html
       <div
         v-if="actionError"
         data-cy="what-to-watch-action-error"
         class="alert alert-error mb-4"
       >
         <span>{{ actionError }}</span>
       </div>
       ```
   - Replace lines 72-207 with these state branches in order:
     - `v-if="pending"` div `data-cy="what-to-watch-loading"` class `flex justify-center py-12` containing the existing loading bars.
     - `v-else-if="error"` div `data-cy="what-to-watch-error"` class `alert alert-error flex justify-between items-center` with `<span>Couldn't load What to Watch right now.</span>` and button `type="button" class="btn btn-sm" data-cy="what-to-watch-retry" @click="refresh()"` text `Try again`.
     - `v-else-if="data?.hasActiveEvent === false"` card wrapper `data-cy="what-to-watch-no-active-event"` class `container mx-auto p-3` with a `card card-bordered shadow` containing `<h2 class="card-title">No active event yet.</h2>`, `<p class="text-base-content/70">An admin can set an active event from an event page.</p>`, and `<NuxtLink to="/events" class="btn btn-primary mt-2" data-cy="what-to-watch-no-active-event-link">Events</NuxtLink>`.
     - `v-else-if="!hasResults"` div `data-cy="what-to-watch-empty"` class `text-center py-12` with `<h3 class="text-xl font-semibold mb-2">No movies on the watch list yet.</h3>`.
     - `v-else-if="!hasVisibleResults"` div `data-cy="what-to-watch-all-watched"` class `text-center py-12` with `<p class="text-base-content/70">All picks have been watched. Turn on Show Watched to see them.</p>`.
     - `v-else` existing flex card container, iterating `visibleResults` instead of `data.results`. Remove the `hidden` class condition from the card `:class`; keep the `grayscale relative indicator opacity-50` condition for watched cards. Add `data-cy="what-to-watch-card"` to each card div.
     - On the per-card `SubmitButton`, change `v-if` to `isEditor(currentUser) && users.findIndex((user) => user.id === currentUser?.id) === -1` and add `data-cy="what-to-watch-add"`. Keep loading/disabled bindings, icon, and click handler otherwise unchanged.
   - Existing `showWatched`, images, titles, metadata, avatar/contributor rendering, and delete/add behavior otherwise stay unchanged.

5. **`src/components/HomeHub.vue` / `src/features/movies/home-preview.ts`**
   - No changes. `HomePreviewApiResponse` reads only `results`; Home hub ignores `hasActiveEvent` and still skips `/api/watch-lists/movies` when it has no active event (`HomeHub.vue:25-34`). Keep existing fixtures without the field valid.

### Slice 3: Events archive and event detail

6. **`src/pages/events/index.vue`**
   - Change line 8 to `const { data: events, error, pending, refresh } = useFetch("/api/events");`.
   - Keep `<NuxtPage />` at line 15 outside state branches. Keep the Add Event floating link at lines 17-22 outside state branches.
   - Replace the bare `v-for` cards at lines 24-61 with:
     - `v-if="pending"` div `data-cy="events-loading"` class `flex justify-center py-12` with loading bars.
     - `v-else-if="error"` div `data-cy="events-error"` class `alert alert-error flex justify-between items-center` with `<span>Couldn't load events right now.</span>` and button `type="button" class="btn btn-sm" data-cy="events-error-retry" @click="refresh()"` text `Try again`.
     - `v-else-if="!events?.data?.length"` div `data-cy="events-empty"` class `text-center py-12` with `<h3 class="text-xl font-semibold mb-2">No events yet.</h3>`.
     - `v-else` template containing a `div` with `data-cy="events-list"` wrapping the existing event card `v-for` block at lines 24-61 unchanged, using `events.data`.
   - Keep `data-cy="events-playlist"` and its playlist markup at lines 62-71 outside all archive state branches so it renders in loading, error, empty, and success states.
   - `/events/add-event` is an independent sibling route from `src/pages/events/add-event.vue`; do not change it and do not expect it to render inside the archive page.

7. **`src/pages/events/[slug].vue`**
   - Replace lines 12-20 with destructured state and refresh handles:

     ```ts
     const {
       data: event,
       error: eventError,
       pending: eventPending,
       refresh: refreshEvent,
     } = useFetch(`/api/events/${slug}`, { key: `events/${slug}` });
     const {
       data: movies,
       error: moviesError,
       pending: moviesPending,
       refresh: refreshMovies,
     } = useFetch(`/api/events/${slug}/movies`, { key: `${slug}/movies` });
     const {
       data: watchListMovies,
       error: watchListError,
       pending: watchListPending,
       refresh: refreshWatchList,
     } = useFetch(`/api/events/${slug}/watch-list`, {
       key: `${slug}/watch-list`,
     });

     const eventNotFound = computed(() => {
       if (eventPending.value) return false;
       if (eventError.value) return eventError.value.statusCode === 404;
       return event.value?.data == null;
     });

     async function retryEvent() {
       await Promise.all([refreshEvent(), refreshMovies(), refreshWatchList()]);
     }
     ```

   - Keep `<NuxtPage />` line 28 at top outside state branches. Wrap the floating controls, hero, and sections in page-level branches after `<NuxtPage />`:
     - `v-if="eventPending"` div `data-cy="event-loading"` class `flex justify-center py-12` with loading bars.
     - `v-else-if="eventNotFound"` div `data-cy="event-not-found"` class `container mx-auto p-3` with a `card card-bordered shadow` / `card-body` containing `<h1 class="card-title">Event not found</h1>` and `<NuxtLink to="/events" class="btn btn-primary mt-2" data-cy="event-not-found-back">Back to events</NuxtLink>`.
     - `v-else-if="eventError"` div `data-cy="event-error"` class `alert alert-error flex justify-between items-center` with `<span>Couldn't load this event.</span>` and button `type="button" class="btn btn-sm" data-cy="event-error-retry" @click="retryEvent()"` text `Try again`.
     - `v-else` template containing current floating controls, hero, and container unchanged except:
       - Editor controls condition becomes `isEditor(user) && event?.data && !event.data.isLocked`; admin locked controls remain `isAdmin(user) && event?.data?.isLocked`. Floating controls render only in this branch, so they are absent during loading, error, and not-found.
       - In Movies Watched section, replace the current `v-if` branches with `moviesPending` loading div `data-cy="event-movies-loading"` (existing spinner markup), `moviesError` alert `data-cy="event-movies-error"` with `<span>Couldn't load watched movies.</span>` and button `data-cy="event-movies-error-retry" @click="refreshMovies()"` text `Try again`, then existing watched-cards branch, then existing empty branch unchanged.
       - In Your Watch List section for editors, replace the current `v-if` branches with `watchListPending` loading div `data-cy="event-watch-list-loading"`, `watchListError` alert `data-cy="event-watch-list-error"` with `<span>Couldn't load the watch list.</span>` and button `data-cy="event-watch-list-error-retry" @click="refreshWatchList()"` text `Try again`, then existing watch-list cards branch, then existing empty branch unchanged.
   - Keep existing keys, hero markup, section headings, existing empty copy (`No movies watched yet`, `No movies in your watch list`), and modal child route behavior unchanged.

## Data and interface shapes

- **`/api/watch-lists/movies` response, no active event:** HTTP 200 `{ "results": {}, "hasActiveEvent": false }`.
- **`/api/watch-lists/movies` response, active event:** HTTP 200 `{ "results": Record<string, { movieId: string; movie: { _count: { movieViewing: number; watchListMovies: number }; backdrop: string | null; createdAt: string; genres: string[]; id: string; overview: string | null; poster: string | null; releaseDate: string | null; runtime: number | null; tagline: string | null; themoviedbId: number; title: string; updatedAt: string; voteAverage: number | null }; users: User[] }>, "hasActiveEvent": true }`. Existing fields and sorting are unchanged; `hasActiveEvent` is additive. The computed Prisma fields are serialized as their JSON values (`genres` array, numeric fields numbers, strings as strings); the helper types them loosely and only narrows `voteAverage` with `typeof === "number"` when sorting.
- **Helper contracts:** `loadWatchListMovies(lookupActiveEvent, lookupWatchListMovies)` returns the false branch without calling `lookupWatchListMovies` when `lookupActiveEvent()` resolves `null`; otherwise it calls `lookupWatchListMovies(eventId)` and delegates to `buildWatchListResponse(true, rows)`. `buildWatchListResponse(false, rows)` returns `{ results: {}, hasActiveEvent: false }`; `buildWatchListResponse(true, rows)` groups and sorts rows and returns `{ results, hasActiveEvent: true }`.
- **Log Movie local state:** `search: string`, `trimmedSearch: computed string`, `hasQuery: computed boolean`, `selectedMovie: Movie | null`, `submitError: string | null`; search query `search=trimmedSearch` is sent only when non-empty; submit body remains `{ moviedbId: selectedMovie.id, eventSlug: slug }`; failure message is `Couldn't log this movie. Try again.`.
- **What to Watch local state:** `actionError: string | null`; `results`, `visibleResults`, `hasResults`, `hasVisibleResults` computeds; no persistence; existing `showWatched` query param stays `String(boolean)`.
- **Events/Event detail local state:** fetch handles `error`/`pending`/`refresh` added to existing `useFetch` calls; no API response shape changes for `/api/events`, `/api/events/[slug]`, `/api/events/[slug]/movies`, or `/api/events/[slug]/watch-list`.
- **New `data-cy` markers:** `log-movie-idle`, `log-movie-loading`, `log-movie-error`, `log-movie-retry`, `log-movie-no-results`, `log-movie-results`, `log-movie-submit-error`; `what-to-watch-loading`, `what-to-watch-error`, `what-to-watch-retry`, `what-to-watch-no-active-event`, `what-to-watch-no-active-event-link`, `what-to-watch-empty`, `what-to-watch-all-watched`, `what-to-watch-readonly-note`, `what-to-watch-action-error`, `what-to-watch-card`, `what-to-watch-add`, `what-to-watch-show-watched`; `events-loading`, `events-error`, `events-error-retry`, `events-empty`, `events-list`; `event-loading`, `event-error`, `event-error-retry`, `event-not-found`, `event-not-found-back`, `event-movies-loading`, `event-movies-error`, `event-movies-error-retry`, `event-watch-list-loading`, `event-watch-list-error`, `event-watch-list-error-retry`. Existing Home hub and Add Movie selectors are untouched.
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
3. **Active event groups rows by movie and preserves sorting/users.** Call `buildWatchListResponse(true, rows)` with rows for movie A (2 users), movie B (1 user, voteAverage 9), movie C (1 user, voteAverage 5), and movie D (1 user, voteAverage null). Assert result `hasActiveEvent` is true; `Object.keys(result.results)` order is A, B, C, D; A's `users` array has both users and each movie object keeps its fields; null vote average sorts after numeric vote averages. Also call `buildWatchListResponse(false, rows)` and assert `{ results: {}, hasActiveEvent: false }`. Fails before implementation; proves grouping/sorting and both return flags.

### Log Movie spec: `cypress/e2e/log-movie.cy.ts`

Helper `visitLogMovie(searchHandler = { body: { results: [] } })`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set the token cookie, visit `/install`, intercept `GET /api/events` with `{ body: { data: [archiveEventFixture] } }` before clicking visible `a[href="/events"]`; before clicking `a[href="/events/stinkfest-25"]` intercept `GET /api/events/stinkfest-25` with `{ body: eventDetailFixture }`, `GET /api/events/stinkfest-25/movies` with `{ body: emptyMoviesFixture }`, `GET /api/events/stinkfest-25/watch-list` with `{ body: [] }`, and `GET /api/events/active*` with `{ body: activeEventFixture }`; click the event card. Before clicking `a[href="/events/stinkfest-25/log-movie"]` intercept `GET /api/movies/search*` with `searchHandler` as `searchRequest`; click the Log Movie link; assert `dialog` and `input[name="search"]` exist.

4. **Opens idle and sends no request for empty or whitespace input.** Use default helper. Assert `[data-cy="log-movie-idle"]` visible and contains `Search by title to log a movie.`; type `"   "`; assert idle remains, `@searchRequest.all` length 0, and `log-movie-results`, `log-movie-loading`, `log-movie-error`, `log-movie-no-results` do not exist. Fails before implementation because empty open sends a request and idle markup does not exist.
5. **Shows loading then results and keeps selection.** Use `searchHandler` returning a held gate that replies `{ body: { results: [matrixMovie] } }`; type `"matrix"`; assert `[data-cy="log-movie-loading"]` visible; release the gate; assert loading disappears, `[data-cy="log-movie-results"]` contains `The Matrix`, and idle/error/no-results are absent. Click the result button and assert the selected preview shows `The Matrix`. Fails before implementation because loading/results markers do not exist.
6. **Shows no-results copy.** Use `searchHandler` `{ body: { results: [] } }`; type `"zzzzzz"`; assert `[data-cy="log-movie-no-results"]` visible with `No movies found for that title. Try another title.` and results absent. Fails before implementation because no-results state does not exist.
7. **Shows search error and retries successfully.** Use `searchHandler` with `let failSearch = true` returning 500 when true and `{ body: { results: [matrixMovie] } }` when false; type `"matrix"`; assert `[data-cy="log-movie-error"]` visible with `Couldn't search movies right now.`; then `cy.then(() => { failSearch = false; })`; click `[data-cy="log-movie-retry"]`; assert results contain `The Matrix` and error disappears. Fails before implementation because error/retry markup does not exist.
8. **Clearing results and failed searches returns to idle without new requests.** Use mutable `failSearch` handler starting with `{ body: { results: [matrixMovie] } }`; type `"matrix"`; after results appear read the current request count dynamically via `cy.get("@searchRequest.all").its("length").then((count) => { requestCountAfterResults = count; })` and assert it is at least 1; clear input; assert idle visible, results gone, and `cy.get("@searchRequest.all").its("length").should("eq", requestCountAfterResults)` (per-keystroke requests are allowed; only clearing must not add one); then `cy.then(() => { failSearch = true; })`; type `"matrix"`; assert `log-movie-error` visible; read the new count dynamically into `requestCountAfterError` and assert it is greater than `requestCountAfterResults`; clear input; assert idle visible, error gone, and count still equals `requestCountAfterError`. Fails before implementation because clearing still leaves the immediate query behavior.
9. **Failed log submit shows inline alert and stays on modal route.** Use helper with `{ body: { results: [matrixMovie] } }`; type `"matrix"` and click result button; intercept `POST /api/movies/log` with status 500 and body `{ statusCode: 500, statusMessage: "Internal Server Error" }` before clicking submit; click `cy.contains("button", "Log Movie")`; assert `[data-cy="log-movie-submit-error"]` visible with `Couldn't log this movie. Try again.`, pathname remains `/events/stinkfest-25/log-movie`, `cy.contains("button", "Log Movie")` is not disabled, and the dialog remains. Fails before implementation because the submit error is uncaught and no alert exists.

### What to Watch spec: `cypress/e2e/what-to-watch.cy.ts`

Helper `visitWhatToWatch(watchListHandler)`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set cookie, visit `/install`, intercept `GET /api/events/active*` with `{ body: activeEventFixture }` as `activeEvent`, intercept `GET /api/watch-lists/movies` with `watchListHandler` as `watchList`, then click visible `a[href="/movies/what-to-watch"]`. Helper `openAddMovieModal()` asserts the floating `a[href="/movies/what-to-watch/add-movie"]` is visible, clicks it, asserts pathname `/movies/what-to-watch/add-movie`, `dialog` exists, `[data-cy="add-movie-idle"]` is visible with `Search by title to add a movie.`, and `input[name="search"]` exists.

10. **Shows loading and keeps Add Movie modal while loading.** Register a held gate for `/api/watch-lists/movies` replying `whatToWatchSuccessFixture`; visit What to Watch; assert `[data-cy="what-to-watch-loading"]` visible, floating Add Movie link visible, and no cards/empty/error/no-active-event states. Call `openAddMovieModal()`; assert `[data-cy="what-to-watch-loading"]` is still rendered behind the modal; release the gate and close the modal via `dialog .modal-backdrop a`; assert pathname `/movies/what-to-watch` and `[data-cy="what-to-watch-card"]` contains `The Matrix`. Fails before implementation because loading marker and modal state branches do not exist.
11. **Renders cards for an active event with picks.** Use `{ body: whatToWatchSuccessFixture }`; assert loading disappears, `[data-cy="what-to-watch-card"]` length 1 contains `The Matrix`, error/empty/no-active-event/all-watched absent, and floating Add Movie link visible. Fails before implementation because cards currently render without the new state markers/flag contract.
12. **Shows active-event empty state and keeps Add Movie modal.** Use `{ body: whatToWatchEmptyFixture }`; assert `[data-cy="what-to-watch-empty"]` visible with `No movies on the watch list yet.`, cards/no-active-event/error absent; call `openAddMovieModal()`. Fails before implementation because empty branch does not exist.
13. **Shows no-active-event state and keeps Add Movie modal.** Use `{ body: whatToWatchNoActiveEventFixture }`; assert `[data-cy="what-to-watch-no-active-event"]` visible with `No active event yet.` and `An admin can set an active event from an event page.`, `[data-cy="what-to-watch-no-active-event-link"]` has href `/events`, cards/empty/error absent; call `openAddMovieModal()`. Fails before implementation because no-active-event branch and `hasActiveEvent` UI handling do not exist.
14. **Shows all-watched guidance when Show Watched is off and cards when on.** Use `{ body: whatToWatchAllWatchedFixture }`; assert `[data-cy="what-to-watch-all-watched"]` visible with `All picks have been watched. Turn on Show Watched to see them.`, cards absent, floating Add Movie link present; call `openAddMovieModal()`; click `dialog .modal-backdrop a` and assert pathname `/movies/what-to-watch`; click `[data-cy="what-to-watch-show-watched"]`; assert URL contains `showWatched=true`, card appears with `grayscale` class and `Watched` badge, and all-watched message disappears. Fails before implementation because all watched cards are hidden leaving a blank area and no guidance marker exists.
15. **Shows request error, keeps Add Movie modal, and retries successfully.** Use watch-list handler with `let failRequest = true` returning status 500 while true and `{ body: whatToWatchSuccessFixture }` when false; assert `[data-cy="what-to-watch-error"]` visible with `Couldn't load What to Watch right now.`, floating Add Movie link visible; call `openAddMovieModal()`; click `dialog .modal-backdrop a` and assert pathname `/movies/what-to-watch`; `cy.then(() => { failRequest = false; })`; click `[data-cy="what-to-watch-retry"]`; assert card contains `The Matrix` and error gone. Fails before implementation because error/retry branches do not exist.
16. **Failed add shows inline alert, keeps cards, and is retryable.** Use `/api/watch-lists/movies` `{ body: whatToWatchSuccessFixture }`; intercept `POST /api/users/me/watch-list` with handler `let failAdd = true` returning 500 while true and `{ body: { result: { movie: { id: "movie-1" } } } }` when false as `addMovie`; click `[data-cy="what-to-watch-add"]`; assert `[data-cy="what-to-watch-action-error"]` visible with `Couldn't add this movie. Try again.`, card still exists, button not disabled; `cy.then(() => { failAdd = false; })`; click `[data-cy="what-to-watch-add"]`; wait until `cy.get("@addMovie.all").its("length").should("eq", 2)` and assert action error disappears and card remains. Fails before implementation because add errors are uncaught and no alert exists.
17. **Viewer sees read-only note and no add button.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, set viewport `1280x800`, set cookie, visit `/install`; intercept `GET **/api/auth/session*` with `{ body: viewerSession }` as `session`; call `triggerVisibilityRefresh()`; wait `@session`; then intercept `/api/events/active*` with `{ body: activeEventFixture }`, intercept `/api/watch-lists/movies` with `{ body: whatToWatchSuccessFixture }`, click visible `a[href="/movies/what-to-watch"]`; assert `[data-cy="what-to-watch-readonly-note"]` contains `can't add or vote`, `[data-cy="what-to-watch-add"]` does not exist, and card renders. Fails before implementation because the add button currently renders for all users and no read-only note exists.
18. **Unverified editor sees read-only note and no add button.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, use the same exact setup as test 17 but intercept `GET **/api/auth/session*` with `{ body: unverifiedEditorSession }`; assert note, no add button, and card renders. Fails before implementation for the same reason.
19. **Live API contract matches active-event state.** Inside `it("...", function () { requireSessionToken.call(this); ... })`, set viewport `1280x800`, set cookie, visit `/install`, wait for `#__nuxt` mount; call `cy.request("/api/events/active")` and `cy.request("/api/watch-lists/movies")`; assert watch-list response status 200, body has object `results` and boolean `hasActiveEvent`; assert `hasActiveEvent === (activeResponse.body.data !== null)`; when false assert `results` deep-equals `{}`. Fails before implementation because no-active-event requests receive 500 and active responses omit `hasActiveEvent`. If no local token is available, record this spec unrun, not pass.

### Events states spec: `cypress/e2e/events-states.cy.ts`

Helper `visitInstallWithEvents(eventsHandler)`: do not call `requireSessionToken` inside this helper; tests call it first. Set viewport `1280x800`, set cookie, visit `/install`, intercept `GET /api/events` with `eventsHandler` as `events`, click visible `a[href="/events"]`. Helper `openEventDetail()` registers `GET /api/events/stinkfest-25` as `event`, `GET /api/events/stinkfest-25/movies` as `movies`, `GET /api/events/stinkfest-25/watch-list` as `watchList` before clicking `a[href="/events/stinkfest-25"]`. Archive fixture is `archiveEventsFixture`; event detail success responses are `eventDetailFixture`, `emptyMoviesFixture`, and `[]`.

20. **Archive loading keeps playlist, Add Event link, and opens independent Add Event dialog.** Use held gate replying `archiveEventsFixture`; assert `[data-cy="events-loading"]` visible, `[data-cy="events-playlist"]` exists, and floating `a[href="/events/add-event"]` visible. Release the gate with `cy.then(() => release())`; assert `[data-cy="events-list"]` exists and loading disappears. Click `a[href="/events/add-event"]`; assert pathname `/events/add-event`, `dialog` contains `h2` `Add Event` and `input[name="name"]` exists, and `[data-cy="events-loading"]` and `[data-cy="events-list"]` do not exist (archive unmounted). Fails before implementation because archive loading/list markers do not exist.
21. **Archive success shows cards, playlist, and opens Add Event dialog.** Use `{ body: archiveEventsFixture }`; assert `[data-cy="events-list"]` exists, cards `a[href="/events/stinkfest-25"]` and `a[href="/events/missing-event"]` exist, `[data-cy="events-playlist"]` exists, error/empty/loading absent, Add Event link present; click Add Event link and assert dialog markers on `/events/add-event` with `events-playlist` and cards absent. Fails before implementation because `events-list` marker does not exist.
22. **Archive empty keeps playlist and Add Event link and opens dialog.** Use `{ body: { data: [] } }`; assert `[data-cy="events-empty"]` visible with `No events yet.`, cards absent, `events-playlist` exists, Add Event link visible; click Add Event link and assert `/events/add-event` dialog markers with `events-empty` absent. Fails before implementation because empty state marker does not exist.
23. **Archive error keeps playlist and Add Event link and opens dialog.** Use `{ statusCode: 500, body: { statusCode: 500, statusMessage: "Internal Server Error" } }`; assert `[data-cy="events-error"]` visible with `Couldn't load events right now.`, retry button exists, cards absent, `events-playlist` exists, Add Event link visible; click Add Event link and assert `/events/add-event` dialog markers with `events-error` absent. Fails before implementation because error branch does not exist.
24. **Archive error retries successfully.** Use handler with `let failEvents = true` returning 500 while true and `{ body: archiveEventsFixture }` when false as `events`; assert error visible; `cy.then(() => { failEvents = false; })`; click `[data-cy="events-error-retry"]`; assert `[data-cy="events-list"]` contains `a[href="/events/stinkfest-25"]`, error gone, and `events-playlist` remains. Fails before implementation because retry branch does not exist.
25. **Event detail loading shows page spinner, section spinners, and hides controls until event loads.** Register held gates for event (`eventDetailFixture`), movies (`emptyMoviesFixture`), and watch-list (`[]`) before clicking the archive event card. Assert `[data-cy="event-loading"]` visible, floating `a[href="/events/stinkfest-25/log-movie"]` absent, and not-found/event-error/movies-error/watch-list-error absent. Release only the event gate with `cy.then(() => releaseEvent())`; assert event loading disappears, hero contains `Stinkfest 25`, and floating log link exists; assert `[data-cy="event-movies-loading"]` and `[data-cy="event-watch-list-loading"]` are visible. Release movies and watch-list gates with `cy.then(() => { releaseMovies(); releaseWatchList(); })`; assert both loading markers disappear and text `No movies watched yet` and `No movies in your watch list` render. Fails before implementation because no loading markers/control guard exist.
26. **Event detail not found from null event response.** Register archive success; before clicking `a[href="/events/missing-event"]` intercept `GET /api/events/missing-event` with `{ body: { data: null } }`, `GET /api/events/missing-event/movies` with `{ body: { data: null } }`, and `GET /api/events/missing-event/watch-list` with status 404. Assert `[data-cy="event-not-found"]` visible with `Event not found`, `[data-cy="event-not-found-back"]` href `/events`, floating `a[href="/events/missing-event/log-movie"]` absent, and event-error/movies-error/watch-list-error absent. Fails before implementation because no not-found branch exists.
27. **Event detail not found from 404 event response.** Same as test 26 but intercept `GET /api/events/missing-event` with status 404 and body `{ statusCode: 404, statusMessage: "Not Found" }`; assert the same not-found markers and absence of error/section-error markers. Fails before implementation for the same reason.
28. **Event detail event error shows alert, hides controls, and retries all reads.** Use handler `let failEvent = true` returning 500 while true and `{ body: eventDetailFixture }` when false as `event`; movies `{ body: emptyMoviesFixture }` as `movies`, watch-list `{ body: [] }` as `watchList`; click event card. Assert `[data-cy="event-error"]` visible with `Couldn't load this event.`, floating log link absent, hero absent, `event-error-retry` exists; `cy.then(() => { failEvent = false; })`; click `event-error-retry`; assert hero `Stinkfest 25`, log link exists, event error gone, and `@event.all`, `@movies.all`, and `@watchList.all` each have length 2 (retry refreshed all reads). Fails before implementation because event error/retry branch and control guard do not exist.
29. **Event detail movies section error is isolated and retryable.** Event success `{ body: eventDetailFixture }` as `event`; movies handler `let failMovies = true` returning 500 while true and `{ body: emptyMoviesFixture }` when false as `movies`; watch-list `{ body: [] }` as `watchList`; click event card. Assert `[data-cy="event-movies-error"]` visible with `Couldn't load watched movies.`, `[data-cy="event-movies-error-retry"]` exists, watch-list section text `No movies in your watch list` is rendered, hero exists, and watch-list error absent. `cy.then(() => { failMovies = false; })`; click `event-movies-error-retry`; assert movies error gone and `No movies watched yet` visible while watch-list remains. Fails before implementation because section error/retry branch does not exist.
30. **Event detail watch-list section error is isolated and retryable.** Event success `{ body: eventDetailFixture }` as `event`; movies `{ body: emptyMoviesFixture }` as `movies`; watch-list handler `let failWatchList = true` returning 500 while true and `{ body: [] }` when false as `watchList`; click event card. Assert `[data-cy="event-watch-list-error"]` visible with `Couldn't load the watch list.`, retry button exists, movies section text `No movies watched yet` rendered, hero exists, and movies error absent. `cy.then(() => { failWatchList = false; })`; click `event-watch-list-error-retry`; assert watch-list error gone and `No movies in your watch list` visible while movies section remains. Fails before implementation because section error/retry branch does not exist.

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

   Expected: the three new token-gated specs pass, including the live API `hasActiveEvent` check in What to Watch and the `missing-event` card path in Events states. Existing uncredentialed specs remain 41/41. Credentialed `home.cy.ts`, `add-movie.cy.ts`, `events.cy.ts`, and `auth.cy.ts` run when credentials exist; record them unrun otherwise. The pure spec from command 2 runs separately and does not need the token.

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
