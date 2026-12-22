---
title: Turn the home page into an active-event hub
status: active
date: 2026-12-21
Supersedes: docs/specs/2026-12-21-home-event-hub-review-2.md
---

# Turn the home page into an active-event hub

## Source

- Ticket: [Issue #302](https://github.com/dierkens-dev/basement-of-stinkology/issues/302)
- Plan: `docs/plans/2026-12-21-home-event-hub.md` (status: active, approved 2026-12-21; challenge round 3 pass, confidence 85)
- Plan challenge report records five inherited discovery missing audits (production role query, Firebase console inspection, end-to-end auth email delivery, domain/DNS mapping ownership, tracker configuration) that candidate 3 does not require because this ticket touches no auth providers, email delivery, domain mapping, or tracker setup. No missing audits apply to this spec.
- Review-fix revision: `docs/reports/review-change-302-home-event-hub-round-4.report.json` finding R4-T1 (preview metadata separator and combined line assertion).
- Glossary and ADRs: no new terms or ADRs.

## Change summary

Move the Apple Music playlist from `/` to `/events` below the event archive. Replace `/` with an active-event hub backed by an extended `/api/events/active` endpoint that returns `{ data: null }` when no active event exists and adds lock state and watched summary stats. Show editor-only Add a movie and Your watch list links to verified editors, a read-only note otherwise, and a top-3 unwatched What to Watch preview. Add idle, loading, no-results, error, and retry states to the AddMovie movie search.

## Code touchpoints

### Slice 1: playlist on the Events page

- **`src/pages/index.vue`:** remove the Apple Music `<iframe>` block currently at lines 49-54. Slice 2 replaces the rest of the page; keep the change scoped to removing the iframe in this slice.
- **`src/pages/events/index.vue`:** after the closing `v-for` event card `</div>` and before the root closing `</div>` (currently lines 24-61), add:
  ```html
  <div class="mt-4" data-cy="events-playlist">
    <h2 class="text-2xl font-bold mb-2">Playlist</h2>
    <iframe
      title="Stinkfest Playlist"
      allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
      class="w-full h-[450px] card card-bordered shadow"
      sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"
      src="https://embed.music.apple.com/us/playlist/stinkfest-25/pl.u-kv9lKEVC7e33Dr"
    ></iframe>
  </div>
  ```
  Keep the existing iframe attributes and `src` exactly.
- **`cypress/e2e/events.cy.ts` (new):** tests in Test cases 1-2.

### Slice 2: active-event home hub

- **`src/features/events/active-event-response.ts` (new):** add a pure response builder (no Prisma/Nuxt imports) so the null and runtime aggregation branches are directly testable:
  ```ts
  export type ActiveEventResponseInput = {
    event: {
      name: string;
      slug: string;
      year: number;
      isLocked: boolean;
      _count: { movieViewing: number };
      movieViewing: Array<{ movie: { runtime: unknown } }>;
    };
  };

  export type ActiveEventResponseData = {
    name: string;
    slug: string;
    year: number;
    isLocked: boolean;
    _count: { movieViewing: number };
    _sum: { runtime: number };
  };

  export function buildActiveEventResponse(
    activeEvent: ActiveEventResponseInput | null,
  ): { data: ActiveEventResponseData | null } {
    if (!activeEvent) {
      return { data: null };
    }

    const { movieViewing, ...event } = activeEvent.event;

    return {
      data: {
        ...event,
        _sum: {
          runtime: movieViewing.reduce(
            (sum, view) =>
              typeof view.movie.runtime === "number"
                ? sum + view.movie.runtime
                : sum,
            0,
          ),
        },
      },
    };
  }
  ```
- **`src/server/api/events/active.get.ts`:** replace the handler body with the same Prisma query as before and delegate the response to the builder:
  ```ts
  import { buildActiveEventResponse } from "~/features/events/active-event-response";
  import { prisma } from "~/services/prisma.server";

  export default defineEventHandler(async () => {
    const activeEvent = await prisma.activeEvent.findFirst({
      where: { id: 1 },
      include: {
        event: {
          select: {
            name: true,
            slug: true,
            year: true,
            isLocked: true,
            _count: { select: { movieViewing: true } },
            movieViewing: {
              select: { movie: { select: { runtime: true } } },
            },
          },
        },
      },
    });

    return buildActiveEventResponse(activeEvent);
  });
  ```
- **`src/features/movies/home-preview.ts` (new):** add a pure preview transform (no Prisma/Nuxt imports) so the PII-stripping and filtering rules are directly testable:
  ```ts
  export type HomePreviewItem = {
    movieId: string;
    title: string;
    poster: string | null;
    releaseDate: string | null;
    interestedCount: number;
  };

  export type HomePreviewApiItem = {
    movieId: string;
    users: Array<unknown>;
    movie: {
      id: string;
      title: string;
      poster?: string | null;
      releaseDate?: string | null;
      _count: { movieViewing: number };
    };
  };

  export type HomePreviewApiResponse = {
    results: Record<string, HomePreviewApiItem>;
  };

  export function buildHomePreview(
    response: HomePreviewApiResponse,
  ): HomePreviewItem[] {
    return Object.values(response.results)
      .filter((item) => item.movie._count.movieViewing === 0)
      .slice(0, 3)
      .map((item) => ({
        movieId: item.movieId,
        title: item.movie.title,
        poster: item.movie.poster ?? null,
        releaseDate: item.movie.releaseDate ?? null,
        interestedCount: item.users.length,
      }));
  }
  ```
- **`src/pages/index.vue`:** replace the file with the hub. Keep `useHead({ title: () => "Basement of Stinkology" })`.
  - **Script:**
    - Import `isEditor` from `~/services/prisma.client` and `buildHomePreview, type HomePreviewApiResponse, type HomePreviewItem` from `~/features/movies/home-preview`.
    - Fetch the active event with `const activeRequest = useFetch("/api/events/active", { key: "home-active-event" });` and destructure `data: activeEventResponse`, `error: activeEventError`, `pending: activeEventPending`, `refresh: refreshActiveEvent` from `activeRequest`. Do not `await` this call in setup. `useFetch` (non-lazy) starts its request synchronously during setup on client navigation, so `activeRequest` is a real in-flight promise that the preview handler can wait on, while the component still renders its `activeEventPending` state until it resolves. Nuxt awaits it during SSR through `onServerPrefetch`.
    - `const activeEvent = computed(() => activeEventResponse.value?.data ?? null);`
    - Capture `const requestFetch = useRequestFetch();` in setup, then fetch the preview and transform it to the minimal summary shape before storing it in asyncData (so full member records and non-preview movies never enter the home SSR payload):
      ```ts
      const {
        data: watchListResponse,
        error: previewError,
        pending: previewPending,
        refresh: refreshPreview,
      } = useLazyAsyncData("home-watch-list-preview", async () => {
        await activeRequest;
        if (!activeEvent.value) {
          return { preview: [] as HomePreviewItem[] };
        }
        const response =
          await requestFetch<HomePreviewApiResponse>("/api/watch-lists/movies");
        return { preview: buildHomePreview(response) };
      });
      ```
      Do not `await` this call in setup. Nuxt still awaits it during SSR through `onServerPrefetch`; on client navigation it starts lazily and exposes `previewPending`. The handler waits for the real active request completion, returns the non-null empty shape `{ preview: [] }` when active is null, and returns only the top-3 minimal summaries when active exists. No watch-list request occurs without an active event and Nuxt does not warn about a null asyncData result or rerun the handler during hydration. No `watch(activeEvent, ...)` is used, so hydration does not flip the preview state after SSR.
    - Add `async function retryActiveEvent() { await refreshActiveEvent(); if (activeEvent.value) { await refreshPreview(); } }` for the active-error retry button.
    - Add `function movieYear(releaseDate?: string | null) { if (!releaseDate) return null; const date = new Date(releaseDate); return Number.isNaN(date.getTime()) ? null : date.getUTCFullYear(); }` so date-only strings render the calendar year west of UTC.
    - Define `const previewMovies = computed<HomePreviewItem[]>(() => watchListResponse.value?.preview ?? []);` and remove any local full watch-list response cast.
    - Add `const { data: authData } = useAuth(); const user = computed(() => authData.value?.user); const canEdit = computed(() => isEditor(user.value));`
  - **Template:**
    - Loading active event: `<div v-if="activeEventPending" data-cy="home-loading" class="flex justify-center py-12"><div class="loading loading-bars loading-lg"></div></div>`.
    - Active event error: `v-else-if="activeEventError"` renders `<div data-cy="home-error" class="alert alert-error flex justify-between items-center"><span>Couldn't load the active event.</span><button type="button" class="btn btn-sm" data-cy="home-error-retry" @click="retryActiveEvent()">Try again</button></div>`.
    - No active event: `v-else-if="!activeEvent"` renders `<div data-cy="home-no-active-event" class="container mx-auto p-3"><div class="card card-bordered shadow"><div class="card-body"><h1 class="card-title">No active event yet</h1><p class="text-base-content/70">An admin can set an active event from an event page.</p><NuxtLink to="/events" class="btn btn-primary mt-2" data-cy="home-no-active-events-link">Events</NuxtLink></div></div></div>`.
    - Hub (`v-else`) renders a `container mx-auto p-3 flex flex-col gap-4` wrapping:
      1. `<div class="card card-bordered shadow" data-cy="home-hub">` with `card-body`:
         - `<h1 class="card-title text-3xl" data-cy="home-event-name"><NuxtLink :to="\`/events/${activeEvent.slug}\`" class="link link-hover">{{ activeEvent.name }}</NuxtLink><span v-if="activeEvent.year" class="text-base font-normal">{{ activeEvent.year }}</span><span v-if="activeEvent.isLocked" data-cy="home-event-locked"><v-icon name="px-lock" /></span></h1>`.
         - `<div class="stats">` with:
           ```html
           <div class="stat">
             <div class="stat-value text-primary" data-cy="home-watched-count">
               {{ activeEvent._count.movieViewing }}
             </div>
             <div class="stat-title">Movies Watched</div>
           </div>
           <div class="stat">
             <div class="stat-value text-primary" data-cy="home-hours-watched">
               {{ Math.round(activeEvent._sum.runtime / 60) }}
             </div>
             <div class="stat-title">Hours Watched</div>
           </div>
           ```
         - `<div class="card-actions flex flex-wrap gap-2">` containing:
           - `<NuxtLink to="/movies/what-to-watch" class="btn btn-primary" data-cy="home-what-to-watch">What to Watch</NuxtLink>`
           - `<NuxtLink v-if="canEdit" to="/users/me/watch-list/add-movie" class="btn" data-cy="home-add-movie">Add a movie</NuxtLink>`
           - `<NuxtLink v-if="canEdit" to="/users/me/watch-list" class="btn" data-cy="home-your-watch-list">Your watch list</NuxtLink>`
           - `<NuxtLink to="/events" class="btn btn-ghost" data-cy="home-events">Events</NuxtLink>`
           - `<NuxtLink :to="\`/events/${activeEvent.slug}\`" class="btn btn-ghost" data-cy="home-event-detail">Event details</NuxtLink>`
         - `<p v-if="!canEdit" class="text-sm text-base-content/70" data-cy="home-readonly-note">Your account can view the list but can't add or vote. Ask an admin if you need edit access.</p>`.
      2. `<section class="card card-bordered shadow" data-cy="home-preview">` with `card-body`:
         - Header row `<div class="flex items-center justify-between gap-2">` with `<h2 class="card-title">What to Watch</h2>` and `<NuxtLink to="/movies/what-to-watch" class="btn btn-sm btn-primary" data-cy="home-preview-link">Open What to Watch</NuxtLink>`.
         - Preview loading: `<div v-if="previewPending" data-cy="home-preview-loading" class="flex justify-center py-6"><div class="loading loading-bars loading-lg"></div></div>`.
         - Preview error: `<div v-else-if="previewError" data-cy="home-preview-error" class="alert alert-error flex justify-between items-center"><span>Couldn't load What to Watch right now.</span><button type="button" class="btn btn-sm" data-cy="home-preview-error-retry" @click="refreshPreview()">Try again</button></div>`.
         - Preview empty: `<div v-else-if="previewMovies.length === 0" data-cy="home-preview-empty" class="text-base-content/70">No unwatched movies on the shared list yet.</div>`.
         - Preview list: `<div v-else data-cy="home-preview-list" class="grid gap-3 sm:grid-cols-3">` with `<article v-for="item in previewMovies" :key="item.movieId" data-cy="home-preview-movie" class="card card-side bg-base-200 shadow-sm">` containing `<figure class="w-16 shrink-0"><NuxtImg v-if="item.poster" class="object-cover w-full h-full" :src="item.poster" :alt="item.title" /></figure>`, `<div class="card-body p-3"><h3 class="font-bold leading-tight">{{ item.title }}</h3><p class="text-sm text-base-content/70"><span v-if="movieYear(item.releaseDate)" data-cy="home-preview-year">{{ movieYear(item.releaseDate) }}</span>{{ movieYear(item.releaseDate) ? " " : "" }}<span data-cy="home-preview-contributors">{{ item.interestedCount }} interested</span></p></div>`. The conditional separator outside the contributor span guarantees a separator in compiled SSR output so the line reads `2020 2 interested`; when the year is absent it renders only `2 interested` with no leading space.
- **`cypress/e2e/home.cy.ts` (new):** tests in Test cases 3-15, 15b, and 4c.
- **`cypress/e2e/active-event-response.cy.ts` (new):** imports `buildActiveEventResponse` from `../../src/features/events/active-event-response` and covers Test cases 15c-15d.
- **`cypress/e2e/home-preview.cy.ts` (new):** imports `buildHomePreview` from `../../src/features/movies/home-preview` and covers Test case 4b.

### Slice 3: AddMovie search states

- **`src/components/movie/AddMovie.vue`:** replace the search fetch and result rendering:
  - Add `const trimmedSearch = computed(() => search.value.trim()); const hasQuery = computed(() => trimmedSearch.value.length > 0);`.
  - Replace the existing `const { data } = await useFetch(...)` with:
    ```ts
    const {
      data,
      error,
      pending,
      refresh,
    } = await useFetch(`/api/movies/search`, {
      query: { search: trimmedSearch },
      immediate: false,
      watch: false,
    });

    watch(trimmedSearch, (value) => {
      if (value.length > 0) {
        refresh();
      }
    });
    ```
    `watch: false` is required because Nuxt 3.19.2 otherwise auto-watches reactive `query` options and fires an empty-query request when the input clears, in addition to the manual watcher. The manual watcher is the only trigger and calls `refresh()` only for non-empty trimmed values; remember Nuxt's `useFetch` aborts a previous in-flight request when a new `refresh()` starts, so per-keystroke requests for longer queries are acceptable and clearing the input sends no request.
  - In the template, replace the results-only `<ul v-if="data?.results?.length" ...>` block with this exact state chain before the selected movie card:
    ```html
    <p
      v-if="!hasQuery"
      class="text-sm text-base-content/70 py-4"
      data-cy="add-movie-idle"
    >
      Search by title to add a movie.
    </p>

    <div
      v-else-if="pending"
      data-cy="add-movie-loading"
      class="flex justify-center py-4"
    >
      <div class="loading loading-bars loading-lg"></div>
    </div>

    <div
      v-else-if="error"
      data-cy="add-movie-error"
      class="alert alert-error flex justify-between items-center"
    >
      <span>Couldn't search movies right now.</span>
      <button
        type="button"
        class="btn btn-sm"
        data-cy="add-movie-retry"
        @click="refresh()"
      >
        Try again
      </button>
    </div>

    <p
      v-else-if="!data?.results?.length"
      class="text-sm text-base-content/70 py-4"
      data-cy="add-movie-no-results"
    >
      No movies found for that title. Try another title.
    </p>

    <ul
      v-else
      data-cy="add-movie-results"
      class="menu px-1 bg-base-200 max-h-52 rounded-box overflow-y-auto flex-nowrap gap-1"
    >
      <!-- keep the existing v-for movie result button markup unchanged -->
    </ul>
    ```
    Keep the existing result list classes, `v-for`, button click handler, selected movie card, modal action, submit button, close backdrop, and post-add navigation unchanged.
- **`cypress/e2e/add-movie.cy.ts` (new):** tests in Test cases 16-22 plus 16b and 20b.

## Data and interface shapes

- `GET /api/events/active` response is `{ data: null }` when no active event row exists, otherwise `{ data: { name: string; slug: string; year: number; isLocked: boolean; _count: { movieViewing: number }; _sum: { runtime: number } } }`. Existing callers only read `data.name`, `data.slug`, and `data.year`; all are preserved.
- `GET /api/watch-lists/movies` is unchanged: `{ results: Record<string, { movieId: string; users: Array<{ id: string; nickname?: string | null; name?: string | null; email: string; avatar?: string | null }>; movie: { id: string; title: string; poster?: string | null; releaseDate?: string | null; _count: { movieViewing: number } } & Record<string, unknown> }> }`. Home transforms that response inside the preview asyncData handler and stores `{ preview: HomePreviewItem[] }`, where `HomePreviewItem = { movieId: string; title: string; poster: string | null; releaseDate: string | null; interestedCount: number }`; no full member rows or non-preview movies enter the home SSR payload. Home's preview asyncData resolves to `{ preview: [] }` without calling `/api/watch-lists/movies` when no active event exists. `ActiveEventResponseInput`, `ActiveEventResponseData`, and `buildActiveEventResponse()` are exported from `src/features/events/active-event-response.ts` with the shape in Code touchpoints.
- `HomePreviewItem`, `HomePreviewApiItem`, `HomePreviewApiResponse`, and `buildHomePreview()` are exported from `src/features/movies/home-preview.ts`; `previewMovies` is `watchListResponse.value?.preview ?? []`. `buildHomePreview` filters `Object.values(response.results)` in API order to `movie._count.movieViewing === 0`, limits to 3, and maps only `{ movieId, title, poster, releaseDate, interestedCount }` before the handler stores `{ preview }`.
- `GET /api/movies/search?search=<trimmed>` is unchanged. Non-empty trimmed queries only are sent by AddMovie; empty and whitespace-only input sends no request. Response shape is the existing TMDB search response `{ results?: Array<{ id?: number; title?: string; poster_path?: string; overview?: string; release_date?: string }> }`.
- `AddMovie` still posts `{ moviedbId }` to `/api/users/me/watch-list` and navigates to `parentPath#movie.result.movie.id` exactly as before.
- No Prisma schema, database migration, environment variable, or public API beyond `/api/events/active` changes.

## Test cases

All Cypress specs run against `http://localhost:3000` with the app built or in dev and the local `.env` loaded. Each authenticated test starts with this exact guard inside a `function ()` test body:
```ts
if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) {
  this.skip();
}
cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
```
Use `cy.viewport(1280, 800)` for desktop nav tests. Each test asserts the behavior it covers and must fail before implementation.

Shared setup for both new specs (define these helpers at the top of the spec file; do not use `cy.visit("/")` for stub-driven home tests because SSR would run home's fetches on the server and bypass browser intercepts):
```ts
function signInAndOpenEvents() {
  cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
  cy.viewport(1280, 800);
  cy.visit("/events");
}

function navigateHomeFromEvents(activeRoute: unknown, previewRoute: unknown) {
  cy.intercept("GET", "/api/events/active*", activeRoute as any).as("activeEvent");
  cy.intercept("GET", "/api/watch-lists/movies*", previewRoute as any).as("preview");
  cy.get('a[href="/"]:visible').first().click();
}
```
For events tests use `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/profile")`, register `cy.intercept("GET", "/api/events", fixture).as("events")`, then click `cy.get('a[href="/events"]:visible').first().click()` for client navigation. For AddMovie tests use `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")` after the guard in every test body.

### Events playlist (Slice 1)

1. **Playlist renders on `/events` below event cards:** run the guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/profile")`, register `cy.intercept("GET", "/api/events", { data: [{ id: "e1", name: "Stinkfest 25", slug: "stinkfest-25", year: 2025, isLocked: false, _count: { movieViewing: 2 }, _sum: { runtime: 240 } }] }).as("events")`, then click `cy.get('a[href="/events"]:visible').first().click()`. Assert the event card title `Stinkfest 25` appears before `[data-cy="events-playlist"]`. Assert `[data-cy="events-playlist"]` exists and contains the heading `Playlist` and `iframe[title="Stinkfest Playlist"]`; assert the iframe has `src` equal to `https://embed.music.apple.com/us/playlist/stinkfest-25/pl.u-kv9lKEVC7e33Dr` and `class` containing `h-[450px]`.
2. **Playlist order and no-event resilience:** run the guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/profile")`, register `cy.intercept("GET", "/api/events", { data: [] }).as("events")`, then click `cy.get('a[href="/events"]:visible').first().click()`. Assert the `Playlist` heading and iframe still render. Assert no uncaught exception occurs.

### Home hub (Slice 2)

Fixture helpers for this spec:
- `activeEventFixture` = `{ data: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 3 }, _sum: { runtime: 330 } } }`.
- `previewFixture` = `{ results: { m1: { movieId: "m1", users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }, { id: "u2", email: "hidden2@example.com", role: "EDITOR" }], movie: { id: "m1", title: "Movie One", poster: "/m1.jpg", releaseDate: "2020-01-01", _count: { movieViewing: 0 } } }, m2: { movieId: "m2", users: [{ id: "u3", email: "hidden3@example.com", role: "VIEWER" }], movie: { id: "m2", title: "Movie Two", poster: "/m2.jpg", releaseDate: "2021-01-01", _count: { movieViewing: 0 } } }, m3: { movieId: "m3", users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }], movie: { id: "m3", title: "Movie Three", poster: "/m3.jpg", releaseDate: "2022-01-01", _count: { movieViewing: 0 } } }, m4: { movieId: "m4", users: [{ id: "u4", email: "hidden4@example.com", role: "VIEWER" }], movie: { id: "m4", title: "Movie Four", poster: "/m4.jpg", releaseDate: "2023-01-01", _count: { movieViewing: 0 } } }, watched: { movieId: "watched", users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }], movie: { id: "watched", title: "Watched Movie", poster: "/w.jpg", releaseDate: "2019-01-01", _count: { movieViewing: 2 } } } } }`.
- For client-side home navigation: after login and `cy.visit("/events")`, register `cy.intercept("GET", "/api/events/active*", activeEventFixture).as("activeEvent")` and `cy.intercept("GET", "/api/watch-lists/movies*", previewFixture).as("preview")`, then click the brand `NuxtLink` to `/` with a 1280px desktop viewport. Home's explicit `home-active-event` and `home-watch-list-preview` keys make these browser requests interceptable instead of SSR-cached.

3. **Editor hub with preview and links:** run guard, `signInAndOpenEvents()`, register `cy.intercept("GET", "/api/events").as("archive")`, then `navigateHomeFromEvents(activeEventFixture, previewFixture)`. Assert `[data-cy="home-event-name"]` contains `Stinkfest 26` and `2026`; `[data-cy="home-watched-count"]` text equals `3`; `[data-cy="home-hours-watched"]` text equals `6`; `[data-cy="home-event-locked"]` does not exist; links `home-what-to-watch`, `home-add-movie`, `home-your-watch-list`, `home-events`, and `home-event-detail` exist with `href` values `/movies/what-to-watch`, `/users/me/watch-list/add-movie`, `/users/me/watch-list`, `/events`, and `/events/stinkfest-26`; `home-readonly-note` does not exist. Assert the old archive request was not made with `cy.get("@archive.all").should("have.length", 0)`, `iframe[title="Stinkfest Playlist"]` does not exist, and no event archive card for another event is rendered.
4. **Preview contents and limit:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents(activeEventFixture, previewFixture)`. Assert `cy.get("@preview.all").its("length").should("be.gte", 1)` to prove the client-navigation preview request fired, then assert exactly 3 `[data-cy="home-preview-movie"]` elements exist in order `Movie One`, `Movie Two`, `Movie Three`; `Movie Four` and `Watched Movie` are absent; contributor text is `2 interested`, `1 interested`, `1 interested`; each preview movie contains an `img` with `alt` equal to its title and `src` containing `/m1.jpg`, `/m2.jpg`, `/m3.jpg` respectively; the preview movies contain UTC date-only years `2020`, `2021`, `2022` from January 1 fixtures and must not show the prior local-time year; `[data-cy="home-preview-list"]` exists and `[data-cy="home-preview-empty"]` does not; the first preview movie metadata paragraph `cy.get('[data-cy="home-preview-movie"]').eq(0).find("p")` has exact text `2020 2 interested`, second `.eq(1)` is `2021 1 interested`, third `.eq(2)` is `2022 1 interested`; `[data-cy="home-preview-link"]` exists with `href="/movies/what-to-watch"` and text `Open What to Watch`; keep existing `2 interested` contributor span assertion.
4c. **Preview metadata without a release year renders no leading space:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents(activeEventFixture, { results: { bare: { movieId: "bare", users: [{ id: "u1" }], movie: { id: "bare", title: "Bare Movie", poster: null, releaseDate: null, _count: { movieViewing: 0 } } } } })`; assert `cy.get('[data-cy="home-preview-movie"] p').should("have.text", "1 interested")`, `[data-cy="home-preview-year"]` does not exist, and `[data-cy="home-preview-contributors"]` has exact text `1 interested`.
4b. **Home preview transform strips full member records and limits to 3 unwatched:** in `cypress/e2e/home-preview.cy.ts`, import `buildHomePreview` from `../../src/features/movies/home-preview`, call it with `previewFixture`, and assert it deep-equals `[{ movieId: "m1", title: "Movie One", poster: "/m1.jpg", releaseDate: "2020-01-01", interestedCount: 2 }, { movieId: "m2", title: "Movie Two", poster: "/m2.jpg", releaseDate: "2021-01-01", interestedCount: 1 }, { movieId: "m3", title: "Movie Three", poster: "/m3.jpg", releaseDate: "2022-01-01", interestedCount: 1 }]`; assert `JSON.stringify(result)` does not contain `hidden`, `email`, `role`, or `users`; assert `Movie Four` and `Watched Movie` are absent. Also assert `buildHomePreview({ results: {} })` deep-equals `[]`, an item with missing poster/releaseDate yields `poster: null` and `releaseDate: null`, and a fixture with `watched` ordered first followed by `m1`, `m2`, `m3`, `m4` returns `m1`, `m2`, `m3` (filter-before-slice ordering).
5. **Locked event indicator:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents({ ...activeEventFixture, data: { ...activeEventFixture.data, isLocked: true } }, previewFixture)`; assert `[data-cy="home-event-locked"]` exists and the `px-lock` icon renders.
6. **Active-event loading state:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents({ body: activeEventFixture, delay: 500 }, previewFixture)`; assert `[data-cy="home-loading"]` is visible before the response and becomes absent after `Stinkfest 26` appears. Assert `[data-cy="home-hub"]` then exists.
7. **Preview loading state:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents(activeEventFixture, { body: previewFixture, delay: 500 })`; assert `[data-cy="home-hub"]` and `[data-cy="home-preview-loading"]` are visible before preview resolves, then `[data-cy="home-preview-list"]` exists and loading is absent.
8. **Viewer read-only (session override path):** run guard, `signInAndOpenEvents()`. Intercept `GET **/api/auth/session*` with `{ user: { id: "viewer-1", email: "viewer@example.com", emailVerified: true, role: "VIEWER", name: "Viewer" }, expires: "2099-01-01T00:00:00.000Z" }`; trigger a visible `visibilitychange`:
   ```ts
   cy.window().then((win) => {
     Object.defineProperty(win.document, "visibilityState", {
       value: "visible",
       configurable: true,
     });
     win.document.dispatchEvent(new Event("visibilitychange"));
   });
   ```
   Wait for the session intercept, then `navigateHomeFromEvents(activeEventFixture, previewFixture)`. Assert `[data-cy="home-hub"]`, `home-what-to-watch`, `home-events`, and `home-readonly-note` exist; `home-add-movie` and `home-your-watch-list` do not exist. Assert the read-only note contains `can't add or vote`.
9. **Unverified editor read-only (session override path):** run guard, `signInAndOpenEvents()`, repeat test 8 with session `role: "EDITOR"` and `emailVerified: false`, then `navigateHomeFromEvents`. Assert the same absence of `home-add-movie` and `home-your-watch-list` and presence of `home-readonly-note`.
10. **No active event:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents({ data: null }, previewFixture)`; assert `[data-cy="home-no-active-event"]` exists with text `No active event yet`, the Events link has `href="/events"`, `[data-cy="home-hub"]` does not exist, and `cy.get("@preview.all").should("have.length", 0)`.
11. **Active-event error and retry:** run guard, `signInAndOpenEvents()`; install `navigateHomeFromEvents(activeHandler, previewFixture)` where `activeHandler` uses `let failActiveEvent = true` and replies status 500 `{ statusCode: 500, statusMessage: "Internal Server Error" }` while the flag is true, and `{ body: activeEventFixture }` after it is false. Because ofetch retries GET 500 once by default, keep the flag true through the error assertion so both the original request and retry fail. Assert `[data-cy="home-error"]` exists with text `Couldn't load the active event.` using `cy.get('[data-cy="home-error"]').should("contain", "Couldn't load the active event.").then(() => { failActiveEvent = false; });`, then click `[data-cy="home-error-retry"]` and assert `Stinkfest 26` and `[data-cy="home-hub"]` appear and preview loads.
12. **Preview error and retry:** run guard, `signInAndOpenEvents()`; active event succeeds; pass a preview request callback to `navigateHomeFromEvents(activeEventFixture, previewHandler)` that uses `let failPreview = true` and replies status 500 while true and `{ body: previewFixture }` after false, keeping the flag true through the error assertion for the same ofetch retry reason. Assert hub is rendered and `[data-cy="home-preview-error"]` exists with text `Couldn't load What to Watch right now.` using `.then(() => { failPreview = false; });`, then click `[data-cy="home-preview-error-retry"]` and assert `[data-cy="home-preview-list"]` appears with 3 movies.
13. **Preview empty list:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents(activeEventFixture, { results: {} })`; assert `[data-cy="home-preview-empty"]` exists and no `[data-cy="home-preview-movie"]` exists.
14. **Preview all watched:** run guard, `signInAndOpenEvents()`, `navigateHomeFromEvents(activeEventFixture, { results: { watched: previewFixture.results.watched } })`; assert `[data-cy="home-preview-empty"]` exists, `[data-cy="home-preview-list"]` does not exist, and `[data-cy="home-preview"]` does not contain `Watched Movie`. Do not assert `not.contain` on `home-preview-list` when it is absent.
15. **No hydration warnings or uncaught errors:** in test 3's editor flow, install spies on `console.warn` and `console.error` after `/events` loads and before clicking the brand link; assert no spy call argument matches `/hydration/i` after home settles. Register `cy.on("uncaught:exception", (err) => { throw err; })` and assert no uncaught exception occurs during the client navigation and interactions.
15b. **Direct `/` load with required active event hydrates without mismatch:** requires the test database to have an active event. Run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, then precheck with `cy.request("/api/events/active").its("body.data").should("not.be.null")` so the test fails loudly rather than silently passing when no active event exists. Register `cy.on("uncaught:exception", (err) => { throw err; })`, then `cy.visit("/", { onBeforeLoad(win) { cy.spy(win.console, "warn").as("consoleWarn"); cy.spy(win.console, "error").as("consoleError"); } })`. Wait for `[data-cy="home-hub"]`; assert `[data-cy="home-preview-loading"]` does not exist after settle, `[data-cy="home-preview-list"], [data-cy="home-preview-empty"]` exists, no spy call argument matches `/hydration/i`, and no uncaught exception occurred. This exercises real active-event SSR hydration on `/` so the SSR preview state and hydrated state match with no empty-to-loading flip.
15c. **Active event response builder returns null for missing row:** in `cypress/e2e/active-event-response.cy.ts`, import `buildActiveEventResponse` from `../../src/features/events/active-event-response` and assert `buildActiveEventResponse(null)` deep-equals `{ data: null }`.
15d. **Active event response builder aggregates runtime safely:** call `buildActiveEventResponse({ event: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: true, _count: { movieViewing: 3 }, movieViewing: [{ movie: { runtime: 120 } }, { movie: { runtime: null } }, { movie: { runtime: 90 } }, { movie: { runtime: "bad" } }] } })` and assert `data.name === "Stinkfest 26"`, `slug === "stinkfest-26"`, `year === 2026`, `isLocked === true`, `_count.movieViewing === 3`, and `_sum.runtime === 210`.

**Viewer/unverified fallback precedence if the session-override prototype fails:** before implementing tests 8-9, run the prototype manually on `/events`: log in as admin, intercept `GET **/api/auth/session*` with the viewer session JSON, trigger the visibilitychange snippet, and assert the intercept fires and a client-side home navigation shows the viewer read-only UI. If the override does not switch auth state, replace tests 8-9 with env-account tests 8b/9b when the env accounts are configured; whether or not env accounts exist, run the named manual QA checks below before marking ticket #302 done. Stop and return to planning only when all of these are true: the session override fails, env accounts are absent, and no real viewer/unverified accounts exist for manual QA.
- **8b/9b env-account viewer and unverified checks:** guard with `if (!Cypress.env("viewer_user") || !Cypress.env("viewer_password")) this.skip();` for a viewer test and `if (!Cypress.env("unverified_user") || !Cypress.env("unverified_password")) this.skip();` for an unverified test; sign in with `cy.login(Cypress.env("viewer_user"), Cypress.env("viewer_password"))` or the unverified pair, `cy.viewport(1280, 800)`, `cy.visit("/events")`, then `navigateHomeFromEvents(activeEventFixture, previewFixture)` and run the same assertions as tests 8 and 9.
- **Named manual QA fallback when automated env tests are unavailable:** run `MANUAL-QA-ROLE-VIEWER` (sign in with a real verified VIEWER account, visit `/`, assert `home-what-to-watch`, `home-events`, `home-readonly-note` visible and `home-add-movie`/`home-your-watch-list` absent) and `MANUAL-QA-ROLE-UNVERIFIED` (sign in with a real unverified account, visit `/`, assert the same). Record both results on ticket #302; do not mark the ticket done until either tests 8-9/8b-9b pass or the env/manual path is recorded.

### AddMovie search states (Slice 3)

16. **Idle and whitespace input send no request:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept `GET /api/movies/search*` as `searchRequest`. Assert `[data-cy="add-movie-idle"]` contains `Search by title to add a movie.`; type `"   "` into `input[name=search]`; assert idle remains visible and `cy.get("@searchRequest.all").should("have.length", 0)`; assert results, loading, error, and no-results markers do not exist.
16b. **Client navigation to add-movie sends no request on open:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list")`, intercept `GET /api/movies/search*` as `searchRequest`, then click `cy.get('a[href="/users/me/watch-list/add-movie"]:visible').first().click()` for client navigation. Assert `[data-cy="add-movie-idle"]` is visible and `cy.get("@searchRequest.all").should("have.length", 0)`; type `"   "` and assert the request count stays zero. This observes browser requests made during modal setup.
17. **Typing shows loading then results:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept `GET /api/movies/search*` with `{ delay: 400, body: { results: [{ id: 1, title: "The Matrix", poster_path: "/m.jpg", overview: "Neo", release_date: "1999-03-31" }, { id: 2, title: "The Matrix Reloaded", poster_path: "/m2.jpg", overview: "More", release_date: "2003-05-15" }] } }`; type `"matrix"`; assert `[data-cy="add-movie-loading"]` is visible while pending, then `[data-cy="add-movie-results"]` exists with both titles; assert idle, error, and no-results do not exist.
18. **No results message:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept search with `{ results: [] }`; type `"zzzzzz"`; assert `[data-cy="add-movie-no-results"]` contains `No movies found for that title.` and `[data-cy="add-movie-results"]` does not exist.
19. **Error and retry:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; install an intercept handler that replies `{ results: [] }` for any query whose `search` is not exactly `"matrix"`, replies status 500 `{ statusCode: 500, statusMessage: "Internal Server Error" }` for query `"matrix"` while `let failFinalSearch = true`, and replies `{ results: [{ id: 1, title: "The Matrix", poster_path: "/m.jpg", overview: "Neo", release_date: "1999-03-31" }] }` for `"matrix"` after the flag is false. Type `"matrix"`; assert `[data-cy="add-movie-error"]` contains `Couldn't search movies right now.` using `cy.get('[data-cy="add-movie-error"]').should("contain", "Couldn't search movies right now.").then(() => { failFinalSearch = false; });` so the flag flips only after the error assertion runs. Then `cy.get('[data-cy="add-movie-retry"]').click();` and assert `[data-cy="add-movie-results"]` appears with `The Matrix`.
20. **Clearing search returns to idle:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept search with a one-result response and alias `searchRequest`; type `"matrix"` and wait for `[data-cy="add-movie-results"]`; capture `cy.get("@searchRequest.all").its("length").then((requestCountBeforeClear) => { cy.get("input[name=search]").clear(); cy.get('[data-cy="add-movie-idle"]').should("be.visible"); cy.get('[data-cy="add-movie-results"]').should("not.exist"); cy.get('[data-cy="add-movie-loading"]').should("not.exist"); cy.get('[data-cy="add-movie-error"]').should("not.exist"); cy.get('[data-cy="add-movie-no-results"]').should("not.exist"); cy.get("@searchRequest.all").its("length").should("eq", requestCountBeforeClear); });`. Assert that request count is unchanged after clearing, so no empty-query request is sent.
20b. **Clearing a failed search returns to idle:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept search with a handler that replies status 500 `{ statusCode: 500, statusMessage: "Internal Server Error" }` for the current query; type `"matrix"` and wait for `[data-cy="add-movie-error"]`; capture `cy.get("@searchRequest.all").its("length").then((requestCountBeforeClear) => { cy.get("input[name=search]").clear(); cy.get('[data-cy="add-movie-idle"]').should("be.visible"); cy.get('[data-cy="add-movie-error"]').should("not.exist"); cy.get('[data-cy="add-movie-results"]').should("not.exist"); cy.get('[data-cy="add-movie-loading"]').should("not.exist"); cy.get('[data-cy="add-movie-no-results"]').should("not.exist"); cy.get("@searchRequest.all").its("length").should("eq", requestCountBeforeClear); });`.
21. **Existing add flow still works:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie")`; intercept search with a one-result response, type `"matrix"`, click the result button for `The Matrix`, intercept `POST /api/users/me/watch-list` and assert the request body is `{ moviedbId: 1 }`, reply `{ result: { movie: { id: "movie-uuid-1" } } }`, click the `Add Movie` submit button, and assert the URL becomes `/users/me/watch-list#movie-uuid-1`. Assert no error marker from the search states is visible.
22. **No hydration warnings or uncaught errors on modal load and state changes:** run guard, `cy.login(...)`, `cy.viewport(1280, 800)`, `cy.visit("/users/me/watch-list/add-movie", { onBeforeLoad(win) { cy.spy(win.console, "warn").as("consoleWarn"); cy.spy(win.console, "error").as("consoleError"); } })`; wait for `[data-cy="add-movie-idle"]`, type `"matrix"` with a search intercept returning results, and assert no spy call argument matches `/hydration/i`. Register `cy.on("uncaught:exception", (err) => { throw err; })` and assert no uncaught exception occurs during the visit, typing, and results render.

## Verification commands

Run from the repo root on Node 22 / pnpm 10.

1. Build and typecheck baseline:
   ```bash
   pnpm build
   pnpm typecheck
   ```
   Expected: `pnpm build` passes. `pnpm typecheck` is compared line-by-line against the baseline captured before implementation; the baseline records 110 pre-existing errors, so no new errors may appear in the files touched by this spec (`src/pages/index.vue`, `src/pages/events/index.vue`, `src/server/api/events/active.get.ts`, `src/features/events/active-event-response.ts`, `src/features/movies/home-preview.ts`, `src/components/movie/AddMovie.vue`, and the Cypress specs `events.cy.ts`, `home.cy.ts`, `active-event-response.cy.ts`, `home-preview.cy.ts`, `add-movie.cy.ts`).

2. Start the app for Cypress with local environment loaded:
   ```bash
   set -a
   . ./.env
   set +a
   PORT=3000 HOST=127.0.0.1 node .output/server/index.mjs
   ```
   If using dev instead, run `pnpm dev` on port 3000 and load `.env` first. Stop the server after tests.

3. Run the new specs with `CYPRESS_admin_user` and `CYPRESS_admin_password` set when available. Ensure the test database has an active event before running the home spec because test 15b requires one:
   ```bash
   pnpm exec cypress run --spec cypress/e2e/events.cy.ts
   pnpm exec cypress run --spec cypress/e2e/home.cy.ts
   pnpm exec cypress run --spec cypress/e2e/active-event-response.cy.ts
   pnpm exec cypress run --spec cypress/e2e/home-preview.cy.ts
   pnpm exec cypress run --spec cypress/e2e/add-movie.cy.ts
   ```
   Expected: all tests pass when credentials and an active event are supplied; every authenticated test reports skipped when credentials are absent; the pure active-event-response and home-preview specs run without credentials. The home spec must report the prototype/fallback outcome for the viewer and unverified tests described in the plan.

4. Optional existing auth regression when credentials are available:
   ```bash
   pnpm exec cypress run --spec cypress/e2e/auth.cy.ts
   ```
   Expected: passes unchanged.

5. Manual QA per ticket #302 checklist: editor home on mobile and desktop, viewer and unverified read-only states (`MANUAL-QA-ROLE-VIEWER` and `MANUAL-QA-ROLE-UNVERIFIED` when env accounts are absent), no active event home empty state and layout rendering without an error (the watch-list page still calls `/api/users/me/watch-list`, which returns 500 without an active event; do not treat its missing empty state as a failure for this ticket because it is the recorded follow-up), live TMDB search typing/no-results/error/retry, playlist on `/events`, and existing `/events` archive.

## Docs and generated updates

None. No glossary terms, ADRs, migrations, generated files, or release notes change. The plan and existing docs stay as written.

## Rollback and stop points

- **Slice 1 rollback:** restore the iframe block to `src/pages/index.vue` and remove the playlist block from `src/pages/events/index.vue`; no data change.
- **Slice 2 rollback:** restore `src/server/api/events/active.get.ts` and `src/pages/index.vue` to their pre-change versions and delete `src/features/events/active-event-response.ts`, `src/features/movies/home-preview.ts`, and their Cypress specs. Existing callers tolerate the old response shape; no database migration.
- **Slice 3 rollback:** restore `src/components/movie/AddMovie.vue` to the results-only rendering; `/api/movies/search` is unchanged.
- **Stop and return to planning if:** the Cypress role/session override prototype does not switch local auth state, no optional viewer/unverified env accounts are configured (`CYPRESS_viewer_user`/`CYPRESS_viewer_password`, `CYPRESS_unverified_user`/`CYPRESS_unverified_password`), and no real viewer/unverified accounts exist for `MANUAL-QA-ROLE-VIEWER`/`MANUAL-QA-ROLE-UNVERIFIED`; `main` has conflicting home/events changes that change the approved behavior; or `/api/events/active` caller behavior diverges from the plan.

## Open gaps

None. The watch-list and What to Watch 500 responses without an active event remain the recorded follow-up from the plan and are outside this spec; manual QA checks only that home and the layout render without error in that state.
