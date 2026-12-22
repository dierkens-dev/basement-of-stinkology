---
title: Turn the home page into an active-event hub
status: active
date: 2026-12-21
---

# Turn the home page into an active-event hub

## Ticket

[Issue #302](https://github.com/dierkens-dev/basement-of-stinkology/issues/302): Turn the home page into an active-event hub.

- **Problem:** The signed-in home page duplicates the event archive, has no primary action, and buries the bottom of the page under a 450px Apple Music iframe. It has no links to What to Watch, adding a movie, the member's own watch list, or event history. Movie search in the add modal has no visible idle, loading, empty, or error state.
- **Intended outcome:** A signed-in member lands on the active event and sees what to do next: open What to Watch, add a movie, see their own watch list, and get to the event archive. Home no longer duplicates the events list. The Events page keeps the event archive and the playlist.
- **Done criteria:** Home shows the active event with primary actions, stats, and a compact What to Watch preview; home no longer lists the full event archive; the Apple Music playlist has a decided home on the Events page; add-movie search shows useful idle, loading, empty, and error copy; no-active-event has a defined empty state; mobile and desktop layouts stay usable; existing tests pass.
- **Discovery:** `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 3. Latest challenge round is `pass` with recommendation `proceed` and confidence 88 (`docs/reports/challenge-artifact-discovery-2026-12-21-member-access-home-and-discovery-round-3.report.json`). The discovery report records five inherited missing audits (production role query, Firebase console inspection, end-to-end auth email delivery, domain/DNS mapping ownership, tracker configuration) and requires human review for selection and open discovery questions. Candidate 3 does not depend on those audits because it does not touch auth, email, domain mapping, or tracker setup; the home change only follows the current editor policy and returns a null active event.

## Scope and non-goals

In scope:

- Replace `/` with an active-event hub: active event name, year, lock state, watched count, hours watched, primary action links, role-appropriate actions, and a compact preview of the top 3 unwatched movies from What to Watch.
- Make no active event a normal state: `/api/events/active` returns `200` with `{ data: null }`, and home shows a friendly empty state with a link to Events.
- Extend `/api/events/active` additively with `isLocked`, `_count.movieViewing`, and `_sum.runtime` for the home summary. Existing callers keep working.
- Show Add a movie and Your watch list actions only to verified editors (`isEditor`). Verified viewers and unverified accounts see a short read-only note.
- Move the Apple Music iframe from home to `/events`, below the event archive.
- Add idle, loading, no-results, and error states plus a retry action to `src/components/movie/AddMovie.vue`.

Non-goals:

- No Help/FAQ page (candidate 5) and no homepage FAQ copy.
- No change to the VIEWER role policy, nav visibility, What to Watch add/vote controls, or PATCH/DELETE authorization (candidate 4). Home follows the current #197 read-only viewer policy rather than changing it.
- No change to sign-in, Google OAuth, invite routing, manifest, install page, or nav links owned by #300 and #301.
- No movie browse, suggestions, or discovery beyond the existing title search.
- No new public API beyond the additive `/api/events/active` response. No change to `/api/watch-lists/movies` or `/api/users/me/watch-list`.
- No redesign of the Events page beyond adding the playlist.
- No native app or share/QR feature.

## Behavior and systems model

**Actors:** verified editors (including admins), verified viewers, and unverified signed-in accounts. Signed-out page visits are redirected to sign-in by the `@sidebase/nuxt-auth` global route middleware enabled in `nuxt.config.ts:25-28`; the server API middleware returns 403 for unauthenticated API requests (`src/server/middleware/auth.ts:4-19`).

**Home data flow:** home loads `/api/events/active`. If it returns an event, home also loads `/api/watch-lists/movies` and derives a preview. If `/api/events/active` returns `{ data: null }`, home skips the watch-list request and renders the no-active-event state. If either request fails, the hub remains usable or shows a small retry state instead of a blank page.

**Active event response:** `/api/events/active` returns `{ data: null }` when the singleton `ActiveEvent` row (`prisma/schema.prisma`) is missing. When present, it returns the existing `name`, `slug`, and `year` plus `isLocked`, `_count.movieViewing`, and `_sum.runtime`. The runtime sum follows the Events list calculation: sum `movie.runtime` for viewings on the event, treating non-number runtimes as zero (`src/server/api/events/index.get.ts:29-44`). Only the layout and watch-list page call this endpoint today, and both use optional chaining (`src/layouts/default.vue:8,62`, `src/pages/users/me/watch-list.vue:14,35-39`).

**Home hub content:**

1. Active event header: event name, year, lock indicator when locked, and a link to `/events/${slug}`.
2. Summary stats: movies watched and hours watched, using the same `Math.round(runtime / 60)` display as the events list.
3. Primary actions:
   - What to Watch link to `/movies/what-to-watch` for every signed-in member.
   - Add a movie link to `/users/me/watch-list/add-movie` for verified editors. This reuses the existing AddMovie modal and returns to the member's watch list after adding.
   - Your watch list link to `/users/me/watch-list` for verified editors.
   - Events link to `/events` for every signed-in member.
4. Read-only note for non-editors and unverified accounts explaining that their account can view but not add or vote, pointing only to the actions they can use.
5. What to Watch preview: first 3 movies from `/api/watch-lists/movies` with `movie._count.movieViewing === 0`, in the API's order (most contributors first, then vote average). The preview shows poster, title, year when known, and contributor count, with a link to the full What to Watch page. If every movie is watched or the shared list is empty, the preview shows a short empty message and a What to Watch link.

**Preview consistency:** What to Watch treats `movie._count.movieViewing > 0` as watched and hides those cards unless `showWatched=true` (`src/pages/movies/what-to-watch.vue:72-86`). That count is across all viewings on the Movie row, not per event. Home uses the same flag so the preview matches the default What to Watch view.

**Failure and recovery paths:**

- Active event request pending: home shows a centered loading state (`data-cy="home-loading"`, DaisyUI loading bars) while `/api/events/active` is in flight. Preview pending: the active-event header and actions stay visible and the preview area shows a small loading state (`data-cy="home-preview-loading"`).
- Active event missing: home shows "No active event yet" with an Events link and does not request `/api/watch-lists/movies`. Admin users still reach the existing Set Event Active control from an event page.
- Active event request fails for another reason: home shows an error message with a retry button that refreshes `/api/events/active`.
- Watch-list preview request fails: the active-event hub and primary actions still render; the preview area shows a short error with a retry button.
- Preview empty: shared list has no movies, or every movie is already watched. Home shows a short empty message and a What to Watch link.
- No editor role or unverified email: Add a movie and Your watch list are not rendered, and the read-only note explains why. This avoids offering actions that fail with a 400 (`src/server/middleware/auth.ts:30-36`).
- AddMovie search empty or whitespace: no API request. Show "Search by title to add a movie." instead.
- AddMovie search pending: show a loading indicator while a non-empty search is in flight.
- AddMovie search returns no results: show "No movies found for that title." with a prompt to try another title.
- AddMovie search errors: show "Couldn't search movies right now." with a Try again action that retries the same query.
- AddMovie results: render the existing result list and selection flow unchanged. Adding still posts to `/api/users/me/watch-list` and navigates back with the new movie hash.
- Clearing the search after results or an error returns to the idle prompt and clears the stale result/error view.

**Playlist path:** the iframe moves from `src/pages/index.vue:49-54` to `src/pages/events/index.vue`, below the event cards, with a short heading. The Events page already loads the event archive (`src/pages/events/index.vue:8,24-61`).

**System boundary:** Nuxt pages and components plus the `/api/events/active` handler. No Prisma schema migration, no auth change, and no infrastructure change.

## Approach and tradeoffs

Build the hub in `src/pages/index.vue` using the existing active-event and watch-list APIs, with a small additive change to `/api/events/active` for stats and the null state. The repo already has the active-event concept, the watch-list grouping and sorting in `/api/watch-lists/movies`, DaisyUI cards/buttons, and `isEditor`. Reusing those keeps the change presentational and avoids a new dashboard API.

Tradeoff: extending `/api/events/active` couples the active event response to summary stats, but it avoids home fetching the full event archive or duplicating server-side runtime aggregation. The added fields are additive and existing callers only read `name`, `slug`, and `year`.

Tradeoff: home previews only 3 unwatched titles rather than rendering the full shared list. It answers "what is the group considering" without duplicating the What to Watch card layout or making home long.

Tradeoff: Add a movie links to the existing page-owned modal instead of opening the modal on home. That keeps `AddMovie`'s parent-path close and post-add navigation intact and avoids a root-route modal refactor. The member lands on their watch list with the added movie highlighted.

Tradeoff: moving the playlist to Events keeps the hardcoded playlist available without leaving a 450px embed between home actions. The playlist stays a single hardcoded embed because per-event playlist configuration is out of scope.

## Decisions

Human-confirmed in round 1 (2026-12-21):

1. **Playlist placement:** move the Apple Music playlist to the Events page, below the event archive. Reason: home stays focused on the active event and actions; the playlist remains reachable. Human decision.
2. **Home content:** active event header with name, year, lock state, watched count and hours, action links, plus a compact preview of the top 3 unwatched What to Watch movies. Reason: gives home a reason to exist beyond links while reusing the existing shared-list API. Human decision.
3. **No active event:** `/api/events/active` returns 200 with `{ data: null }`, and home shows a friendly empty state with a link to Events. Reason: absence is a normal state and existing callers already tolerate it. Human decision.
4. **Role gating:** show Add a movie and Your watch list only to verified editors (`isEditor`), matching the current #197 policy; other signed-in members see What to Watch, Events, and a short read-only note. Reason: keeps home aligned with server permissions without reversing #197, which stays candidate 4. Human decision.
5. **Add movie flow:** link home's Add a movie action to the existing `/users/me/watch-list/add-movie` modal, which returns to the member's watch list after adding. Reason: reuses the current modal and navigation behavior without refactoring `AddMovie` for the root route. Human decision.

Agent-recorded routine choices:

- Extend `/api/events/active` with summary stats instead of fetching `/api/events` on home. Routine and reversible; keeps home off the full archive payload.
- Home calls `/api/events/active` with an explicit `useFetch` key (`home-active-event`) separate from the layout's default-key fetch so page state is owned by home and client-side tests can stub the page request; this may cause one extra small active-event query when home loads directly. Routine and reversible.
- Keep the preview to 3 unwatched movies using the existing `movie._count.movieViewing` flag. Routine; matches What to Watch's default filter.
- Skip the `/api/watch-lists/movies` request when no active event exists. Routine; that endpoint throws a 500 without an active event (`src/server/api/watch-lists/movies.get.ts:4-15`).
- Add a retry action to preview and AddMovie error states. Routine recovery for transient DB or TMDB failures.
- Keep AddMovie's existing search trigger and selection/add behavior; add state rendering and skip empty-query requests. Routine; avoids changing timing or API behavior beyond the ticket.
- No new glossary terms and no ADRs. The active event and watch-list terms already exist in the app, and every choice is additive and easily reversed.

## Rejected alternatives

- **Keep the playlist on home below the hub:** leaves a large unrelated embed on the main action page. Moved to Events by human decision.
- **Show the full shared What to Watch list on home:** duplicates the What to Watch page's card layout and could make home heavy; the top 3 preview is enough. Rejected by human decision.
- **Fetch `/api/events` on home and pick the active event client-side:** pulls the complete archive and repeats runtime aggregation on the client. Rejected in favor of extending `/api/events/active`.
- **Treat the active-event 500 as the empty state:** hides a real API failure and logs an expected state as an error. Rejected in favor of returning `null` with 200.
- **Open the AddMovie modal on home:** requires refactoring its close path and post-add navigation; linking to the existing watch-list add route meets the outcome with less risk. Rejected by human decision.
- **Add viewer actions or reverse #197 in this ticket:** that is candidate 4 and needs its own policy decision. Home only aligns with current server behavior.
- **Add a Help/FAQ section:** candidate 5 remains separate so home stays a hub.

## Repo facts

- Home fetches `/api/events` and renders the same event card markup as Events, then the Apple Music iframe (`src/pages/index.vue:6-54`, `src/pages/events/index.vue:24-61`).
- `/api/events/active` reads the singleton `ActiveEvent`, returns only `name`, `slug`, and `year`, and throws 500 when no row exists (`src/server/api/events/active.get.ts:4-27`; singleton model in `prisma/schema.prisma`).
- Existing callers of `/api/events/active`: layout nav labels with optional chaining (`src/layouts/default.vue:8,58-68,183-190`) and the watch-list page (`src/pages/users/me/watch-list.vue:14,33-40`).
- Events list computes stats from `movieViewing.movie.runtime` (`src/server/api/events/index.get.ts:29-44`) and orders events by `year: "desc"` (`src/server/api/events/index.get.ts:26`).
- `/api/watch-lists/movies` groups watch-list rows by movie, includes `movie._count` and users, sorts by contributor count then vote average, and throws 500 when no active event exists (`src/server/api/watch-lists/movies.get.ts:4-105`).
- What to Watch hides watched cards by default using `movie._count.movieViewing > 0` (`src/pages/movies/what-to-watch.vue:15-26,72-86`).
- AddMovie searches `/api/movies/search`, watches `search`, renders results only when `data?.results?.length` is truthy, and has no idle/loading/empty/error markup (`src/components/movie/AddMovie.vue:9-17,97-101`). It closes via `parentPath` and navigates to `parentPath#movieId` after adding (`src/components/movie/AddMovie.vue:46-81,181-183`).
- Add-movie modal routes already exist at `/movies/what-to-watch/add-movie` and `/users/me/watch-list/add-movie` (`src/pages/movies/what-to-watch/add-movie.vue:1-6`, `src/pages/users/me/watch-list/add-movie.vue:1-6`).
- Editors are verified users with role `EDITOR` or higher; `isEditor` checks both (`src/services/prisma.client.ts:5-21`). The auth middleware requires verified `EDITOR` for POST and `VIEWER` for GET (`src/server/middleware/auth.ts:29-43`).
- The `UserWatchListMovie` POST endpoint needs an active event and creates or returns the member's movie row (`src/server/api/users/me/watch-list.post.ts:31-99`).
- The layout already hides Watch Lists nav behind `isEditor` (`src/layouts/default.vue:49-75,175-190`), and the watch-list page hides add/remove controls the same way (`src/pages/users/me/watch-list.vue:24-31,56-74`).
- Cypress currently has one spec, `cypress/e2e/auth.cy.ts`, using `cy.login` with admin credentials. `@vueuse/core` is installed, tests can stub API routes with `cy.intercept`.
- Test baseline from the 2026-12-21 #301 plan on the neighboring branch: `pnpm build` passes and `pnpm typecheck` fails with 110 pre-existing errors across components, forms, generated moviedb services, and event pages. This worktree has no installed `node_modules`, so the baseline was not rerun locally during planning; re-run it before implementation so new errors are separated from those.
- Page auth is enforced by `@sidebase/nuxt-auth` global route middleware (`nuxt.config.ts:25-28`, `node_modules/@sidebase/nuxt-auth/dist/runtime/middleware/auth.mjs`); the server middleware only covers `/api` and `/admin` paths and returns 403 for unauthenticated API calls (`src/server/middleware/auth.ts:4-19`).
- `@sidebase/nuxt-auth` 0.6.7 runs its auth plugin during SSR and calls `/api/auth/session` before route middleware; Cypress `cy.intercept` only sees browser requests, so stubbing `/api/auth/session` alone does not bypass SSR redirects on protected routes (`node_modules/@sidebase/nuxt-auth/dist/runtime/plugin.mjs`).
- `cypress/e2e/auth.cy.ts` has no credential skip guard and no shared skip helper exists, so new authenticated specs define their own guard.
- Authenticated client-side navigation still allows Cypress stubs: after a real `cy.login` session is loaded on `/events`, clicking a NuxtLink to `/` runs the home page setup in the browser, so browser requests for home's page-owned `useFetch` key can be intercepted. The auth plugin enables `enableRefreshOnWindowFocus` and calls `getSession()` on a visible `visibilitychange` (`node_modules/@sidebase/nuxt-auth/dist/runtime/plugin.mjs:15-22`), which allows a browser-side `/api/auth/session` stub to switch the local auth state to a viewer or unverified user for a role-gating test without changing server data.

## Slices

### Slice 1: Move the playlist to the Events page

- **Value:** The Apple Music playlist stays available without taking up home real estate, and can ship independently before the layout changes.
- **Scope:** Remove the iframe from `src/pages/index.vue`; add the same iframe with a short heading below the event cards in `src/pages/events/index.vue`.
- **Behavior and failure paths:** Events page renders the playlist with or without events. If the iframe fails to load, the archive above it still works. No data or API change.
- **Acceptance criteria:** `/` no longer contains the Apple Music iframe; `/events` shows the playlist below the event archive; heading and accessible title are present.
- **Verification:** `pnpm build`; add `cypress/e2e/events.cy.ts` that signs in with the existing `cy.login` admin session, visits `/events`, and asserts event cards plus the playlist iframe below them. Guard each authenticated test explicitly with `it("...", function () { if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) this.skip(); ... })` so it is skipped when credentials are absent. The home no-iframe assertion lives in Slice 2's home spec, where `/` is tested.
- **Docs updates:** None.
- **Depends on:** None.
- **Rollback or stop:** Revert the page move; the playlist returns to home.

### Slice 2: Active-event home hub

- **Value:** Signed-in members land on a page that tells them what the group is watching, what they can do next, and how to reach the archive or their own list.
- **Scope:** Change `src/server/api/events/active.get.ts` to return `{ data: null }` when no active event and add `isLocked`, `_count.movieViewing`, and `_sum.runtime`; replace `src/pages/index.vue` with the hub layout described above, including role-gated actions, read-only note, What to Watch top-3 preview, loading/error/empty states, and links.
- **Behavior and failure paths:** Cover active event with preview results, preview empty or all watched, no active event, active event request error with retry, preview request error with retry, verified editor, verified viewer, unverified account, and mobile layout. Do not request `/api/watch-lists/movies` when the active event is null. Keep existing DaisyUI primitives (`card`, `btn`, `stats`, `loading`, `alert`).
- **Acceptance criteria:** Home shows the active event name, year, lock indicator when locked, watched count, hours watched, and links to What to Watch, Add a movie (editors only), Your watch list (editors only), Events, and the active event detail. The preview lists the first 3 unwatched movies in API order with poster/title/year/contributor count, or an empty message. Pending requests show the defined loading states. No active event shows the friendly empty state with Events link and no 500 UI. Viewers and unverified users see no Add a movie or Your watch list actions and do see the read-only note. Home no longer renders the event archive list or playlist.
- **Verification:** `pnpm build`; run `pnpm typecheck` and compare with baseline. Add `cypress/e2e/home.cy.ts` using the existing real `cy.login` admin session, with each authenticated test guarded explicitly by `it("...", function () { if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) this.skip(); ... })`. Start signed in on `/events` with a full `cy.visit("/events")` after login, register browser `cy.intercept` stubs for `/api/events/active` and `/api/watch-lists/movies`, and client-navigate to `/` by clicking the brand NuxtLink (use a desktop viewport at least 1024px or open the mobile drawer first) so home's page-owned fetch is intercepted instead of SSR. Cover: editor with preview and links; active-event loading state with delay; preview loading state with delay; viewer read-only (stub `**/api/auth/session*` to a VIEWER session, trigger the visibilitychange refresh, then client-navigate to `/`); unverified read-only (same with `emailVerified: false`); no active event (assert no watch-list request); active request error with retry; preview error with retry; preview empty/all watched; preview limit to 3 unwatched. Assert the old event archive cards and playlist are absent from `/`. Before implementing specs, run a quick prototype check of the real-login plus visibilitychange session override on `/events`; if the override does not switch auth state, fall back to optional `CYPRESS_viewer_user`/`CYPRESS_viewer_password` and unverified env accounts when present plus manual QA for role variants, and stop if neither path is workable. Run existing `cypress/e2e/auth.cy.ts` when credentials are available.
- **Docs updates:** None. No glossary or ADR changes.
- **Depends on:** Slice 1 for the playlist move to keep the playlist available on Events.
- **Rollback or stop:** Revert home page and active endpoint change; the old home and callers keep working because the active fields are additive.

### Slice 3: AddMovie search states

- **Value:** Members searching for a movie know whether to type, wait, retry, or try another title instead of staring at blank space or a silent failure.
- **Scope:** Update `src/components/movie/AddMovie.vue` to skip requests for empty/trimmed-empty search, show an idle prompt, a loading indicator, a no-results message, and an error message with Try again, while keeping the existing results list, selection card, submit button, close path, and post-add navigation.
- **Behavior and failure paths:** Empty search shows idle copy and no request; whitespace-only search behaves as empty; pending non-empty search shows loading; zero results shows no-results copy for the current title; fetch error shows error copy with retry; retry repeats the current trimmed query; successful results show the existing list; clearing search returns to idle and clears stale results/errors. Submit still returns early without a selected movie.
- **Acceptance criteria:** All five states are visible in the modal and accessible; search requests are not sent for empty or whitespace input; Try again refetches the same query; existing add flow still works.
- **Verification:** `pnpm build`; compare `pnpm typecheck` to baseline. Add `cypress/e2e/add-movie.cy.ts` using the existing real `cy.login` admin session, with each authenticated test guarded explicitly by `it("...", function () { if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) this.skip(); ... })`, then visit `/users/me/watch-list/add-movie` so SSR auth is real, and stub browser-side `/api/movies/search` with `cy.intercept`. Cover idle state, typing a query shows loading then results, no results message, error message with Try again that succeeds on retry, whitespace input sends no request, and clearing search returns to idle. Assert no unexpected console errors or hydration warnings. Confirm the existing submit flow navigates to the parent path with the movie hash using a stubbed browser watch-list POST.
- **Docs updates:** None.
- **Depends on:** None; can ship independently of the home hub.
- **Rollback or stop:** Revert `AddMovie.vue`; the modal returns to the previous results-only rendering.

## Risks and stop points

- **Concurrent branches:** #300 and #301 touch sign-in, layout, and install flows and are not merged to `main`. This plan touches neither `src/pages/sign-in.vue` nor `src/layouts/default.vue`. Rebase on the latest `main` before implementation and re-check that the home/events files do not conflict.
- **Active endpoint callers:** Changing the no-active-event response from 500 to null affects layout and watch-list callers. Both currently use optional chaining, but verify their pages render without errors when no active event exists and add that to manual QA.
- **Watch-list API without active event:** `/api/watch-lists/movies` and `/api/users/me/watch-list` still throw when no active event exists. Home must skip the preview request when active is null; the What to Watch and watch-list empty-state gap remains a follow-up candidate, not part of this ticket.
- **TMDB external search:** AddMovie depends on TMDB via `/api/movies/search`; rate limits or outages must show the error state, not an empty list or crash. Tests stub the API; real search still needs a manual check.
- **Role collision with #197:** Home hides add and watch-list actions for non-editors. If the group later widens viewer permissions in candidate 4, home's gating must be revisited in that ticket.
- **Mobile layout:** The home hub has more blocks than the old page. Verify on a narrow viewport that buttons and preview cards wrap and the fixed navbar does not cover content.
- **Top-3 preview data shape:** `/api/watch-lists/movies` returns an object of results, and `movie._count` counts viewings across events. Use the same unwatched semantics as What to Watch; do not add per-event viewing logic here.
- **Stop point:** If `main` gains conflicting home/events changes before implementation, stop and rebase or reconcile rather than overwriting.

## Open questions

None. All product decisions were answered on 2026-12-21.

## Follow-up candidates

- Title: Define empty state when no active event exists on What to Watch and watch-list endpoints | Source: docs/plans/2026-12-21-home-event-hub.md slice 2 risk
- Title: Revisit home role gating if viewer permissions change | Source: docs/plans/2026-12-21-home-event-hub.md risks
- Title: Add a public Help/FAQ page (discovery candidate 5) | Source: docs/discoveries/2026-12-21-member-access-home-and-discovery.md
