---
title: Member access, home page, and app discovery
status: active
date: 2026-12-21
---

# Member access, home page, and app discovery

## Goal and constraints

Make the Basement of Stinkology web app easy for the small friend group to find, sign in to, and use to add and pick movies, with less manual nudging from Chris. The request covers a home page and app flow revamp, fixing discovery (finding the app/site and finding movies to add), help docs such as how to add to the home screen, how to sign in, and FAQs, plus the sign-in and veto ideas raised earlier in the same thread.

Context from the Slack thread pasted by Chris on 2026-12-21 (no permalink supplied):

- Bryan Vogt: "My spologies, I'm currently on a boat for the next week. How do I access?"
- Dave Opfer: "I've just been stupid busy. I'll make a note to look at it this week." Later: "Okay, I figured out how to login again and made votes on what I know, I'll have to look up some other movies to determine interest level."
- Andy Cotton: "I have vague recollections of some conversation on this topic... months ago?" "I usually have trouble finding the app/site unless I've had it open in a chrome tab the whole time." He also wants a "don't watch this until I show up" vote and expects few people to vote on his additions.
- Christopher Dierkens: "can I add sign in with Google/Apple pretty easily" and "If I have a request, it would be a rarely used veto button... not mean it couldn't be watched, but maybe not with said veto-er."

Constraints:

- Private friend group, not a public consumer product. Existing stack is Nuxt 3, `@sidebase/nuxt-auth`, Firebase Auth, Prisma/Postgres, Tailwind/DaisyUI.
- Roles already exist: `VIEWER`, `EDITOR`, `ADMIN` (`prisma/schema.prisma:14-18`), default `VIEWER` (`prisma/schema.prisma:27`).
- Keep the work small, low-maintenance, and reversible. No app store release is required.
- Before bootstrap on 2026-12-21 the repo had no `AGENTS.md`, no `docs/` directory, and no `docs/agents/issue-tracker.md`. The `setup-repo` skill added the tracker config, `AGENTS.md` pointer, release contract, and required labels during this discovery.

## Signals observed

### Thread signals

- Access is the most repeated complaint across all three participants. Bryan asks how to access, Dave reports having to recover how to log in, and Andy loses the site unless it is already open in a Chrome tab.
- Engagement is uneven. Andy expects almost nobody except Dave to vote on movies Andy adds. Dave says he made votes on movies he already knows and has to look up others. Dave's report that he successfully voted means at least one member can currently perform the action; production roles for all three were not inspected.
- The only requested interaction change is a bounded veto or "don't watch without me" signal, not a hard block.

### Repo evidence

- **Home duplicates the events list and has no primary action.** `src/pages/index.vue:6` fetches `/api/events` and `src/pages/index.vue:11-48` renders event cards with watched counts and hours. `src/pages/events/index.vue` renders the same card markup. The only other home content is an Apple Music iframe occupying 450px (`src/pages/index.vue:49-54`). There is no link to the active event's watch list, no "What to Watch" call to action, no add-movie entry point, and no help or install hint.
- **The active event is already available to the layout but not used on home.** `src/layouts/default.vue:8` fetches `/api/events/active`, and `src/server/api/events/active.get.ts` returns the active event's name, slug, and year. The layout only uses it as a label inside an editor-only dropdown (`src/layouts/default.vue:58-68`).
- **Navigation hides the member's own watch list from non-editors.** Desktop nav gates "Watch Lists" on `isEditor(user)` (`src/layouts/default.vue:49-75`). Mobile nav does the same (`src/layouts/default.vue:175-190`). The nav still shows "What to Watch" and "Events" (`src/layouts/default.vue:77-82`, `src/layouts/default.vue:170-173`).
- **Default-role members are blocked from adding even though the UI offers the control.** Global middleware rejects POST `/api` requests unless the user has role `EDITOR` or higher and a verified email (`src/server/middleware/auth.ts:29-36`), and checks GET requires at least `VIEWER` (`src/server/middleware/auth.ts:38-43`). Admin paths have a separate `ADMIN` gate (`src/server/middleware/auth.ts:21-27`). The middleware does not gate PATCH or DELETE requests at all, so mutation routes such as `src/server/api/movie-viewings/[id].patch.ts` and `src/server/api/movie-viewings/[id].delete.ts` have no middleware role or verification check. `src/pages/movies/what-to-watch.vue:186-198` shows the add/vote button for any signed-in user not already on the movie, and the POST goes to `/api/users/me/watch-list` (`src/pages/movies/what-to-watch.vue:28-43`). New accounts default to `VIEWER` (`prisma/schema.prisma:27`), and admins can invite people as `VIEWER` (`src/pages/admin/users/invite-user.vue`, role select). The watch-list page also hides its add/remove controls behind `isEditor(user)` (`src/pages/users/me/watch-list.vue:24-31`, `src/pages/users/me/watch-list.vue:56-74`). So a verified `VIEWER` can browse "What to Watch" but gets a 400 when trying to add a movie, and cannot reach their own list from the nav.
- **The read-only viewer behavior is a documented past decision, not just a bug.** Closed issue #197 "Role based access control for adding movie views and watch list items" (closed 2023-10-28) required checked items: "A user must have a verified email to access the API", "A user must be an editor or above to add", and "Hide UI elements that a user cannot use." Commit `3204edf` added the RBAC middleware, commit `9cebad0` "hide add buttons for viewers", and PR #262 "fix: allow editors to edit" merged 2023-12-05. The What to Watch add/vote control for viewers was added later (PR #282) without matching viewer hiding, which is why the UI and API disagree today.
- **Sign-in only exposes email and password.** `src/pages/sign-in.vue:42-48` submits only the `credentials` provider. The only alternatives shown are Sign Up and Reset Password (`src/pages/sign-in.vue:77-85`). The server already implements a second `"email"` provider using `signInWithEmailLink` (`src/server/api/auth/[...].ts:92-141`), and `src/pages/sign-in-with-email.vue:35` calls `signIn("email")`, using the route's `fullPath` as the link. There is no Google provider in `src/server/api/auth/[...].ts:34-142`. Open issue #193 "Sign in with google" has been open since 2023-10-27.
- **The invitation email-link chain is only partly verified.** `sendEmailInvitation` generates a Firebase Admin sign-in link with `handleCodeInApp: false` and replaces only `url.host`, keeping the Firebase-generated action path (`src/utils/email.util.ts:23-46`). The repo serves `/users/profile/action` (`src/server/routes/users/profile/action.get.ts:18-27`), which redirects `mode=signIn` to `/sign-in-with-email`, but no `/__/auth/action` route or rewrite was found in the repo, and Firebase console action URL/hosting settings were not inspected. Cloud Run wires `BOS_MAILJET_API_KEY` and `BOS_MAILJET_API_SECRET` (`infrastructure/app/compute/web-cloud-run.ts:171-178`); local `.env` has no mail settings. Whether a production invite email actually reaches `/users/profile/action` and completes sign-in is unverified.
- **No installability metadata or help pages.** `src/public` contains only `favicon.ico` and `robots.txt`. `nuxt.config.ts:22-29` has no PWA or manifest module. There is no `manifest.webmanifest`, no `apple-touch-icon`, and no help or FAQ page among the 32 files under `src/pages` (listing checked 2026-12-21). `src/layouts/default.vue` has no Help link.
- **The app is live on a memorable domain, but the mapping is outside the repo.** On 2026-12-21, `https://basementofstinkology.app/` redirected 302 to `/api/auth/signin?callbackUrl=%2F`, `/sign-in` returned 200, and `/api/auth/providers` listed `credentials` and `email`. `/manifest.webmanifest` and `/apple-touch-icon.png` returned 404. `/__/auth/action` returned 404, while `/users/profile/action?mode=signIn&oobCode=test` redirected 302 to `/sign-in-with-email?mode=signIn&oobCode=test`. The Cloud Run domain mapping is commented out in `infrastructure/app/compute/web-cloud-run.ts:216-231`, so how the live domain is mapped is outside the repo. The outbound email sender uses `noreply@basementofstinkology.app` (`src/utils/email.util.ts:16`, `src/utils/email.util.ts:42`).
- **Finding movies to add is limited to a title search modal.** `src/components/movie/AddMovie.vue:8-16` queries `/api/movies/search` from a text field, and `src/components/movie/AddMovie.vue:89-95` renders the search input. Results only render when `data?.results?.length` is truthy (`src/components/movie/AddMovie.vue:97-101`), with no initial suggestions, browse view, or visible empty/error state. The same search pattern is used when logging a watched movie (`src/pages/events/[slug]/log-movie.vue:1-40`). "What to Watch" shows the active event's movies sorted by how many people added them, then rating (`src/server/api/watch-lists/movies.get.ts`).
- **Votes are positive additions only.** A "vote" is a `UserWatchListMovie` row linking a user, a movie, and an event (`prisma/schema.prisma:32-45`). `prisma/schema.prisma` has no veto, hold, or negative-signal model. The movie card shows voter avatars and offers an add button (`src/pages/movies/what-to-watch.vue:159-198`).
- **Event sorting is already fixed in code.** `src/server/api/events/index.get.ts:26` orders events by `year: "desc"`, and PR #292 (branch `hotfix/257-sort-events-desc`, merged 2025-02-10) matches open issue #257 "Show events in descending order on home page." The issue appears stale rather than an unsolved gap.
- **Recent shipped work to avoid duplicating.** PR #282 (merged 2024-01-07) added voting from What to Watch; PR #284 (merged 2024-04-27) added adding a movie from What to Watch; PR #298 (merged 2025-10-06) added the active event concept; PR #299 (merged 2025-10-13) added event-specific watch lists. `gh issue list --state open --limit 200` on 2026-12-21 showed no open issue for PWA/installability, help/FAQ, home page revamp, or veto; closed issue #197 was found separately. The issue tracker file `docs/agents/issue-tracker.md` is missing, so the formal issue scan is recorded as `not_run` and ticket creation needs `setup-repo`.

## Pattern matching

**Product frame:** a private group movie-night watchlist and picker that lets a small friend group add movies, signal interest, avoid hard "no" picks, and keep a history of what they watched at an event.

Comparables audited on 2026-12-21:

### Pickaru (movie night picker)

- URL: https://pickaru.com/movies (accessed 2026-12-21)
- Observed: Landing page puts "Start a watch party" and "Join with a code" above the fold, lets visitors try a 20-film deck with no account, says "Free · No install", explains four steps ("Build your deck", "Bring anyone", "Swipe", "Land on a movie"), and lists a short FAQ plus How it works/Guides links. How it works step 3 lists yes/no/maybe plus one veto; the FAQ says "a veto benches a movie for the night." Joining uses a six-letter code or invite link.
- Works well: The primary action is unmistakable, the steps are explained on the landing page, joining is link/code based, and the veto is explicitly bounded (benched for the night, not banned forever).
- Gaps here: Pickaru is built around ephemeral swipe decks; the target repo has persistent event history, per-person watch lists, and watched logs. Pickaru's no-install copy is clear where the target offers no home-screen path.
- Do not copy: Real-time swipe decks, curated mood decks, or the dice-roll tiebreak. Those do not match an asynchronous small-group watch list.
- Differentiation: The target can keep its event archive ("what did we watch at dudes weekend") and one shared list across a weekend, while using clear step copy and bounded veto language.

### Stream Squad (movie picker for couples and friends)

- URL: https://stream-squad.com/movie-night (accessed 2026-12-21)
- Observed: Hero says "Free. No account or app needed, for you or your friends." Steps are "Pick your streaming services", "Send the link", "Swipe until you match". Up to 8 people, no sign-up, private swipes, FAQ and service-filter pages linked in the footer.
- Works well: The link-first invite lowers access friction, and the page states plainly what friends need (nothing to install, no account) before asking for anything.
- Gaps here: The target requires a persistent account and role model for a recurring private group. Stream Squad's real-time swipe session is not the target's job.
- Do not copy: Streaming-service catalog filtering, real-time swipe matching, leaderboards, or removing accounts entirely for a private group with history.
- Differentiation: The target can offer a shareable invite/entry link and home-screen icon while keeping persistent accounts and event history.

### Flick Me (collaborative watchlist)

- URL: https://flick-me.com/collaborative-watchlist-app (accessed 2026-12-21)
- Observed: Shared watchlists with invite by link or username, per-person watch tracking, activity notifications, streaming availability, and group ratings. Sign up with email or Google account. FAQ says it works as a responsive web app with no app store download and answers mobile, collaborator limit, per-person tracking, streaming, and differentiation questions; privacy is a footer link. Marketing states 500K+ watchlists created.
- Works well: "Sign up with email or Google account" matches the sign-in request directly. The landing page explains the shared-list job, how it works in under a minute, and answers common questions in a short FAQ. Per-person watch tracking avoids spoiling or overwriting what others have seen.
- Gaps here: The target has no Google sign-in, no help/FAQ copy, no install/entry guidance, and no notifications. The target already has per-event watched logging, which Flick Me's shared watchlist does not center.
- Do not copy: Premium tiers, voice search, streaming availability catalogs, group ratings, or notification breadth. Those add maintenance without addressing access friction.
- Differentiation: The target is a small private group with one weekend event at a time, so it can be simpler than Flick Me and explain its own event rules in one page.

### Letterboxd Help Center and FAQ (adjacent, mostly a non-example for group picking)

- URLs: https://support.letterboxd.com/hc/en-us/articles/15179261056143-What-s-the-difference-between-my-lists-and-my-watchlist and https://letterboxd.com/faq/ (accessed 2026-12-21)
- Observed: A task-oriented help center with short answers ("What's the difference between my lists and my watchlist?", "Can I compare my watchlist with another member's?") and a FAQ that points new members to a Welcome page and explains the eye icon and Actions menu. The help article documents the clock icon and watchlist auto-removal on watched/log/review.
- Works well: Help pages are named for the question a member actually asks, and the answer is short and linked from an obvious help area. Onboarding copy explains what each icon does.
- Gaps here: Letterboxd is a personal diary and watchlist, not a shared group picker or event log. The target has no help surfaces at all.
- Do not copy: A full multi-section Help Center, support ticket workflow, or editorial feature set. One short help/FAQ page with anchors is enough for a private group.
- Differentiation: The target can explain its small-group event flow, who can add, how voting works, and how to add to the home screen in one short page rather than a large support site.

### Table stakes and gaps synthesis

- Table stakes observed across comparables: one obvious primary action, low-friction sign-in or join link, a short "how it works" walkthrough, a short task-oriented FAQ, explicit invite/share path, and clear limited semantics for a veto or negative signal. Flick Me and Pickaru both put FAQ and How it works on the public landing page; Stream Squad says "no account or app needed" in the hero.
- Gaps in the target: home is an event list plus playlist iframe, sign-in only offers password credentials despite an implemented email-link provider whose invite action URL is unverified, Google sign-in is unbuilt and tracked in #193, the reader role is intentionally read-only per #197 while What to Watch still shows an add control to viewers, nav hides their list, there is no manifest/icon/install path, and there are no help pages. Movie discovery is limited to searching by title with no initial suggestions or empty-state guidance.
- Non-examples: Stream Squad's accountless ephemeral rooms and Letterboxd's personal-only log do not fit a private group with persistent roles and event history. Pickaru's swipe deck is a different engagement model. None of the comparables justify replacing Firebase auth, adding streaming-service data, or building a full help center.

### External platform guidance

- MDN and web.dev PWA installation docs (https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_Installable, https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Trigger_install_prompt, https://web.dev/articles/customize-install, accessed 2026-12-21): a web app manifest requires `name` or `short_name`, 192px and 512px icons, `start_url`, `display` and/or `display_override`, and `prefer_related_applications` false or absent if present; Chromium fires `beforeinstallprompt` for a custom install button, while iOS Safari has no install prompt API and requires Share > Add to Home Screen. iOS WebKit reads `apple-touch-icon` over manifest icons when both exist.
- Progressivewebapps.com install guidance (https://progressivewebapps.com/installation/install-prompts and https://progressivewebapps.com/fundamentals/installability, accessed 2026-12-21): iOS/iPadOS 26 opens every added site as a home screen web app by default, with "Open as Web App" on; instructions must be shown on demand for iOS/Safari/Firefox because they have no `beforeinstallprompt`. On iOS, the Home Screen web app starts with separate storage, so tell users they may need to sign in once more after installing.
- Firebase Auth docs (https://firebase.google.com/docs/auth/web/google-signin, https://firebase.google.com/docs/auth/web/account-linking, https://firebase.google.com/docs/auth/users, accessed 2026-12-21): Google and Apple providers exist in Firebase Web SDK; same-email accounts from different providers can raise `auth/account-exists-with-different-credential` or require explicit linking, so adding Google without handling conflicts can create duplicate accounts. Use redirect rather than popup on mobile where supported.

## Candidates

### 1. Make sign-in recoverable: expose email-link sign-in, verify invite routing, and add Google

- **Outcome:** Returning members can sign in with Google or an emailed sign-in link without remembering a password. Invited members land on a working sign-in path, and existing password accounts keep working. The email-link and invite flow is tested end to end before relying on it.
- **Evidence:** Sign-in page only submits credentials and links sign-up/reset password (`src/pages/sign-in.vue:42-48`, `src/pages/sign-in.vue:77-85`). Server already has an `"email"` provider using `signInWithEmailLink` (`src/server/api/auth/[...].ts:92-141`) and page `/sign-in-with-email` exists using `signIn("email")` (`src/pages/sign-in-with-email.vue:35`). Invitation emails generate a Firebase sign-in link with `handleCodeInApp: false` and replace only its host (`src/utils/email.util.ts:23-46`); the repo redirects `/users/profile/action` to `/sign-in-with-email` for `mode=signIn` (`src/server/routes/users/profile/action.get.ts:18-27`). Production checks on 2026-12-21: `/api/auth/providers` lists only `credentials` and `email`; `/__/auth/action` returns 404; `/users/profile/action?mode=signIn&oobCode=test` returns 302 to `/sign-in-with-email?mode=signIn&oobCode=test`. Firebase console custom action URL/hosting settings are unverified and could route around the 404. Cloud Run wires Mailjet secrets (`infrastructure/app/compute/web-cloud-run.ts:171-178`); local `.env` has no mail settings. No Google provider exists (`src/server/api/auth/[...].ts:34-142`); open issue #193 "Sign in with google" since 2023-10-27. Open issue #229 links E2E invite issue #237, whose expected flow includes email login, verified email, and role assigned at invitation. Thread: Bryan asks how to access; Dave had to recover login; Andy loses the site. Comparables: Flick Me offers email or Google sign-up; Pickaru and Stream Squad let friends join by link/code.
- **Impact:** High. Access friction is the most repeated complaint in the thread, reported by all three participants.
- **Confidence:** High that the entry points are missing; medium for the end-to-end email-link/invite path and Google wiring; uncalibrated.
- **Effort:** Medium. First verify a real invite email link lands on the right host/path and completes sign-in, fixing action URL, hosting rewrite, template, or Mailjet delivery if needed. Expose an email-link sign-in entry on `/sign-in` (request link, confirmation copy, resend). Add Google OAuth (Firebase console provider, NextAuth/provider wiring, conflict messaging and account linking, callback URL tests). The email-link entry and Google can ship as separate slices.
- **Risk:** Medium. Firebase can surface `account-exists-with-different-credential` or create duplicate users across password, email-link, and Google; production email delivery for magic links is unverified; wrong action URL or host handling can strand invited users or leak sign-in links. Keep the existing credentials provider intact and test invite, reset, and sign-in links with real hosts.
- **Reversibility:** High. Additive sign-in methods.
- **Unknowns:** Firebase project console access and current provider/action-URL/template settings; whether a custom Firebase action URL points at `/users/profile/action`; whether production Mailjet delivery works and the authorized domain is configured; whether accounts should auto-link by email or prompt; whether to include Apple sign-in too (Chris mentioned Google/Apple, thread needs Google/email link now); iOS private relay email behavior if Apple is added.
- **What would change the ranking:** If production invite links already work end to end and members only use those, Google becomes lower priority. If email-link delivery or action routing is broken, fixing that is the first slice before Google. If Google OAuth setup is blocked by console access, email-link plus invite routing moves ahead alone.

### 2. Make the app findable and installable on the home screen

- **Outcome:** A member can add the site to their phone home screen with a real icon and name, see short instructions that match their device, and get back to the app without keeping a Chrome tab open. The existing `https://basementofstinkology.app` link is used directly; a shorter share link or QR code is optional if the group wants one.
- **Evidence:** Production `https://basementofstinkology.app` is live as of 2026-12-21: `/` returns 302 to `/api/auth/signin?callbackUrl=%2F`, `/sign-in` returns 200, and `/api/auth/providers` lists `credentials` and `email`. `/manifest.webmanifest` and `/apple-touch-icon.png` return 404. `src/public` has only `favicon.ico` and `robots.txt`; no manifest, `apple-touch-icon`, or PWA module (`nuxt.config.ts:22-29`); no in-app install instructions. The Pulumi domain mapping is commented out in `infrastructure/app/compute/web-cloud-run.ts:216-231`, so how the live domain is mapped is outside the repo; sender domain is `basementofstinkology.app` (`src/utils/email.util.ts:16`, `src/utils/email.util.ts:42`). Thread: Andy "usually have trouble finding the app/site unless I've had it open in a chrome tab the whole time." Platform docs: iOS requires manual Share > Add to Home Screen guidance and has no install prompt API; Chromium supports `beforeinstallprompt`; iOS Home Screen apps get separate storage and may need one new sign-in.
- **Impact:** High for Andy's specific complaint, medium for the whole group if others bookmark/link save. Small direct fix for a stated blocker.
- **Confidence:** High that the gap exists and that the domain is live; medium on how the live domain is mapped outside the repo; uncalibrated.
- **Effort:** Small for manifest, 192/512/180px icons, theme color, and a small "Add to Home Screen" instruction panel/help link. No domain migration is needed because the production domain is already live. Optional short link/QR is small to medium if wanted. Any change to the external domain mapping carries coordination cost and should be avoided unless necessary.
- **Risk:** Medium-low. Icon creation is needed; iOS installation may force a second sign-in and starts separate storage. The live domain works today; do not alter DNS or Cloud Run mapping without checking who owns the external configuration outside the repo.
- **Reversibility:** High for manifest/instructions. Medium if the external domain mapping is touched.
- **Unknowns:** How `basementofstinkology.app` is mapped to Cloud Run given the commented Pulumi mapping, and who owns that DNS/infrastructure configuration; who can create icons from existing branding; which phones/browsers members use; whether anyone wants a QR code; whether installability should be surfaced only in help or also as a dismissible prompt after first success.
- **What would change the ranking:** The domain is already memorable and live, so a domain move is not a ranking factor. If a simple home-screen icon or copied link solves Andy's problem in practice, this stays a small second slice; if sign-in is blocked server-side and this can ship first, it could lead.

### 3. Turn the home page into an active-event hub with a clear next action

- **Outcome:** A signed-in member lands on the active event and immediately sees what to do: open "What to Watch", add a movie to their list, see their own list, and get to event history. The separate Events page remains the archive. The home page no longer duplicates the events list and does not bury actions below a 450px playlist embed.
- **Evidence:** `src/pages/index.vue:6-54` duplicates the event card from `src/pages/events/index.vue` and ends with an Apple Music iframe; `/api/events/active` already exists (`src/server/api/events/active.get.ts`) and is fetched in the layout (`src/layouts/default.vue:8`). There is no home link to What to Watch or add movie, and the AddMovie modal has no visible empty or error state (`src/components/movie/AddMovie.vue:97-101`). Thread: Andy cannot find the app/site without an open tab; Dave had to look up movies; Chris wants to surface the selection process. Comparables: Pickaru and Flick Me put the primary action and a short how-it-works explanation on the first screen; Letterboxd's help/onboarding explains icon meaning.
- **Impact:** Medium-high. It improves every visit and gives newcomers a starting point. It is less explanatory of the access complaints than candidates 1 and 2.
- **Confidence:** High on repo facts; medium on what layout members will find most useful; uncalibrated.
- **Effort:** Small to medium. Reuse existing APIs and components; make `/` fetch `/api/events/active` and `/api/watch-lists/movies`, add links/CTAs, move event archive emphasis to `/events`, and add simple empty/loading/error copy around movie search. Decide what happens if no active event exists.
- **Risk:** Low. Mostly presentation and routing. Watch mobile card layout and avoid duplicating server data fetching.
- **Reversibility:** High.
- **Unknowns:** Whether the Apple Music playlist should stay on home or move to events; whether home should show the shared What to Watch list inline or just link to it; whether "fix the discovery" meant finding the app/site, finding movies inside the app, or both; behavior when there is no active event; whether search/browse beyond title search is in scope.
- **What would change the ranking:** If members mostly arrive via a direct link and go straight to What to Watch, this drops. If "discovery" mainly means finding movies to add, expand the movie-search/discovery portion and re-rank it higher.

### 4. Resolve the viewer role policy mismatch and mutating-endpoint authorization

- **Outcome:** The app and API agree on who may add or vote. Either keep `VIEWER` read-only per the documented #197 policy and hide/disable unusable controls with clear explanatory copy, or intentionally widen the policy so verified members can add/vote, with route-level checks and updated docs. In either branch, list and explicitly schedule the uncovered PATCH/DELETE authorization endpoints for a routing-level fix or a separate security ticket.
- **Evidence:** Closed issue #197 (closed 2023-10-28) required verified email to access the API, editor or above to add, and "Hide UI elements that a user cannot use"; commit `3204edf` added RBAC middleware, commit `9cebad0` hid add buttons for viewers, and PR #262 (merged 2023-12-05) fixed editor edits. Open issue #229 "Bug Bash" links #251 viewer acceptance "I should only be able modify my profile" and #237 invite acceptance "verified email and role assigned at invitation," reinforcing the read-only viewer policy. Current middleware gates POST only (`src/server/middleware/auth.ts:29-36`) and GET role (`:38-43`), while PATCH/DELETE handlers such as `src/server/api/movie-viewings/[id].patch.ts` and `.delete.ts` have no middleware role or verification check. What to Watch renders the add/vote button for any signed-in user (`src/pages/movies/what-to-watch.vue:186-198`) and posts to `/api/users/me/watch-list` (`src/pages/movies/what-to-watch.vue:28-43`), while new accounts default to `VIEWER` (`prisma/schema.prisma:27`), invites can assign `VIEWER` (`src/pages/admin/users/invite-user.vue`), and watch-list add/remove controls plus nav entry are gated on `isEditor` (`src/pages/users/me/watch-list.vue:24-31`, `src/pages/users/me/watch-list.vue:56-74`, `src/layouts/default.vue:49-75`, `src/layouts/default.vue:175-190`). Thread: Dave reports successful votes, so at least one member can act; Andy expects to add movies and get few votes; production roles for all three are unverified.
- **Impact:** Medium-high but conditional. If any active member is `VIEWER`, the core add action fails and their own list is hidden; if all are editors/admins, this is a contained UI/security cleanup. The PATCH/DELETE gap matters whenever roles are touched.
- **Confidence:** High in the code and policy history; medium in current-user impact; uncalibrated.
- **Effort:** Small if keeping #197's read-only policy (hide What to Watch add/vote for viewers, add explanatory empty state/nav copy, test). Medium if intentionally widening members' permissions (route-level permission for watch-list writes, align nav/controls, tests, audit PATCH/DELETE endpoints and decide separate ticket).
- **Risk:** Medium. Widening POST access could accidentally open event admin writes; relying on global middleware hides PATCH/DELETE gaps; changing #197 reverses a 2023 decision and needs Chris's explicit call. Email verification requirement should stay explicit.
- **Reversibility:** High.
- **Unknowns:** Current production role distribution for Bryan, Dave, Andy, and any other members; whether Chris wants to reverse #197 and #229's "I should only be able modify my profile" expectation and let viewers vote; whether verification should remain required for adding; whether unverified members are meant to be read-only (layout warning says site is readonly until verified); whether PATCH/DELETE endpoint hardening is in scope or a separate security ticket; whether #229 and E2E issues #237/#238/#240/#241/#250/#251 are still current.
- **What would change the ranking:** If a read-only production role query shows active friends are `VIEWER`, this moves up to 1 or 2 and choosing the widen-permissions branch becomes urgent. If all active friends are `EDITOR`/`ADMIN`, this stays lower as a policy/UI cleanup and PATCH/DELETE follow-up.

### 5. Add one short Help/FAQ page with contextual links

- **Outcome:** One plain-language page in the app answers the questions the group actually asked: how to sign in and reset a password, how to add the site to a home screen on iPhone and Android, what a watch-list addition means, who can add movies, and what happens when a movie is watched. Links appear from the nav and sign-in screen.
- **Evidence:** No help or FAQ page exists among the 32 files under `src/pages` (checked 2026-12-21); sign-in only links Sign Up and Reset Password (`src/pages/sign-in.vue:77-85`); nav has no Help entry (`src/layouts/default.vue:47-83`, `src/layouts/default.vue:170-190`). Thread: Bryan asks how to access; Dave fell out of login and had to figure it out; Andy loses the site; Chris asks what is hard. Comparables: Letterboxd's task-named help articles and Welcome page, Pickaru's FAQ and How it works, Flick Me's FAQ.
- **Impact:** Medium. Reduces questions and confusion, and pairs well with install and sign-in fixes, but does not by itself fix broken viewer actions or missing install metadata.
- **Confidence:** High that the gap exists; uncalibrated.
- **Effort:** Small. Static Nuxt route with anchored sections and links from layout and sign-in. Could be written after candidates 1, 2, and 4 settle so the steps match reality.
- **Risk:** Low. Main risk is stale instructions if content ships before the flow changes.
- **Reversibility:** High.
- **Unknowns:** Exact wording of who can add once the role decision is made; whether to include screenshots; whether help is a full page or modal/accordion; who maintains it after launch; whether to include a quick "share this link" copy control.
- **What would change the ranking:** If candidates 1, 2, and 4 ship first and the UI becomes obvious, this can shrink to a small install/sign-in FAQ or drop below deferring. If friends keep asking how to get in, it moves up and should be written alongside candidate 2.

## Ranking

1. **Make sign-in recoverable (expose email link, verify invite routing, add Google).** Directly addresses the complaint reported by Bryan, Dave, and Andy. The provider and page exist, but the invite action-URL chain and production delivery must be verified before calling it small; Google is a separate medium slice with account-conflict risk.
2. **Make the app findable and installable.** Direct fix for Andy's stated problem, which was specific and repeated. The live production domain is already `basementofstinkology.app`; manifest/icon/instructions is a small slice, with iOS separate storage and ownership of the external domain mapping as the remaining caveats.
3. **Turn the home page into an active-event hub.** Makes the signed-in entry point answer "what do I do now" and ties existing active-event and watch-list APIs together. Small to medium effort, no auth dependency.
4. **Resolve the viewer role policy mismatch and mutating-endpoint authorization.** The UI/API disagreement and undocumented PATCH/DELETE gap are real, but the impact depends on production roles and the #197 policy decision; include a read-only role query before planning and schedule endpoint hardening explicitly.
5. **Add one short Help/FAQ page.** Cheap and clearly requested, but best written after the flow above is settled so steps are accurate.

What would change the order:

- If a read-only production role query shows active friends are `VIEWER`, candidate 4 moves up to 1 or 2 and the widen-permissions branch becomes urgent.
- If production invite links already work end to end and members use them reliably, candidate 1's email-link slice shrinks, though Google and the entry point remain useful.
- The app is already live on the memorable `basementofstinkology.app` domain, so a domain move is not a ranking factor; if a shorter share link or QR is wanted, it remains a small optional add-on.
- If "fix the discovery" turns out to mean movie discovery inside the app rather than finding the site, candidate 3 should expand its search/empty-state scope or spawn a separate follow-up, and the pattern-matching focus shifts toward Pickaru/Flick Me browse patterns.
- If the group answers that #197's read-only viewer policy should stay, candidate 4 becomes a small UI-hiding fix plus separate PATCH/DELETE security ticket.

## Duplicates and already-solved work

- Open issue #193 "Sign in with google" (2023-10-27) is the existing tracking issue for the Google half of candidate 1. The email-link entry point and invite action-URL verification have no issue. Do not create a duplicate Google ticket if #193 is promoted; update or link it.
- Closed issue #197 "Role based access control for adding movie views and watch list items" (closed 2023-10-28), commit `3204edf`, commit `9cebad0`, and PR #262 (merged 2023-12-05) document the editor-or-above add policy and hide-unusable-UI requirement. Candidate 4 must cite this history and make the policy choice explicit rather than presenting viewing as a new bug.
- Open issue #229 "Bug Bash" and linked open E2E issues #237 (invited to sign up), #238 (invite existing user), #240/#241 (add movie to watch list), and #250/#251 (editor/viewer) cover candidate 1's invite flow and candidate 4's viewer/editor behavior. #229 records viewer expectation "I should only be able modify my profile" (#251) and invitation expectation "I complete the email login flow, verified email, role assigned at invitation" (#237). These reinforce closed #197's read-only `VIEWER` policy and are acceptance evidence to link or update when promoting candidates 1, 3, and 4 rather than an unrelated backlog.
- Open issue #257 "Show events in descending order on home page" appears solved by `orderBy: { year: "desc" }` in `src/server/api/events/index.get.ts:26` and merged PR #292 (`hotfix/257-sort-events-desc`, merged 2025-02-10). Treat as stale issue cleanup, not a candidate.
- PR #282 (merged 2024-01-07) added voting from What to Watch; PR #284 (merged 2024-04-27) added adding a movie from What to Watch; PR #298 (merged 2025-10-06) added active event logic; PR #299 (merged 2025-10-13) added event-specific watch lists. These are shipped foundations, not new work. PR #282 is also the likely origin of the viewer add/vote control that conflicts with #197's hide-UI requirement.
- Open issues #212 (backdrop refresh), #210 (event slug validation), #204 (API overfetch), #202 (route validation), #205 (hash highlight), #201 (clsx), #227/#225 (infra/CI), and #293/#294 (game tracking) are unrelated to the stated goal and are not candidates here.
- `src/pages/sign-in-with-email.vue` and the `"email"` provider already exist; candidate 1 is about exposing and finishing the entry point and verifying the invite action path, not adding a new backend auth mechanism from scratch.

## Alternatives and non-goals

- **Veto or hold signal (deferred follow-up).** Andy asked for a "don't watch this until I show up" vote, and Chris proposed a rarely used veto that does not block a watch, just means "not with said veto-er." This is a real idea with evidence: `prisma/schema.prisma:32-45` has only positive `UserWatchListMovie` rows, no negative signal; Pickaru, audited at https://pickaru.com/movies on 2026-12-21, benches a vetoed movie for the night with "a veto benches a movie for the night." It is kept out of the top five because it adds a data model and unresolved semantics (per-event vs global, hide vs sort below, visible name or private, "not with this person") and does not explain the access and discovery friction in the thread. It is the first follow-up after candidates 3 and 4 settle.
- **Full matching or swipe deck.** Pickaru (https://pickaru.com/movies) and Stream Squad (https://stream-squad.com/movie-night), both audited 2026-12-21, center real-time swipe matching; the group already has an asynchronous watch-list selection process. Adding swiping would be more surface than the group needs.
- **Streaming availability, notifications, group ratings, voice search.** Flick Me, audited 2026-12-21, treats these as table stakes for public products. They are maintenance-heavy and outside a private weekend playlist app.
- **Replacing Firebase auth or adding many providers at once.** Add Google and email link; Apple can wait unless Chris wants it after testing. Each extra provider adds another conflict/support path (Firebase account-linking docs, accessed 2026-12-21).
- **Rebuilding the whole UI or adding a full help center.** Focused home/nav changes and one static help page cover the ask without a redesign.
- **Native app store apps.** A PWA/home-screen icon plus a shareable link covers the discovery problem with far less maintenance.
- **Separate PATCH/DELETE authorization audit.** The middleware currently gates only POST and GET. Hardening mutation handlers such as `src/server/api/movie-viewings/[id].patch.ts` and `.delete.ts` is a security follow-up that should either ride with candidate 4's permission work or become its own ticket; it is not a discovery feature candidate here.

## Assumptions and open questions

- **Assumption:** The Slack thread excerpt quoted above is the full context available; no permalink was supplied. Validation: read the full thread and check production roles.
- **Assumption:** "Fix the discovery" includes both finding the app/site (home-screen/PWA/link) and finding movies to add (search from home/What to Watch). Validation: confirm with Chris. The discovery file covers both, with candidate 2 focused on finding the site and candidate 3 touching movie-search feedback.
- **Assumption:** Passwordless invitation links are intended to work in production, and Mailjet secrets being wired in `infrastructure/app/compute/web-cloud-run.ts:171-178` is the delivery path. Validation: test an invite email end to end and inspect Firebase console action URL/template settings and the actual generated link. Local `.env` has no mail variables.
- **Open:** How is the live `basementofstinkology.app` domain mapped to the Cloud Run service given the commented Pulumi mapping in `infrastructure/app/compute/web-cloud-run.ts:216-231`, and who owns that DNS/infrastructure configuration? Production HTTPS on 2026-12-21 confirmed the domain serves the app.
- **Open:** How does a production Firebase email action link route? On 2026-12-21, `https://basementofstinkology.app/__/auth/action` returned 404 while `/users/profile/action?mode=signIn&oobCode=test` returned 302 to `/sign-in-with-email?mode=signIn&oobCode=test`. The generated link keeps Firebase's action path while replacing host (`src/utils/email.util.ts:23-46`), the repo only serves `/users/profile/action` (`src/server/routes/users/profile/action.get.ts:18-27`), and no `/__/auth/action` route or rewrite was found. Check whether the Firebase console action handler URL points at `/users/profile/action` and whether email delivery works.
- **Open:** Which devices and browsers do Bryan, Dave, and Andy use? This determines the install instructions shown first.
- **Open:** Is production email delivery for email-link and password-reset messages reliable? Dave had trouble with login, and local `.env` has no visible SMTP/Mailjet config.
- **Open:** Do any active members currently have the `VIEWER` role, and did Chris intend to keep #197/#229's read-only viewer policy ("I should only be able modify my profile") or reverse it to let members add/vote?
- **Open:** Are #229 and open E2E issues #237, #238, #240, #241, #250, #251 still current, and should they be linked or updated when promoting candidates 1, 3, and 4?
- **Open:** Are the PATCH/DELETE authorization gaps in `src/server/api/movie-viewings/[id].patch.ts` and `.delete.ts` in scope for candidate 4 or a separate security ticket?
- **Open:** Should the Apple Music playlist stay on home, move to events, or be removed? No group feedback found in the thread.
- **Open:** Is veto in scope for this round, and if so is it per event or global? It is currently recorded as a deferred follow-up, not a ranked candidate.
- **Tracker note:** `setup-repo` completed on 2026-12-21, adding `docs/agents/issue-tracker.md`, `AGENTS.md`, `docs/agents/release.md`, and the required labels. `gh` was authenticated and open issues, closed issue #197, and PR history with merge dates were read manually on 2026-12-21.

## Selection

Selected on 2026-12-21: top two candidates first.

1. Candidate 1, Make sign-in recoverable: [issue #300](https://github.com/dierkens-dev/basement-of-stinkology/issues/300)
2. Candidate 2, Make the app findable and installable on the home screen: [issue #301](https://github.com/dierkens-dev/basement-of-stinkology/issues/301)

Candidates 3, 4, and 5 remain unselected. Veto/hold remains a deferred follow-up. Nothing moves into planning until a human pulls one of the tickets.
