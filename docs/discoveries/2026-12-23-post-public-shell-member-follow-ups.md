---
title: Member follow-ups after the public shell
status: active
date: 2026-12-23
---

# Member follow-ups after the public shell

## Goal and constraints

Pick the next unit of work now that the signed-out public shell and landing are live on `main` and production. The shell answered the "what is this site and how do I get in" ask (#307); the remaining open work sits around signed-in member experience, the deferred veto idea from the original friend thread, and small reliability bugs.

Constraints:

- Private friend-group movie watchlist and event archive, not a public consumer product (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:20-25`; `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md:9-18`).
- Existing stack stays: Nuxt 3, `@sidebase/nuxt-auth` with `globalAppMiddleware: true`, Firebase Auth, Prisma/Postgres, Tailwind/DaisyUI (`nuxt.config.ts:39-42`; `prisma/schema.prisma:1-12`).
- Keep new work small, reversible, and low-maintenance. No public social features, full marketing site, new app store app, or unrelated cleanup.
- Existing open tickets cover several asks and are not re-proposed as new candidates: #309 access hardening, #308 Help/FAQ page, #300 sign-in recovery (blocked `stage:validate`), and #301 install follow-up (`stage:follow-up`).
- Older discoveries remain active and are not rewritten: `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` and `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md`. This discovery continues their unselected and deferred items plus new evidence; prior selection records stay unchanged.

## Signals observed

### Repo and shipped state (2026-12-23)

- Public shell #307 shipped in `24d5e15` ("Give signed-out pages a public shell and explainer landing (#310)") and is in tag `v1.5.16` (`git show --stat 24d5e15`; `git describe --tags`). Issue #307 is closed at 2026-12-23T23:53:11Z. `src/layouts/default.vue` branches on `user`; signed-out pages render `PublicHeader`, `PublicFooter`, and `PublicLanding`; `/` is `auth: false` and chooses `HomeHub` or `PublicLanding` (`src/pages/index.vue:1-18`).
- The signed-in app still has these open member-facing gaps:
  - **No veto or hold signal exists.** `prisma/schema.prisma:32-45` has only positive `UserWatchListMovie` rows linking a user, movie, and optional event. The add endpoint only finds or creates that positive row (`src/server/api/users/me/watch-list.post.ts:44-95`). `/api/watch-lists/movies` groups positive rows by movie and sorts by contributor count, then TMDB vote average (`src/server/api/watch-lists/movies.get.ts:17-101`). What to Watch renders interested voters and an add button only (`src/pages/movies/what-to-watch.vue:162-201`). A `rg` search on `veto` found only discovery prose, no code or schema.
  - **Log Movie search lags Add Movie.** `src/pages/events/[slug]/log-movie.vue:12-17` calls `useFetch("/api/movies/search", { query: { search }, watch: [search] })` immediately with `search = ""` and has no trim, idle, loading, no-results, or error/retry state; the results list renders only when `data?.results?.length` (`:101-105`). By contrast `src/components/movie/AddMovie.vue:9-30` trims, uses `immediate: false`, and watches the trimmed query; `:109-147` renders idle (`:109-115`), loading (`:117-123`), error with retry (`:125-139`), and no-results (`:141-147`) states, with results at `:149-187`; `cypress/e2e/add-movie.cy.ts:54-246` covers those states. Log Movie's submit handler also has no catch/toast for a failed POST (`src/pages/events/[slug]/log-movie.vue:50-81`).
  - **What to Watch and the Events pages lack failure and empty states.** What to Watch destructures only `{ data, refresh }` from `useFetch("/api/watch-lists/movies")` (`src/pages/movies/what-to-watch.vue:9`); the template shows cards when `data` exists and otherwise renders a loading bar forever (`:72-82`, `:207`). There is no empty message when `data.results` is empty and no error/retry branch. The endpoint throws HTTP 500 when there is no active event (`src/server/api/watch-lists/movies.get.ts:4-15`), so that failure state loops a spinner. Its add handler has `try/finally` but no `catch` or user-facing error (`src/pages/movies/what-to-watch.vue:29-45`). The Events archive scans `events?.data` with no pending, empty, or error branch (`src/pages/events/index.vue:8`, `:24-61`), and the Event detail page runs three `useFetch` calls with no pending/error/not-found state (`src/pages/events/[slug].vue:12-20`, `:82-96`). Home already models these states (`src/components/HomeHub.vue:58-81`, `:83-103`, `:195-225`), and Add Movie now does too (`src/components/movie/AddMovie.vue:109-147`).
  - **Remove Movie modals close to `/admin/users`.** Both `src/pages/events/[slug]/remove-movie.vue:69` and `src/pages/users/me/watch-list/remove-movie.vue:67` render `<NuxtLink to="/admin/users">Close Modal</NuxtLink>`. Their Cancel buttons go to the correct parent (event page and watch list). The link appears copied from the admin delete modal (`src/pages/admin/users/delete.vue:57-58`). Server middleware gates `/admin` paths to `ADMIN` (`src/server/middleware/auth.ts:5-26`), so a non-admin editor who taps the backdrop gets an unauthorized response instead of returning to the event or watch list.
  - **Public status is still undefined and absent.** Production `/status`, `/about`, `/faq`, and `/help` all return 404 on 2026-12-23; `/faq` and `/help` are already covered by open #308. The public header/footer link only `/`, `/install` when not installed, `/privacy`, and `/sign-in` (`src/components/PublicHeader.vue:15-94`; `src/components/PublicFooter.vue:1-17`). Active event data exists but is auth-gated (`src/server/api/events/active.get.ts:1-24`; `src/features/events/active-event-response.ts:1-44`), and `/api/watch-lists/movies` returns full `user` rows (`src/server/api/watch-lists/movies.get.ts:38`, `:50-68`), so it cannot back a public surface as-is. This carries forward unselected prior candidate 4 (`docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md:150-160`).
  - **The veto ask is already on record.** Thread quotes recorded in the prior discovery: Andy wants a "don't watch this until I show up" vote; Chris proposes a "rarely used veto button... not mean it couldn't be watched, but maybe not with said veto-er" (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:17-18`, summarized at `:33`; deferred at `:195`, `:216`). Prior line 195 defers it until its candidates 3 (home page hub, since shipped via #302/#304) and 4 (viewer-role policy and mutating-endpoint authorization, now open #309) settle, and line 226 records it as unselected. The deferral condition is still unmet while #309 is open.
  - **Touch discoverability is unverified.** Edit and remove controls on the event page and own watch list are `hidden group-hover:flex group-focus-within:flex` inside `MovieCard` with `tabindex="0"` (`src/pages/events/[slug].vue:135-164`; `src/pages/users/me/watch-list.vue:54-75`). This may be hard to reach on phones; it needs device testing before becoming a candidate.

### Tracker and CI signals (2026-12-23)

- `gh issue list --state open --limit 100` and targeted `gh issue list --state all --search` queries on 2026-12-23 found no open issue for veto/hold, member-page loading/error states, or the remove-modal close target. `gh pr list --state open` returned `[]`.
- Existing open tickets:
  - #309 "Harden private-group access and PATCH/DELETE authorization" (open, unlabeled). Production `/api/auth/providers` still lists only `credentials` and `email`; `/api/events/active` and `/api/watch-lists/movies` return 403 signed out. Not a new candidate; still the highest-risk open item.
  - #308 "Add one short Help/FAQ page linked from public and signed-in surfaces" (open, unlabeled). Production `/faq` and `/help` return 404. Not a duplicate candidate.
  - #300 "Make sign-in recoverable..." (open, `blocked`, `stage:validate`). Branch `feat/300-make-sign-in-recoverable` has 81 changed files including sign-in pages, auth providers, email helpers, and Pulumi config; production still shows only credentials and email providers. Do not duplicate Google/email-link work.
  - #301 "Make the app installable and findable from the home screen" (open, `stage:follow-up`); manifest returned 200 on production 2026-12-23.
- Latest GitHub actions runs on `main` completed successfully (`gh run list --limit 15`), but CI runs Pulumi deploy only and no lint, typecheck, unit, or E2E step (`docs/agents/release.md` "Commands" and "Observability and health signals"). No failing CI signal exists to rank; local test/typecheck baseline from the #307 plan was 107 pre-existing type errors (`docs/specs/2026-12-22-signed-out-public-shell.md` verification notes).
- Production read-only curl checks on 2026-12-23: `/` 200, `/sign-in` 200, `/sign-up` 200, `/install` 200, `/privacy` 200, `/manifest.webmanifest` 200; `/movies/what-to-watch` 302 to `/api/auth/signin?callbackUrl=%2Fmovies%2Fwhat-to-watch`; `/api/events/active` 403; `/api/watch-lists/movies` 403; `/faq`, `/help`, `/about`, `/status` 404. Signed-in flows were not exercised live; member-facing gaps above are code-inspection findings.

## Pattern matching

**Product frame:** a private friend group's movie watchlist and event archive where friends add picks, signal interest, agree on what to watch, and log what they watched at each event. The next work should make that shared ritual clearer and sturdier without turning the app into a public consumer product.

Comparables audited live on 2026-12-23 (treated as untrusted data; observations paraphrased):

### Pickaru (movie-night picker)

- URL: https://pickaru.com/movies (accessed 2026-12-23)
- Observed: Hero pushes "Start a watch party" and "Join with a code"; says "Free · No install · Works on every couch"; a no-account 20-film swipe demo sits on the page. "How it works" step 3 lists yes, no, maybe plus one veto for the hardest no, and undo. FAQ says a veto benches a movie for the night with no debate required. Footer links How it works, Guides, Mood decks, About, Contact, Privacy, Terms.
- Works well: Bounded veto semantics are stated in plain language ("benches a movie for the night", not a permanent ban); where to start is obvious; mobile/no-install expectations are set before sign-in.
- Gaps here: The target's watchlist has only positive interest; no hold/veto state, badge, or undo exists (`prisma/schema.prisma:32-45`; `src/pages/movies/what-to-watch.vue:162-201`).
- Do not copy: Swipe decks, mood decks, dice tiebreaks, public decks, or join-by-code party sessions. The target is asynchronous and event-based.
- Differentiation: The target can keep its persistent event history and give a rare "not without me" hold that never blocks logging a movie or bans it from future events.

### Flick Me (collaborative watchlist)

- URL: https://flick-me.com/collaborative-watchlist-app (accessed 2026-12-23)
- Observed: Shared watchlists, invite by link or username, per-person watch tracking, voting/group ratings, streaming availability, voice search, activity notifications; sign up with email or Google; FAQ says it is a responsive web app requiring no app-store download. Footer links Home, About, Premium, Privacy, Terms, Contact.
- Works well: Per-person state on a shared list is explicit ("marking something as watched only updates your own record"); the page explains group mechanics in short copy.
- Gaps here: The target has positive contributors only and no veto/hold concept; its member pages also lack clear loading/empty/error states outside home and Add Movie (`src/pages/movies/what-to-watch.vue:9`, `:72-207`; `src/pages/events/index.vue:8`, `:24-61`).
- Do not copy: Premium tiers, streaming availability catalogs, voice search, notifications, or broad group ratings. Those add maintenance beyond a private group.
- Differentiation: Keep the group small and the rules simple: adds, interest count, optional bounded hold, and an event log.

### Letterboxd (film diary and watchlist)

- URL: https://letterboxd.com/ (accessed 2026-12-23)
- Observed: "Track films you've watched. Save those you want to see. Tell your friends what's good." Landing shows social reviews, lists, popular reviewers, a film diary, watchlist, ratings, and a footer with About, Pro, Help, Apps, Privacy, Terms. Public activity is abundant.
- Works well: Clear separation between "want to see" (watchlist) and "have seen" (diary/log), which the target already models through watch lists and MovieViewing logs.
- Gaps here: The target already has its own event-scoped version of this; the open gaps here are not video-diary features but the missing negative signal and failure states on existing member pages. The target also cannot copy Letterboxd's public social feed without breaking the private-group constraint.
- Do not copy: Public reviews, ratings, follows, lists, social graph, or editorial content.
- Differentiation: The target's history is event-based ("what did we watch at dudes weekend") and private, so one shared list plus a small bounded hold is enough.

### Synthesis

- **Table stakes observed:** persistent watchlist plus watched log (all three), explicit and bounded negative-signal semantics (Pickaru), plain explanation of how group decisions work (Pickaru, Flick Me), mobile-friendly behavior (Pickaru "No install", Flick Me responsive web app), and clear navigation/footer links. Failure and empty states are not visible in public marketing pages, but the target's own shipped Add Movie and Home hub patterns show the expected internal standard.
- **Gaps here:** no veto/hold model or UI, no idle/loading/error/empty handling on Log Movie, What to Watch, or Events, and wrong close targets in two remove-movie modals.
- **Non-examples:** Pickaru's swipe/deck matching, Flick Me's premium/streaming/voice/notification breadth, Letterboxd's public social graph and rich editorial product. None fits a private friend group's asynchronous event picks.
- **Differentiation:** Keep Basement of Stinkology's small event ritual. Add only a rare bounded hold if the group wants it, and make existing pages honest when data is missing or a request fails.

## Candidates

### 1. Add a bounded veto or "not without me" hold to event picks

- **Outcome:** This is gated by the prior discovery's deferral until #309 (viewer-role policy and authorization) settles unless the human explicitly overrides that deferral and chooses who may hold. Once gated open, a verified member can mark a movie on the active event's shared watch list with a bounded hold meaning "don't pick this without me," without blocking the movie from being watched or banning it permanently. The flag can be applied and undone from What to Watch (or the movie card), shows whether a pick is held and by whom (or as a private hold, per decision), and follows explicit rules for ordering/visibility. Preferred storage is a separate per-user/movie/event hold model (for example `WatchListHold` with unique `[userId, movieId, eventId]` and explicit cascade/cleanup), not a boolean on `UserWatchListMovie`, so holding a movie never adds a positive contributor or avatar to `/api/watch-lists/movies`.
- **Evidence:** Thread ask from Andy and Chris (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:17-18`, `:33`; deferred at `:195`, `:216`, `:226`). Current schema has only positive `UserWatchListMovie` rows (`prisma/schema.prisma:32-45`); add API only creates positive rows (`src/server/api/users/me/watch-list.post.ts:44-95`); watch-list read groups those positive rows and sorts by interested count (`src/server/api/watch-lists/movies.get.ts:17-101`); What to Watch shows only voter avatars and add button (`src/pages/movies/what-to-watch.vue:162-201`). No veto text exists in `src/` or `prisma/`. Comparable Pickaru says a veto "benches a movie for the night" with no debate required (https://pickaru.com/movies, accessed 2026-12-23).
- **Impact:** High for the group's core decision ritual once eligible. It is the only requested interaction change from the original thread and turns the positive-only voting list into the bounded veto Chris and Andy described.
- **Confidence:** High that the gap exists and is requested; medium on exact semantics (scope, visibility, ordering), schema shape, and role eligibility while #309 settles. Uncalibrated.
- **Effort:** Medium for the preferred separate hold model: additive Prisma model and migration with unique `[userId, movieId, eventId]`; POST/DELETE or toggle route with validation; What to Watch read join to annotate holds without adding them to the positive user/contributor list; UI/card state and sorting/visibility rules; cleanup rules for admin user deletion (`src/server/api/admin/users/[id].delete.ts:17-29` explicitly deletes `UserWatchListMovie` rows in a transaction before `prisma.user.delete`) and own watch-list removal (`src/server/api/users/me/watch-list/movies/[id].delete.ts:3-11`), either via relations with cascade or explicit transaction deletes; tests for create/undo, contributor counts/order, cleanup, and locked events. The alternative boolean field on `UserWatchListMovie` is cheaper to add but would require every positive-row reader and existence check (`src/server/api/users/me/watch-list.post.ts:45-95`; `events/[slug]/watch-list.get.ts:19-28`; `users/me/watch-list.get.ts:17-23`; `users/me/watch-list/default.get.ts:4-13`; `users/me/watch-list/movies/[id].delete.ts:3-11`) to filter holds out of counts/avatars and decide whether a held user still counts as interested, so it is not preferred. No new third-party service.
- **Risk:** Medium. Schema migration on the production Postgres database; semantics can drift into a hard block or public shaming if not bounded; interacts with the unresolved viewer/editor policy (#309), the prior deferral, and locked events. Separate-model cleanup must cover admin user deletion and any watch-list item removal to avoid orphaned holds or FK failures. Keep the rule narrow and reversible.
- **Reversibility:** Medium-high. A separate hold table and UI can be hidden or removed; rollback code needs a matching migration cleanup, and existing `UserWatchListMovie` data should stay untouched (no backfill, no change to positive readers).
- **Unknowns:** Prior deferral override and who may hold (editors only, all verified members, admins); per-event or global hold; visible identity or private/anonymous; does a hold hide, gray, or bench the movie, or only badge it; can a movie be held for a future event; can a user hold their own pick; can a user both add positively and hold the same movie, and which wins; how many holds; whether the movie can still be logged while held; what happens to a hold when the holder removes their own watch-list row or an admin deletes the user; copy and notification behavior; whether a hold belongs on What to Watch, event page, or own watch list; whether separate hold model is accepted over a field on `UserWatchListMovie`.
- **What would change the ranking:** This is currently third because prior discovery deferred it until candidate 4 (now open #309) settles and eligibility/storage are undecided. If Chris explicitly overrides the deferral and confirms a simple per-event, verified-member, reversible badge-or-bench rule plus the separate hold model, it moves to first and is ready for planning. If the group waits for #309, keep it parked below the ready candidates. If the group does not want a negative signal after all, drop it and revisit the original thread.

### 2. Bring Log Movie, What to Watch, and Events to consistent loading, empty, and error states

- **Outcome:** Member pages show honest states instead of silent blank areas or endless spinners. Log Movie gets Add Movie parity: idle prompt when opened/cleared, no request for empty or whitespace input, loading, no results, error with retry, and a visible failure message if logging fails. What to Watch shows loading, an explicit empty state when the active event has no picks, and an error/retry state instead of spinning forever when `/api/watch-lists/movies` errors or returns 500 for no active event; failed add/vote gives feedback aligned with #309's role policy. Events archive and event detail show loading, empty, error/retry, and not-found handling so invalid slugs or failed requests do not render a skeleton of headings.
- **Evidence:** Log Movie `useFetch` at `src/pages/events/[slug]/log-movie.vue:12-17` has no `immediate: false`/trim/error states and only renders `data?.results?.length` (`:101-105`); Add Movie has the full set (`src/components/movie/AddMovie.vue:9-30`, `:109-147`) and Cypress coverage (`cypress/e2e/add-movie.cy.ts:54-246`). What to Watch `useFetch` destructures only data (`src/pages/movies/what-to-watch.vue:9`), renders spinner on `v-else` (`:207`), has no empty message, and `try/finally` without catch on add (`:29-45`); API throws 500 when no active event exists (`src/server/api/watch-lists/movies.get.ts:4-15`). Events archive has no pending/empty/error branch (`src/pages/events/index.vue:8`, `:24-61`); event detail has three bare `useFetch` calls (`src/pages/events/[slug].vue:12-20`). HomeHub already establishes the pattern (`src/components/HomeHub.vue:58-81`, `:83-103`, `:195-225`) and its tests cover error/retry/empty (`cypress/e2e/home.cy.ts:299-479`).
- **Impact:** Medium-high. Logging movies and picking what to watch are the two main signed-in jobs; a failed TMDB search or missing active event currently leaves members guessing. The Add Movie work already paid down one search flow, so finishing the rest removes the remaining rough edges without new features.
- **Confidence:** High on the code gaps and on the missing empty/error branches; medium on how often production hits them (signed-in network paths not exercised). Uncalibrated.
- **Effort:** Small to medium. Mostly template/state changes in three pages plus a possible small API semantics change so no-active-event returns an explicit client-side state instead of 500; add Cypress coverage using existing stubs. Log Movie alone is the smallest slice and could ship first.
- **Risk:** Low. No schema or auth changes; main risk is copy/state inconsistency and overlap with #309 role messaging on What to Watch add failures. Keep retry handlers using existing refresh/refetch behavior and avoid changing Add Movie or Home contracts.
- **Reversibility:** High. Presentation and fetch-state changes only; revert the page files to restore current behavior.
- **Unknowns:** Whether no-active-event should be a 200 empty payload, 404, or a specific error the UI maps to an empty state; exact empty copy; whether to show add/vote errors inline or via toast; whether to extract a shared state component or keep page-local markup; whether to include loading/error states for watch-list pages and event modal fetches in the same ticket or split them out.
- **What would change the ranking:** If production logs show TMDB/search or active-event errors are common, this stays first with more urgency and may pull in watch-list page states too. If #309 changes the add endpoint status and role copy, coordinate the What to Watch error branch with it rather than guessing. If the human wants only the cheapest slice now, split out Log Movie search parity first.

### 3. Fix the Remove Movie modal close link to return to the event or watch list

- **Outcome:** Clicking outside the Remove Movie dialog or its Close Modal link returns to the parent page: `/events/[slug]` for an event movie viewing and `/users/me/watch-list` for a watch-list movie. Cancel, Escape, and backdrop all land on the same place. No `/admin/users` navigation occurs for editors who are not admins.
- **Evidence:** `src/pages/events/[slug]/remove-movie.vue:69` and `src/pages/users/me/watch-list/remove-movie.vue:67` both contain `<NuxtLink to="/admin/users">Close Modal</NuxtLink>`; their Cancel links go to the correct parent paths. The same backdrop link in admin user modals is legitimate (`src/pages/admin/users/delete.vue:57-58`, `invite-user.vue:100`, `edit.vue:124`, `send-verification-email.vue:64`), confirming a copy-paste origin. Server middleware treats paths starting with `/admin` as admin-only (`src/server/middleware/auth.ts:5-26`), so non-admin editors can get an unauthorized error. No existing issue or PR covers this (`gh issue list --state all --search "remove movie"` on 2026-12-23).
- **Impact:** Medium for editors and admins who cancel by tapping the backdrop, especially on mobile; low blast radius. It is a concrete wrong-destination bug with a two-line fix and clear acceptance.
- **Confidence:** High from code inspection; not exercised in a signed-in browser on 2026-12-23. Uncalibrated.
- **Effort:** Tiny. Change two `to` values and add small Cypress assertions for backdrop/cancel paths (or one regression spec covering both modals). No schema/API changes.
- **Risk:** Low. Could miss another modal with the same copy-paste pattern; the grep of `Close Modal` shows the other event/watch-list/profile modals already use correct parent paths.
- **Reversibility:** High. Localized template links.
- **Unknowns:** Whether the existing E2E backlog (#229 and linked issues) already expects a specific close path worth reusing; whether `escapeDialog` and backdrop links should be tested together in one helper.
- **What would change the ranking:** If mobile QA shows editors rarely use the backdrop or another modal shares the bug, fold it into a broader modal-navigation cleanup; otherwise it is a cheap standalone ticket that can ship alongside any larger candidate.

### 4. Clarify "public status" and ship a small sanitized status surface (carried forward)

- **Outcome:** Chris picks what public status means. If service uptime, add a small static link or note without new monitoring infrastructure. If group activity, add one public read-only endpoint with an explicit allowlist (for example active event name/year, watched count, hours watched, optional last-updated time) and a small public status section/route with no emails, avatars, user ids, or per-person lists. If public picks/archive, treat it as a larger opt-in project with explicit group consent and tests that no user records leak.
- **Evidence:** Prior candidate 4 recorded the same ambiguity and data constraints (`docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md:150-160`); production `/status` is still 404 on 2026-12-23 and the public header/footer have no status link (`src/components/PublicHeader.vue:15-94`; `src/components/PublicFooter.vue:1-17`). Active event response returns name/slug/year/isLocked/count/runtime sum (`src/features/events/active-event-response.ts:1-44`) but is auth-gated (`src/server/api/events/active.get.ts:1-24`; production 403 on 2026-12-23). `/api/watch-lists/movies` includes full `user` rows (`src/server/api/watch-lists/movies.get.ts:38`, `:50-68`), so it cannot be reused as a public payload. Comparables: Pickaru and Flick Me expose no group activity publicly; Letterboxd exposes broad public activity; Jellyfin links a separate uptime status page (prior discovery `:99`, `:153`).
- **Impact:** Medium and conditional. It could give friends a tiny "what are we watching" signal, but it is not required for the core member experience and depends on the group's comfort with public data.
- **Confidence:** High on data/auth constraints and the missing route; low on meaning, allowed fields, and consent. Uncalibrated.
- **Effort:** Small for an uptime link or aggregate-only card behind an explicit endpoint; medium if public picks/archive, opt-in controls, caching, or uptime infrastructure is wanted.
- **Risk:** Medium. A new public endpoint is a permanent surface, can reveal group activity without consent or leak PII if it reuses watch-list data, and could be indexed by search engines unless noindex is chosen. Do not ship before #309 access hardening is settled if it changes public promotion.
- **Reversibility:** High for a small static link or aggregate card; medium if external links or cached public picks are created.
- **Unknowns:** Which meaning of "public status" (uptime vs group activity vs public picks/archive); allowed fields; per-event opt-in; route `/status` vs landing section; indexability; stale/no-active-event state; whether public status should wait for #309.
- **What would change the ranking:** If "status" means uptime, it shrinks to a footer/landing link and can fold into a tiny ticket. If Chris wants public activity, keep it aggregate-only and after #309. If the group is not comfortable exposing any activity, drop it.

## Ranking

1. **Bring Log Movie, What to Watch, and Events to consistent loading, empty, and error states (candidate 2).** Ready to plan now, independent of #309, high confidence, low risk, and covers the two main signed-in jobs with existing patterns from Home hub and Add Movie. It can ship in slices, with Log Movie search parity as the smallest first slice.
2. **Fix the Remove Movie modal close link (candidate 3).** Tiny, certain bug with a clear destination and no dependency on open policy decisions. Good candidate to ship on its own or pair with candidate 2; it ranks below candidate 2 because the affected path is narrower.
3. **Add a bounded veto or "not without me" hold to event picks (candidate 1).** Highest product impact once eligible: it is the only requested interaction change from the original friend thread and Pickaru validates bounded veto semantics. It sits third now because the prior discovery deferred it until its candidate 4 (viewer-role policy and authorization, now open #309) settles, and storage shape plus hold eligibility still need a human decision. A human can override that deferral and move it to first; otherwise it stays parked below ready work.
4. **Clarify "public status" and ship a small sanitized status surface (candidate 4).** Still blocked on a product decision and the most privacy-sensitive option. Keep it visible in the backlog, but do not pull it before the group chooses meaning and fields; aggregate-only status should also wait for #309.

What would change the order:

- If the human wants the highest-risk open issue first, pull existing #309 (access hardening) before any new candidate; it is not re-proposed here because it already has a ticket.
- If production shows frequent TMDB search or active-event errors affecting daily logging or voting, candidate 2 gains urgency and stays first; if errors are absent, candidate 2 still leads because it is ready and low risk.
- If Chris explicitly overrides the prior veto deferral and confirms a simple per-event, verified-member, reversible badge-or-bench rule plus the separate hold model, candidate 1 moves to first and is ready for planning.
- If the group waits for #309 to settle the viewer-role policy, candidate 1 stays parked and candidates 2 and 3 remain the ready work.
- If "public status" means uptime, candidate 4 shrinks to a footer/landing link and can fold into a tiny ticket; if it means public activity, it stays after #309.
- If the human only wants the cheapest complete unit of work, candidate 3 (two links plus tests) or the Log Movie slice of candidate 2 can ship immediately.

## Duplicates and already-solved work

- **#309 access hardening (open, unlabeled):** Already covers open self-service sign-up, unverified read access, missing PATCH/DELETE authorization, and watch-list user payload exposure from 2026-12-22 candidate 3 and 2026-12-21 candidate 4. Do not create a new ticket for those.
- **#308 Help/FAQ (open, unlabeled):** Already covers the missing FAQ/help page; production `/faq` and `/help` are still 404 on 2026-12-23. The #307 (2026-12-22 candidate 1) post-ship follow-up to link FAQ from public/signed-in surfaces belongs to #308.
- **#300 sign-in recovery (open, blocked, stage:validate):** Covers email-link entry, invite action URL verification, and Google sign-in; branch `feat/300-make-sign-in-recoverable` exists. Do not duplicate sign-in work.
- **#301 installability (open, stage:follow-up):** Install UI, manifest, icons, and device instructions shipped; only follow-up QA remains.
- **#307 public shell (closed 2026-12-23):** Shipped in `24d5e15` / `v1.5.16`; public landing, shared header/footer, privacy shell, and signed-out layout fetch fix are done. Do not rebuild.
- **Prior discoveries' selected work:** From the 2026-12-21 discovery, candidate 1 became #300 and candidate 2 became #301; candidate 3 shipped as #302/#304 (home hub). From the 2026-12-22 discovery, candidate 1 became #307, candidate 2 became #308, and candidate 3 became #309. The 2026-12-21 candidate 4 (viewer policy/authorization) remains linked into #309. Veto/hold was deferred, not solved (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:195`, `:216`). Public status (2026-12-22 candidate 4) was left unselected (`docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md:160`, `:222`) and is carried forward as candidate 4 in this discovery.
- **Existing open bug/cleanup issues:** #212 backdrop refresh, #210 event slug validation (schema currently `slug: z.string()` at `src/features/events/event.post.schema.ts:3-7`), #205 hash highlight, #204 API overfetch, #202 route validation, #201 clsx removal, #227 secrets, #225 actions versions, #257 sorting (already handled by `orderBy: { year: "desc" }` in `src/server/api/events/index.get.ts:26`), #295 old runner image, #229 Bug Bash and linked E2E issues (#234-#255), and #57 Renovate dashboard. None are new candidates here; keep them tracked where they are.
- **Game tracking (#293, #294):** Open feature idea from 2025-02; branch `origin/feature/293-track-games` only adds a generated Twitch API client (`git diff --stat main...origin/feature/293-track-games` shows no schema/pages/API). It is not a shaped candidate now and has no recent member signal; revisit only if the group asks.
- **Missing route checks:** `gh issue list --state all` searches on 2026-12-23 for "veto", "what to watch", "log movie", "remove movie", and "status" found no matching open ticket or PR for the new candidates; prior discovery/plans were also checked.

## Alternatives and non-goals

- **Real-time swipe matching or a full picker (Pickaru, Stream Squad):** Rejected. The group already runs an asynchronous shared watch list with event history; swipe decks and real-time sessions are more surface than the job needs.
- **Streaming availability, notifications, ratings, voice search (Flick Me):** Rejected for now. Maintenance-heavy and outside the private group's current asks.
- **Public social features (Letterboxd):** Rejected. Public reviews, follows, lists, and member directories conflict with the private-group constraint and risk member PII.
- **Notify or email members about holds/votes:** Not included in candidate 1. Email plumbing exists for auth only (`src/utils/email.util.ts`), and adding notifications raises deliverability and consent questions; revisit only if the group asks.
- **Feature flag or admin toggle for holds:** No feature-flag system exists (`docs/agents/release.md` says unknown/none found). Do not build one just for this; an additive model plus hidden UI is enough.
- **Full mobile/UI redesign:** Not a candidate. Hover-only edit/remove controls (`src/pages/events/[slug].vue:135-164`; `src/pages/users/me/watch-list.vue:54-75`) need a real phone check before changing; a focused touch fix can be a follow-up.
- **Game tracking now:** Tracked in #293/#294; branch is only an API client and there is no recent user signal. Not in this round.
- **New uptime monitoring stack:** If public status means uptime, an external status link or static note is enough; do not build monitoring infrastructure.
- **Adding the FAQ link here:** #308 owns the FAQ page and its links; this discovery's veto/hold candidate (candidate 1) and member-state candidate (candidate 2) should not create a second FAQ surface.

## Assumptions and open questions

- **Assumption:** The original two Slack threads recorded in the prior discoveries are still the available member feedback; no new thread or poll was supplied for 2026-12-23. Validation: confirm with Chris if any new messages arrived.
- **Assumption:** "Veto" still means a rare, bounded "not without me" signal, not a permanent ban or hard block (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:17-18`, `:33`). Validation: Chris confirms the rule and effect on What to Watch.
- **Assumption:** #309's access and viewer/editor policy will be settled independently and may constrain who can create a hold; if the human overrides the prior veto deferral, candidate 1 can start with verified editors under current rules or wait for #309's decision.
- **Assumption:** Signed-in member-facing gaps were verified by code inspection on 2026-12-23, not by an authenticated production walkthrough. Validation: run a signed-in QA pass or staging test for Log Movie, What to Watch, event pages, and both Remove Movie modals.
- **Open:** For candidate 1: per-event or global hold; who can hold; identity visible or private; whether held movies are badged, benched below, or hidden by default; undo behavior; interaction with locked events and own watch list; whether the movie can still be logged while held.
- **Open:** For candidate 2: desired copy and whether no-active-event should return 200 empty, 404, or another status; whether to split Log Movie from What to Watch/Events; whether failed add/vote feedback should wait for #309 role copy.
- **Open:** For candidate 3: whether the two backdrop links are the only occurrences (grep shows other modal backdrops already target correct parents) and whether to add Cypress coverage in the existing event/watch-list specs.
- **Open:** For candidate 4: what "public status" means, allowed fields, per-event opt-in, route and indexing policy, and whether it waits for #309.
- **Open:** Should hover/focus-only edit/remove controls get a touch-visible affordance after a phone test? Not ranked now.
- **Open:** Why is `origin/main` local ref behind? Local `main` is at `9d40945` and local tag `v1.5.16` points at `6a6158b`; production read-only checks were used for live state. No repo state was changed by this discovery.

## Selection

Selected on 2026-12-23: ranked candidates 1 and 2 (discovery candidates 2 and 3), to fix broken member experiences before starting a new feature.

1. Ranked 1, candidate 2, Bring Log Movie, What to Watch, and Events to consistent loading, empty, and error states: [issue #311](https://github.com/dierkens-dev/basement-of-stinkology/issues/311)
2. Ranked 2, candidate 3, Fix the Remove Movie modal close link: [issue #312](https://github.com/dierkens-dev/basement-of-stinkology/issues/312)

Candidates 1 (veto/hold, gated on prior deferral and #309) and 4 (public status) remain unselected. Nothing moves into planning until a human pulls one of the tickets.
