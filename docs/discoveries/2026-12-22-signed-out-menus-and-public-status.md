---
title: Signed-out menus, explainer, FAQ, and public status
status: active
date: 2026-12-22
---

# Signed-out menus, explainer, FAQ, and public status

## Goal and constraints

Revamp what signed-out visitors see and how they move through the site: the menus and links on unauthenticated pages, an explanation of what Basement of Stinkology is, a short FAQ or help page, and possibly a public status surface. The site is still a private movie-tracking and movie-night app for a small group of friends, not a public consumer launch, so anything public has to stay small, honest about access, and protective of member data.

Constraints:

- Existing stack stays: Nuxt 3, `@sidebase/nuxt-auth` with `globalAppMiddleware: true` (`nuxt.config.ts:39-42`), Firebase Auth, Prisma/Postgres, Tailwind/DaisyUI.
- Keep changes small, low-maintenance, and reversible. No app store app, public social features, or full marketing site.
- "Public status" is ambiguous. It could mean service uptime, a small aggregate snapshot of the group's movie activity (active event name/year, watched count, hours), or a public event/watchlist view. This discovery treats it as open until Chris picks a meaning.
- Pending work affects this surface: #300 (open, `blocked`, `stage:validate`) already has an unmerged branch `feat/300-make-sign-in-recoverable` that adds Google sign-in and an email-link entry to `/sign-in` and changes sign-up/email internals; #301 (open, `stage:follow-up`) shipped home-screen install; privacy notice PR #306 merged as `5006cb3` on 2026-12-22T16:57Z.

## Signals observed

### Production checks (2026-12-22, read-only `curl`)

- `/` returned `302` to `/api/auth/signin?callbackUrl=%2F`, which returned `302` to `/sign-in?callbackUrl=https%3A%2F%2Fbasementofstinkology.app%2F&error=undefined` (200). A signed-out visitor who opens the site lands on a bare sign-in card with no explanation of what the site is.
- `/events` and `/movies/what-to-watch` returned `302` to the sign-in redirect. There is no public event, watchlist, status, about, FAQ, or help page.
- `/sign-in`, `/sign-up`, and `/install` returned 200. `/manifest.webmanifest` returned 200 with the expected manifest content type from the #301 install release.
- `/privacy` returned 404 at the first check time even though `main` contains `src/pages/privacy.vue` and #306 merged as `5006cb3` at 16:57Z; a later recheck on 2026-12-22 returned 200, confirming deployment lag rather than a missing route.
- Unauthenticated API calls returned 403 for `/api/events/active`, `/api/watch-lists/movies`, and `/api/users/me`. `/api/auth/providers` returned only the `credentials` and `email` providers, and `/sign-in` HTML contained no Google button or email-link entry (matching #300 still being unmerged).

### Signed-out menus and pages

- **No visible signed-out menu.** The navbar and mobile menu trigger render only when a user exists (`src/layouts/default.vue:28`). The signed-in desktop nav carries Watch Lists (editors), What to Watch, Events, Add to Home Screen, and the account dropdown (`src/layouts/default.vue:49-139`); the mobile drawer carries Events, What to Watch, Add to Home Screen, conditional watch lists, email, Profile, Users (admin), and Sign Out (`src/layouts/default.vue:169-233`). When signed out, the drawer markup still renders in the DOM (including `/events` and `/movies/what-to-watch` links at `src/layouts/default.vue:162-234`), but its only opener is inside the hidden navbar, so there is no visible way to open it.
- **The footer has only Privacy** (`src/layouts/default.vue:157-159`). There is no About, FAQ/Help, Status, or Contact link on signed-in or signed-out pages.
- **The signed-out layout calls an auth-only API.** `src/layouts/default.vue:11` awaits `/api/events/active` on every page using the default layout, including `/sign-in`, `/sign-up`, and `/install`, even when there is no session. The endpoint returns 403 unauthenticated (production check above; `src/server/middleware/auth.ts:14-19`).
- **Signed-out pages are just auth cards.** `/sign-in` offers email/password and links Sign Up, Reset Password, and Add to Home Screen (`src/pages/sign-in.vue:43-51`, `:75-99`). `/sign-up` links Sign In and Reset Password (`src/pages/sign-up.vue:102-110`). `/sign-in-with-email`, `/email-verified`, and `/password-reset`/`/password-update` use the same card shell. None explains the site, who can join, or what happens after sign-up.
- **`/install` is public but isolated.** It declares `auth: false` (`src/pages/install.vue:6-8`) and explains device install steps (`src/pages/install.vue:25-62`, `:90-150`). When signed out and not installed, it shows no sign-in, about, or help link; `Go to the app` appears only in the already-installed branch (`src/pages/install.vue:100-108`). The Cypress suite expects a mobile `nav-install-mobile` link to exist without auth (`cypress/e2e/install.cy.ts:589-596`) and a sign-in install link (`cypress/e2e/install.cy.ts:581-587`).
- **Privacy already models a public page shell.** `src/pages/privacy.vue:2-5` sets `auth: false` and `layout: false`; its own header has the brand link and a `Sign in` link (`:21-30`) and its footer links Home and Privacy (`:174-178`). That route is now live on `main` and returned 200 on a later production recheck on 2026-12-22.
- **No explainer or help content exists.** There are 33 `.vue` files under `src/pages`; top-level routes are index, install, privacy, email-verified, sign-in, sign-up, sign-in-with-email, password-reset, password-update plus app/admin pages. No `/about`, `/faq`, `/help`, or `/status` route exists. The prior discovery's candidate 5 (Help/FAQ) was written but left unselected (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:155-165`, `:224-226`); the home-hub plan explicitly excluded it (`docs/plans/2026-12-21-home-event-hub.md:31`, `:120`).

### Access and privacy signals

- **Sign-up is open to anyone, without an invite.** `POST /api/auth/sign-up` calls Firebase `createUserWithEmailAndPassword` and sends a verification email with no invite or allowlist check (`src/server/api/auth/sign-up.post.ts:14-25`; page calls it at `src/pages/sign-up.vue:45-59`).
- **A self-created account can get a session and read data, and unguarded mutation routes exist.** The credentials provider upserts a Prisma user using Firebase's `emailVerified` value and returns the user even when `emailVerified` is false (`src/server/api/auth/[...].ts:64-82`). New Prisma users default to `VIEWER` (`prisma/schema.prisma:27`). Server middleware rejects unauthenticated `/api` requests but for GET only checks `RoleLevel >= VIEWER`, not email verification (`src/server/middleware/auth.ts:14-19`, `:38-43`); POSTs require `EDITOR` plus a verified email (`:29-36`). PATCH and DELETE requests have no role or verification branch at all, only the session check (`:14-19`); handlers such as `src/server/api/movie-viewings/[id].patch.ts:4-16` and `src/server/api/movie-viewings/[id].delete.ts:3-11` update or delete any `MovieViewing` by id with no role or ownership check. So by code inspection a self-signed-up account can sign in, GET event/watch-list data, and call uncovered PATCH/DELETE mutation routes; POST writes are rejected unless the user is a verified `EDITOR`. This was not exercised against production. The prior discovery already documented this PATCH/DELETE gap at `docs/discoveries/2026-12-21-member-access-home-and-discovery.md:146`.
- **Read APIs include member details.** `/api/watch-lists/movies` selects `user: true` for every watch-list row (`src/server/api/watch-lists/movies.get.ts:17-40`) and returns those full user records in `users` (`:50-68`), which includes email and avatar fields from the Prisma `User` model (`prisma/schema.prisma:20-30`). It is not safe to reuse as a public status payload as-is.
- **Invite tooling exists for admins.** Admin users can invite by email and choose a role (`src/pages/admin/users/invite-user.vue:56-102`), and invitation email generation already exists (`src/utils/email.util.ts:23-47`), but the signed-out flow still exposes self-service Sign Up as the apparent path for everyone.
- **Pending #300 changes intersect this flow.** Branch `feat/300-make-sign-in-recoverable` modifies `/sign-in` (Google button, email-link link, error copy), `/sign-in-with-email`, `/password-reset`, sign-up account provisioning, auth providers, email helpers, and Pulumi config; it does not appear to modify `src/layouts/default.vue`. Coordinate copy/layout work with that branch or wait for it to merge to avoid conflicting edits to `/sign-in` and duplicate sign-in work.

### Data already available for a status surface

- `/api/events/active` already returns `{ data: { name, slug, year, isLocked, _count: { movieViewing }, _sum: { runtime } } }` or `{ data: null }` (`src/features/events/active-event-response.ts:1-44`; `src/server/api/events/active.get.ts:4-24`), but the endpoint is auth-gated.
- `/api/events` returns the event archive with watched counts and summed runtime, ordered newest year first (`src/server/api/events/index.get.ts:4-45`), also auth-gated.
- `/api/watch-lists/movies` holds the active event's shared picks with movie metadata and voter records, but as noted includes full user rows.

## Pattern matching

**Product frame:** a small, private friend-group movie watchlist and event archive web app; the signed-out surface should orient invited and returning friends, explain what the site is, and optionally share a small public snapshot without turning into a public consumer product.

Comparables surveyed on 2026-12-22 (live pages, treated as untrusted data; observations are paraphrased with short quotes only):

### Letterboxd — consumer film diary and social catalogue

- URL: https://letterboxd.com/ (accessed 2026-12-22)
- Observed: Signed-out home leads with "Track films you've watched. Save those you want to see. Tell your friends what's good." and a prominent "Get started — it's free!" CTA; explains what members can do ("Letterboxd lets you…"), shows public reviews/lists and a "Just Reviewed" activity section, and links About, Help, Privacy, and Terms in the footer.
- Works well: Clear one-sentence value proposition and immediate primary CTA; footer Help/About/Privacy links are always reachable; public activity gives the page context without requiring an account.
- Gaps here: Target has no public value proposition, no CTA beyond a bare sign-in card, no help/footer links beyond Privacy, and no public activity snapshot.
- Do not copy: Public social graph, public reviews/lists, consumer sign-up funnel, or huge editorial content. Target is a private friend group.
- Differentiation: Target can say plainly that it is a private group's movie club and show only the group's own event/activity snapshot if chosen.

### Flick Me — collaborative watchlist landing page

- URL: https://flick-me.com/collaborative-watchlist-app (accessed 2026-12-22)
- Observed: Hero leads with "The shared watchlist your group actually sticks with" and CTA; four-step "How It Works" ("Create an account", "Make a watchlist", "Invite your group", "Watch & track together"); features for groups; short FAQ answering free/premium, group size, per-person watch status, streaming availability, and mobile app questions ("responsive web app ... without needing to download anything from an app store"); footer has Home, About, Premium, Privacy, Terms, Contact. Says sign up with email or Google.
- Works well: Concrete how-it-works steps and a compact FAQ directly on the landing page; sign-in method is stated up front; mobile/no-install answer sets expectations.
- Gaps here: Target has no how-it-works steps, no FAQ, no About/Contact footer links, and does not explain sign-in or mobile/install before sending people into auth forms.
- Do not copy: Premium tiers, streaming-service catalogues, voice search, reviews/ratings, or public account creation as a growth funnel. Those do not fit a private group.
- Differentiation: Target can explain its own event-based ritual in a few lines ("add picks, vote on the shared list, log what we watched at each event") instead of generic watchlist marketing.

### Pickaru — movie-night picker with public demo

- URL: https://pickaru.com/movies (accessed 2026-12-22)
- Observed: Public landing immediately offers a no-account swipe demo and "Join with a code"; "How it works" has four short steps; FAQ answers "What is pickaru movies?", solo/date/group use, whether it is free and whether anything must be installed; footer links How it works, Guides, About, Contact, Privacy, Terms. Sign-in lives behind `/login?next=...`.
- Works well: Answers "what is this and what do I do?" above the fold; join-by-code/link lowers friction; FAQ answers concrete newcomer questions in plain language; no-install is stated.
- Gaps here: Target's signed-out `/` does not describe the product at all; there is no code/invite explanation; no FAQ or help links; no shared public preview.
- Do not copy: Swipe decks, dice tiebreaks, mood decks, or a public catalogue. Target is asynchronous watch-list selection with persistent event history.
- Differentiation: Target can show the current event's identity/stats (if public status is chosen) and explain persistent events and watch lists rather than a live swipe session.

### Seerr — private media-server request manager landing

- URL: https://overseerr.dev/ (301 to https://seerr.dev/, accessed 2026-12-22)
- Observed: Public site explains "Seerr is a free, open-source request management and media discovery tool that works seamlessly with Jellyfin, Plex, or Emby"; feature sections, "Mobile-Friendly Experience" explicitly says adding it to your home screen makes it a near-native app; FAQ answers what it is, migration, languages, databases, servers; footer links docs/community; actual app sign-in stays in each self-hosted instance.
- Works well: For a private/self-hosted tool, the public page explains the product and setup while the real app stays login-gated; includes an explicit Add to Home Screen note; FAQ is short and concrete.
- Gaps here: Target's public surface is only `/install` and `/privacy`; there is no "what is this private instance" front door, and `/install` does not link back to sign-in or explain the app.
- Do not copy: Broad product marketing, contributor/community sections, or a docs portal for a single friend group's instance.
- Differentiation: Target needs one small private-instance front door, not a marketing site or multi-product docs.

### Jellyfin — self-hosted media system with separate public/status surfaces

- URL: https://jellyfin.org/ (accessed 2026-12-22)
- Observed: Public marketing/docs home answers "What is Jellyfin?" with a short description and feature grid, offers "See it in Action" demo screenshots, getting-started links, and a footer with Docs, Feature Requests, Contribute, and a "Status" link (`status.jellyfin.org`) plus Contact.
- Works well: Clearly separates "what this is" explanation from the app itself; footer includes an explicit Status link; a public demo/preview gives context.
- Gaps here: Target has no "what is this" page and no status concept; "Status" here is service uptime, not group movie activity.
- Do not copy: Full docs hierarchy, client matrix, community/contribution sections, or uptime infrastructure before it is needed.
- Differentiation: If status is wanted, target can start with either a simple external uptime link or one sanitized aggregate snapshot, not a whole monitoring/status stack.

### Synthesis

- **Table stakes observed:** one-sentence explanation of what the product is and who it is for; an obvious primary action; a short "how it works" or FAQ; persistent About/Help/Privacy/Contact links; an explicit mobile/install answer; a clear boundary between public explanation and signed-in app data.
- **Gaps here:** signed-out visitors see a bare sign-in card with no explanation or menu; footer has only Privacy; auth pages do not cross-link to About/FAQ/Help; `/install` is disconnected; no public status or activity context; open self-service sign-up contradicts the private-group framing; signed-out layout calls an auth-only API and still contains auth-only nav links in its DOM.
- **Non-examples:** consumer social graphs and public review feeds (Letterboxd), premium/streaming/voice features and public account growth (Flick Me), swipe decks or public catalogues (Pickaru), full product/docs/community marketing sites (Seerr, Jellyfin), and uptime status machinery unless "status" means uptime.
- **Differentiation:** Basement of Stinkology can be a deliberately small "private movie club" front door: explain the group tradition, show how to sign in or request an invite, link to install/FAQ/privacy, and optionally show a tiny aggregate snapshot of the active event rather than public member data.

## Candidates

### 1. Give signed-out pages a public shell and explainer landing

- **Outcome:** A signed-out visitor who opens `/` understands what Basement of Stinkology is, that it is a private group movie club, and what to do next (sign in, add to home screen, read the FAQ, or request access). All signed-out surfaces (landing/about, sign-in, sign-up, password reset/update, sign-in-with-email, email-verified, install, privacy, and FAQ if built) share a small public header and footer with consistent links; the signed-in app keeps its current nav. Signed-out pages stop rendering auth-only drawer links and stop requesting `/api/events/active`.
- **Evidence:** Production `/` chain to `/sign-in` (2026-12-22); navbar gated on `user` (`src/layouts/default.vue:28`) and footer only Privacy (`:157-159`); auth cards only link sign-up/reset/install (`src/pages/sign-in.vue:75-99`); `/install` has no back/sign-in/about link (`src/pages/install.vue:90-150`); `privacy.vue` already has a standalone header/footer pattern (`src/pages/privacy.vue:2-5`, `:21-30`, `:174-178`); layout unconditionally fetches auth-only active event (`src/layouts/default.vue:11`, `src/server/middleware/auth.ts:14-19`). Comparables: Letterboxd and Flick Me lead with value proposition + CTA; Pickaru/Seerr/Jellyfin put "what is this" before auth.
- **Impact:** High. This is the core of the request (signed-out menus and flow) and fixes the first impression for invited friends and returning members.
- **Confidence:** High that the current signed-out experience lacks a menu/explainer and makes a failing API call; medium on whether `/` or a separate `/about` should host the explanation. Uncalibrated.
- **Effort:** Small to medium. Add a public layout/header/footer and a static landing/explainer page; make `/` render it when signed out (or add `/about` and link from sign-in); split/guard the default layout's active-event fetch; update/extend Cypress tests (`cypress/e2e/install.cy.ts:581-596`, `cypress/e2e/auth.cy.ts`).
- **Risk:** Low to medium. Route-meta changes could affect auth redirects/callback URLs; tests assume `nav-install-mobile` exists without auth; #300 edits sign-in pages and active session state, so coordinate or rebase after it merges.
- **Reversibility:** High. Presentation and routing; the current sign-in flow and `/install` stay intact.
- **Unknowns:** Should `/` itself be public and branch on session, or should `/about` be a separate route linked from sign-in? Should the header include Status before candidate 4 is decided? How much of the landing should be visual vs text? Should signed-in users be redirected away from `/about`? What happens to `/install` links in the signed-in nav?
- **What would change the ranking:** If Chris wants `/` to remain a hard redirect to sign-in and only wants a small FAQ link on the sign-in card, this shrinks and candidate 2 leads. If #300 is merged first, the auth-page portion can build directly on its new sign-in UI.

### 2. Add one short Help/FAQ page linked from public and signed-in surfaces

- **Outcome:** One plain-language page (for example `/faq` or `/help`, with anchored sections) answers the questions members actually ask: what this site is, how to get an account/invite, how to sign in (password, email link, Google once #300 ships), how to add the site to a phone home screen, who can add movies or vote, what events/watch lists/watched logs mean, and how privacy/contact works. It is linked from the public header/footer, sign-in, sign-up, install, and the signed-in menu/footer.
- **Evidence:** No FAQ/help route exists (33 page files under `src/pages`; top-level list has none). Prior discovery candidate 5 was deferred (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:155-165`, `:224-226`; `docs/plans/2026-12-21-home-event-hub.md:31`, `:196`). Comparables Flick Me and Pickaru keep a short FAQ on the landing page; Letterboxd links Help/About; Jellyfin/Seerr link docs. Existing docs cover sign-in recovery (`docs/specs/2026-12-21-make-sign-in-recoverable.md`) and install (`GLOSSARY.md`, `src/pages/install.vue`), so copy can stay consistent with real behavior.
- **Impact:** Medium-high. Directly requested and reduces repeated questions; works best alongside candidate 1.
- **Confidence:** High that the gap exists; uncalibrated on exact questions the group asks now.
- **Effort:** Small. One static route and links from existing pages; no backend or data model.
- **Risk:** Low. Main risk is stale instructions if copy ships before #300, role policy, or access rules settle; keep answers short and link to the live install page/privacy notice.
- **Reversibility:** High. Static content and links.
- **Unknowns:** Route and title (`/faq` vs `/help` vs inline on `/about`); whether to include screenshots or just steps; who maintains copy; whether to document viewer/editor rules per #197/#229 before a policy decision; whether a contact email/request path is wanted.
- **What would change the ranking:** If candidate 1's landing already includes the four or five essential answers, the separate FAQ can shrink to a link or merge into candidate 1 and drop below it. If friends keep asking "how do I get in?" or "why can't I add?", it moves up and should ship with candidate 1.

### 3. Make the private-group access path explicit (invite/request vs open self-service sign-up)

- **Outcome:** The signed-out flow stops implying the site is open to the world, and the group makes an intentional choice: either keep self-service sign-up but state clearly what new accounts can see/do, or make sign-up invite/request based (disable public self-service sign-up or guard it, explain "accounts are invite-only", offer a simple "request an invite" contact path, and keep admin invites working). Either branch updates the sign-in/sign-up copy and ensures public status/landing surfaces never expose member emails or private lists. If self-service stays open, fix the uncovered PATCH/DELETE mutation routes (role/verified checks and ownership rules at middleware or route level, with tests) before advertising a public landing/status.
- **Evidence:** `src/pages/sign-up.vue:45-59` and `src/server/api/auth/sign-up.post.ts:14-25` allow any email to create an account with no invite check; Prisma defaults new users to `VIEWER` (`prisma/schema.prisma:27`); credentials sign-in returns even unverified users (`src/server/api/auth/[...].ts:64-82`); GET APIs allow any authenticated `VIEWER` without checking verification (`src/server/middleware/auth.ts:38-43`); `/api/watch-lists/movies` returns full user records including email/avatar (`src/server/api/watch-lists/movies.get.ts:38`, `:50-68`). The middleware has no role or verification checks for PATCH/DELETE beyond the session check (`src/server/middleware/auth.ts:14-19`), and handlers such as `src/server/api/movie-viewings/[id].patch.ts:4-16` and `src/server/api/movie-viewings/[id].delete.ts:3-11` update or delete any `MovieViewing` by id; prior discovery `docs/discoveries/2026-12-21-member-access-home-and-discovery.md:146` already recorded this gap. Admin invite UI and email helper already exist (`src/pages/admin/users/invite-user.vue:56-102`, `src/utils/email.util.ts:23-47`). User: "still just for my group of friends." Comparables: Pickaru joins by code and Stream Squad (prior discovery) joins by link; Flick Me/Letterboxd are public consumer signups, not private groups.
- **Impact:** High for privacy and access fit with a friends-only app; medium for the signed-out flow itself. If self-service stays open, the unguarded PATCH/DELETE routes make this security-relevant as well as a copy/flow issue.
- **Confidence:** High that open sign-up exists, unverified VIEWERs can GET data, and PATCH/DELETE routes lack role/verified checks by code inspection; medium on whether open sign-up is unintentional or acceptable; uncalibrated. Production account state and actual new-account behavior were not tested.
- **Effort:** Small for copy-only clarification; medium for invite-only gating or a request-access path (auth middleware/sign-up route checks, sign-up page copy, admin invite flow, tests). If self-service remains open or before any public landing/status, schedule the PATCH/DELETE hardening either inside this candidate or by promoting prior discovery candidate 4's authorization fix; #300's branch already changes sign-up provisioning and email internals, so coordinate to avoid merge churn.
- **Risk:** Medium to high. Locking sign-up without a clear request/invite path could block a friend; changing sign-up/auth behavior could affect existing accounts and #300; adding an allowlist or invite token needs a maintenance path for admins. Leaving it open exposes member data and unguarded PATCH/DELETE mutation routes until hardened.
- **Reversibility:** High for copy-only or an allowlist/feature flag; medium if existing accounts or invite tokens need migration; route.middleware hardening is straightforward to roll back but is a security fix that should not wait on the landing page.
- **Unknowns:** Was open self-sign-up intentional? How did current members get accounts (admin invite or self-sign-up)? Is open read access acceptable? Who receives invite/access requests (Chris's email vs a form)? Which mechanism: disable sign-up entirely, email allowlist, invite code/link, or admin approval? Should unverified accounts be blocked from GETs? Should PATCH/DELETE hardening live in this candidate or prior candidate 4, and which specific routes/ownership rules are required? How does this relate to prior discovery candidate 4 / #197 viewer policy (read-only UI vs widening permissions)?
- **What would change the ranking:** If open sign-up was accidental, or an authorization test confirms unverified accounts can call PATCH/DELETE mutation routes, this moves to #1 or #2 and its endpoint-hardening part should land before any public landing/status. If open self-service is intentional and mutation hardening is already scheduled through prior candidate 4, it shrinks to a short explanation and falls below candidates 1 and 2. If #300 merges first, check its sign-up changes and build on them.

### 4. Clarify "public status" and ship one small, sanitized status surface

- **Outcome:** Chris picks what public status means. If it means **service uptime**, link to an existing/external status page or add a simple static "site is up" link without new monitoring infrastructure. If it means **group activity**, add one public endpoint with an explicit allowlist of aggregate fields (for example active event name/year, watched movie count, hours watched, and optionally top-level last-updated time) and render it on the public landing/status page with no emails, avatars, user ids, or per-person lists. If it means **public picks/archive**, treat that as a larger opt-in project with explicit group consent, field selection, and tests that no user records leak.
- **Evidence:** Active event endpoint already returns event name/slug/year/isLocked and watched count/runtime sum (`src/features/events/active-event-response.ts:1-44`) but is auth-gated (`src/server/middleware/auth.ts:14-19`); production `/api/events/active` 403 unauthenticated. Event list likewise returns counts/runtime (`src/server/api/events/index.get.ts:4-45`). Watch-list API includes `user: true` full user rows (`src/server/api/watch-lists/movies.get.ts:38`, `:50-68`), so it cannot be reused for public status without a new projection. Layout already fetches active event on signed-out pages and gets 403 (`src/layouts/default.vue:11`). Comparables: Letterboxd exposes public activity/reviews; Jellyfin footer links a separate uptime Status page (`status.jellyfin.org`); Pickaru/Flick Me/Seerr show no group-instance activity publicly. User: "we could have public status, or something."
- **Impact:** Medium and conditional. Nice context for a landing page, but not required to explain the site or fix the signed-out flow.
- **Confidence:** High on available data and auth/CORS constraints; low on what Chris means by "public status"; uncalibrated.
- **Effort:** Small for an aggregate endpoint + a small card/status section if the group picks fields; medium if public picks/archive, opt-in controls, caching, or uptime monitoring is wanted.
- **Risk:** Medium. New public endpoints are permanent surfaces and can leak PII (emails/avatars in watch-list data), reveal group activity without consent, or be confused with uptime status; caching/abuse is low but needs sane response handling; public pages could be indexed unless noindex is chosen.
- **Reversibility:** High for an aggregate-only card behind a simple route; medium if public picks/archive get cached or linked externally.
- **Unknowns:** Which meaning of "public status"? Public activity or uptime? What fields are acceptable to expose (event name, year, counts, hours, movie titles, picks, member count)? Should the group opt in per event? Should it be visible to signed-out visitors only or linked anywhere? Should search engines index it? Should it show a stale/no-active-event state? Does "public status" need a separate `/status` route or just a section on the landing page?
- **What would change the ranking:** If status means uptime, it becomes a tiny footer/landing link and folds into candidate 1. If Chris wants a public activity snapshot, it pairs naturally with candidate 1 but should wait for candidate 3's access/privacy decision and stay aggregate-only; public picks/archive could be its own larger candidate. If the group is not comfortable with any public data, drop it.

## Ranking

1. **Give signed-out pages a public shell and explainer landing.** Directly answers the requested signed-out menus/flow and "explanation of what the site is"; high impact on first impression, low data risk, highly reversible. It also fixes the signed-out layout's 403 active-event fetch and auth-only drawer markup.
2. **Add one short Help/FAQ page.** Small, cheap, explicitly requested, and pairs with candidate 1. Keep it factual and link to existing install/sign-in/privacy surfaces so it does not go stale while #300 and access policy settle.
3. **Make the private-group access path explicit (invite/request vs open self-service sign-up).** High impact for keeping the app friends-only and protecting member data: by code inspection open self-service grants read access and leaves uncovered PATCH/DELETE mutation routes reachable from any session, so this is a prerequisite before advertising any public landing/status. Requires a human policy choice, coordination with #300, and either including mutation hardening here or promoting prior discovery candidate 4's PATCH/DELETE fix; moves to #1-#2 if open sign-up was accidental or the mutation gap is confirmed in testing.
4. **Clarify and ship a small public status surface.** Tentative in the request, ambiguous in meaning, and carries the most privacy/API risk; aggregate-only is small if it follows a clear decision about what "public" and "status" mean.

What would change the order:

- If open sign-up was unintended, or an authorization test confirms unverified accounts can call PATCH/DELETE mutation routes, candidate 3 moves to #1 or #2 and its endpoint-hardening part should land before any public landing/status.
- If #300 merges before this work begins, candidate 1's auth-page changes should be rebased on it; candidate 2 remains independent.
- If "public status" means uptime, candidate 4 shrinks to a footer/landing link and folds into candidate 1.
- If the landing page already carries the essential FAQ answers, candidate 2 shrinks or merges into candidate 1.
- If Chris wants a totally private site still (no public description at all), candidate 1's landing can be a small sign-in-page explainer and candidate 4 should be dropped.

## Duplicates and already-solved work

- Prior discovery `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 5 (Help/FAQ) was unselected and remains open. This discovery continues that idea in the signed-out flow context; do not create two FAQ tickets.
- Prior discovery candidate 1 (sign-in recoverability) is tracked by #300 and its branch `feat/300-make-sign-in-recoverable`; this discovery must not re-implement Google/email-link sign-in or edit the new sign-in providers in parallel. Link/coordinate with #300 for sign-in copy and links.
- Prior discovery candidate 4 (viewer role policy mismatch and mutation authorization) is related but distinct: it covers what signed-in viewers may do and the uncovered PATCH/DELETE routes (`docs/discoveries/2026-12-21-member-access-home-and-discovery.md:146`); candidate 3 here covers who can create an account and what signed-out Sign Up means. Their PATCH/DELETE security part must be scheduled with one of them, not dropped: either harden the routes inside candidate 3 before exposing a public landing/status or promote prior candidate 4's authorization fix alongside it. Avoid merging the viewer-policy decision into candidate 3 without a human call.
- #301 (installability) is already shipped; `src/pages/install.vue`, `src/public/manifest.webmanifest`, icons, and installed-mode helpers exist, and production manifest returns 200. No need to rebuild install; just link it into the public shell/FAQ. Its issue is open at `stage:follow-up` only for production follow-up.
- #304 (home event hub) and #305 (mobile stats fix) shipped on `main`; the signed-in home hub already exists. Do not redesign the signed-in home as part of candidate 1; only add the signed-out branch/shell.
- Privacy notice PR #306 merged on `main` as `5006cb3` (2026-12-22); `src/pages/privacy.vue` provides an existing public header/footer pattern. Production `/privacy` was 404 at the first observation and 200 on a later recheck the same day, confirming deploy lag.
- #193 (Google sign-in) is covered by pending #300 work; not a separate candidate.
- #229 Bug Bash and linked E2E issues, #257 stale sorting issue, #204/#202/#201/#212/#210/#205, and #293/#294 game tracking are unrelated or already handled; no duplicate tickets should be created for them.

## Alternatives and non-goals

- **Full public marketing site or docs/help center.** One landing/explainer and one short FAQ page cover the ask; Seerr/Jellyfin/Letterboxd scale far beyond a friend group.
- **Public social features** (profiles, reviews, follows, ratings, comments, leaderboards) or public member directories. They break the private-group constraint and risk exposing emails/avatars; Letterboxd/Flick Me are non-examples here.
- **Real-time swipe decks, mood catalogs, streaming availability, voice search, notifications.** Pickaru/Flick Me/Stream Squad patterns do not match this group's asynchronous watch-list and event archive.
- **Native app store app or domain move.** Installability already shipped under #301; `basementofstinkology.app` is the canonical domain.
- **Replacing auth or adding Apple sign-in.** #300 handles Google/email-link sign-in; Apple is deferred unless Chris asks.
- **Rebuilding the signed-in nav/home or full visual redesign.** Keep changes scoped to public/signed-out surfaces plus small links from signed-in places.
- **Full uptime monitoring stack.** If "public status" means uptime, start with an existing/external status link; Jellyfin's footer link is a lighter pattern than building monitoring.
- **Admin request queue or ticketing system for invites.** Start with the simplest access mechanism (copy-only explanation, admin invite, or a contact/mailto request) unless the group wants a real approval flow.
- **Exposing watch-list/member records via public APIs.** Any public endpoint must project only explicit aggregate/curated fields; never reuse the watch-list API's `user: true` payload.

## Assumptions and open questions

- **Assumption:** "Still just for my group of friends" means public surfaces should not expose member emails, avatars, user ids, per-person watch lists, or private event details without an explicit choice. Validation: confirm with Chris what can appear on a public landing/status.
- **Assumption:** "Public status, or something" is tentative and may mean service uptime or a small group activity snapshot. Validation: Chris picks the meaning and fields in candidate 4.
- **Assumption:** No new Slack thread was supplied for this 2026-12-22 request; the 2026-12-21 thread quotes from the prior discovery remain the only thread evidence. Validation: confirm if there are new messages or access requests.
- **Assumption:** The existing `/sign-in` flow remains the primary entry for returning members, and the public landing can link to it without changing callback behavior. Validation: test redirects after #300 merges.
- **Open:** Should signed-out `/` be the public explainer (and signed-in `/` remain the event hub), or should there be a separate `/about`/`/welcome` route? How does @sidebase/nuxt-auth handle `auth: false` on `/` with a session present?
- **Open:** Is open self-sign-up intentional? How did current members get accounts? Should new accounts require an invite, admin approval, email allowlist, or stay open? What should the "request access" path be (mailto Chris, a form, or admin invite only)? Should uncovered PATCH/DELETE hardening ride with candidate 3 or prior discovery candidate 4, and when?
- **Open:** What exactly should the FAQ say about who can add/vote while prior discovery candidate 4 / #197 / #229 viewer policy is unresolved? Keep it high-level until that decision is made.
- **Open:** What does "public status" mean, which fields are allowed, should the group opt in per event, should it be indexable, and does it need a separate `/status` route?
- **Open:** Who maintains FAQ/landing copy after ship, and should the page use screenshots or text only?
- **Open:** Should `/install` remain reachable from the signed-in nav and also from the public header/footer, and should existing tests be updated to the new public menu?
- **Open:** #306's `/privacy` route was 404 at first check and 200 on recheck; no further deploy concern unless it regresses.
- **Tracker note:** `docs/agents/issue-tracker.md` exists; `gh` was authenticated. Open issues and PRs were read on 2026-12-22 including #193, #229, #257, #300, #301, #306. Selected candidates 1 and 2 were created as #307 and #308 with no labels; candidates 3 and 4 remain unselected.

## Selection

Selected on 2026-12-22: candidates 1 and 2.

1. Candidate 1, Give signed-out pages a public shell and explainer landing: [issue #307](https://github.com/dierkens-dev/basement-of-stinkology/issues/307)
2. Candidate 2, Add one short Help/FAQ page linked from public and signed-in surfaces: [issue #308](https://github.com/dierkens-dev/basement-of-stinkology/issues/308)

Candidates 3 and 4 remain unselected. Nothing moves into planning until a human pulls one of the tickets.
