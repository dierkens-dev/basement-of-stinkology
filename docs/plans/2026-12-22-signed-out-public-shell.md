---
title: Give signed-out pages a public shell and explainer landing
status: active
date: 2026-12-22
---

# Give signed-out pages a public shell and explainer landing

## Ticket

[Issue #307](https://github.com/dierkens-dev/basement-of-stinkology/issues/307): Give signed-out pages a public shell and explainer landing.

- **Problem:** Signed-out visitors land on a bare sign-in card with no visible menu, no explanation of what the site is, and no links to help, install, or privacy beyond a single footer link. The shared layout renders no navbar when signed out, leaves auth-only mobile drawer links in the DOM, and calls an auth-only API on every signed-out page.
- **Intended outcome:** A signed-out visitor who opens `/` understands in plain language that Basement of Stinkology is a private movie club for friends, can sign in, can add the app to a home screen, and can reach the FAQ/help and privacy pages. All signed-out surfaces share a small public header/footer with a consistent, usable mobile menu, while signed-in pages keep their current app nav and home hub. Signed-out pages stop rendering auth-only drawer links and stop requesting `/api/events/active`.
- **Done criteria:** Signed-out `/`, `/sign-in`, `/sign-up`, password reset/update, `/sign-in-with-email`, `/email-verified`, `/install`, and `/privacy` share a public header/footer with accessible mobile navigation; signed-in nav and home hub remain unchanged; signed-out pages make no `/api/events/active` request and render no auth-only drawer links; all public links work; no member emails, avatars, user ids, watch lists, or event details appear on signed-out pages; Cypress coverage is added or updated; `pnpm build` succeeds.
- **Discovery:** `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` candidate 1. Latest challenge round is `pass` with recommendation `proceed` and confidence 87 (`docs/reports/challenge-artifact-discovery-2026-12-22-signed-out-menus-and-public-status-round-2.report.json`). Four inherited missing audits remain recorded in the discovery report (production/staging authorization test of self-sign-up and PATCH/DELETE, public-route-with-session behavior, production account/role state, access/public-status policy decisions). Candidate 1 does not change auth, account permissions, APIs, or public data; the public-route-with-session behavior was checked in the installed `@sidebase/nuxt-auth` 0.6.7 source and is covered by new tests during implementation. After plan challenge round 1 raised the discovery's access-hardening prerequisite, Chris explicitly accepted deferring self-service access and PATCH/DELETE hardening for #307 on 2026-12-22 and keeping it as a linked follow-up; the accepted risk and open audits are recorded in Decisions and Risks and must be rechecked at release approval.

## Scope and non-goals

**In scope:**

- Make `/` accessible signed out with `auth: false`; render the public explainer landing when no session exists and keep the existing active-event home hub when signed in.
- Add a small public header/footer shell for signed-out pages with a desktop menu and accessible mobile menu, shared by `/` (signed out), `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, `/privacy`, and signed-out error pages. The mobile menu closes on link selection and on route changes.
- Header links: brand `/`, Add to Home Screen `/install` (hidden when installed), Privacy `/privacy`, and Sign in `/sign-in`. Footer links: Home `/`, Privacy `/privacy`. Mobile menu shows the same links.
- Landing structure and copy approved in grilling round 1: hero heading, intro, primary Sign in button, secondary Add to Home Screen button (hidden when installed), and three steps (Add picks, See what's next, Keep the log). No event data, member data, or public status appears on the landing.
- Move `/privacy` onto the shared shell, preserving its `auth: false`, head metadata, and article content.
- Stop signed-out pages from requesting `/api/events/active`; stop rendering auth-only drawer links for signed-out visitors.
- Keep signed-in layout, nav, drawer, footer, and home hub behavior unchanged.
- Hide Add to Home Screen links and the landing install button when running in installed mode using the existing `useInstalledMode` composable.
- Add/update Cypress tests for signed-out shell, landing, installed-mode hiding, and regression coverage for signed-in nav/home behavior.

**Non-goals:**

- No Help/FAQ content page and no FAQ link until #308 ships the page. No dead `/faq` or `/help` link.
- No public status surface, uptime link, or `/status` route; candidate 4 is undecided.
- No access policy change, sign-up gating, allowlist, invite-request flow, or PATCH/DELETE authorization changes; candidate 3 and prior candidate 4 remain separate.
- No changes to auth provider wiring, sign-in/email-link/Google functionality, email helpers, or auth page contents; #300 stays independent.
- No public API, data model, migration, persistence, or analytics changes, and no changes to sign-in/sign-out callback redirects or protected-route redirects. Signed-out `/` intentionally stops redirecting to sign-in by rendering the public landing.
- No new dependencies, PWA/manifest changes, domain/DNS changes, native app, share link/QR, full visual redesign, dark mode, or public event/member data.
- No removal of `/install` or `/privacy` and no change to signed-in footer content.

## Behavior and systems model

**Actors:** signed-out visitor, signed-in member (including verified editors/admins and viewers), and a visitor running the app in installed mode.

**Shell selection:** The default layout reads the session through `useAuth()`. When a user exists, it renders the existing signed-in drawer shell, navbar, and footer. When no user exists, it renders the public shell: `PublicHeader`, the page slot, and `PublicFooter`. Shell selection follows the session, not the route. Signed-in members who visit `/install` or `/privacy` see the app nav as they do on other pages; signed-out visitors see the public shell everywhere.

**Public route behavior:**

- **`/`** uses `definePageMeta({ auth: false })`. With no session it renders `PublicLanding`; with a session it renders the existing `HomeHub`. The signed-in hub keeps all current loading, error, retry, no-active-event, preview, and role-gated behavior.
- **Auth pages** (`/sign-in`, `/sign-up`, `/password-reset`, `/password-update`) keep their current `unauthenticatedOnly` meta and card content. Signed-out visitors see them inside the public shell; signed-in visitors still redirect to `/` as before. Callback URLs and the sign-in flow are unchanged.
- **Other public pages** (`/sign-in-with-email`, `/email-verified`, `/install`, `/privacy`) keep their current `auth: false` meta. `/install` and `/privacy` show their existing content inside the public shell. `/privacy` drops `layout: false` and its duplicate header/footer so the shared shell wraps its article.
- **Error pages** render through `src/error.vue` and `NuxtLayout`; signed-out 404/error views therefore get the public shell, while signed-in errors keep the app shell. No error content change is planned beyond shell wrapping and spacing checks.

**Public header and mobile menu:** Desktop header shows the brand link, Add to Home Screen (when not installed), Privacy, and a Sign in button. On smaller viewports, a menu button opens the same links; the menu is keyboard operable, has an accessible label, and closes when a link is selected or the route changes (via a route watcher, not only link clicks). No `/events`, `/movies/what-to-watch`, `/users/me/profile`, or sign-out link renders in the public shell. Existing `data-cy` attributes `nav-install-desktop` and `nav-install-mobile` are preserved on the public install links where applicable so the existing install tests keep covering both shells; new public-shell selectors name the header, mobile menu, privacy link, sign-in link, footer, and landing sections.

**Landing content:** `PublicLanding` renders the approved copy: heading "A private movie club for our friends.", intro "Basement of Stinkology is where we add movies to the group watchlist, see what everyone wants to watch next, and keep a log of what we've watched together.", primary "Sign in" to `/sign-in`, secondary "Add to Home Screen" to `/install` (hidden when installed), and three steps: Add picks, See what's next, Keep the log. The page has no Sign Up call to action, no invite-only claim (open sign-up policy is still undecided), no event/member data, and no public status. Sign Up remains reachable from `/sign-in` as today.

**Session and SSR behavior:** `@sidebase/nuxt-auth` 0.6.7 loads the session during SSR when the state is undefined (`node_modules/@sidebase/nuxt-auth/dist/runtime/plugin.mjs:12-14`) and its global middleware skips auth for `meta.auth === false` (`node_modules/@sidebase/nuxt-auth/dist/runtime/middleware/auth.mjs:8-10`). A public `/` page therefore has the session available for the initial shell choice and does not redirect signed-in users. New direct-load tests verify signed-out `/` renders the landing and signed-in `/` still renders the hub without hydration warnings.

**Data fetching and failure paths:**

- Signed-out `/` makes no `/api/events/active` or `/api/watch-lists/movies` request. The landing is static and does not consume event, watch-list, or member data.
- `src/layouts/default.vue` fetches `/api/events/active` only when a user exists; signed-out pages do not request it and do not render the existing auth-only drawer. The signed-in layout keeps its current active-event label and error tolerance (`activeEvent?.data?.name`).
- If the session is missing or unauthenticated, the public shell and landing render; if the session is present, existing signed-in routing and data fetching apply. If a signed-in hub request fails, the existing hub error and retry states remain.
- In installed mode, Add to Home Screen links and landing install button are hidden after mount by the existing composable; the current pre-hydration behavior from #301 is unchanged.
- No new backend, data, or storage paths are introduced; no migration or rollback of data is required.

## Approach and tradeoffs

**Chosen approach:**

1. Branch the default layout on `user` from `useAuth()`: keep the current signed-in drawer shell under `v-if="user"` and render a new public shell under `v-else`. Put the public header and footer in dedicated components (`src/components/PublicHeader.vue`, `src/components/PublicFooter.vue`) so the signed-in drawer stays untouched and every page using the default layout gets the public shell automatically when signed out.
2. Guard the layout's `/api/events/active` fetch on a signed-in user and leave the signed-in nav/drawer markup and labels intact.
3. Make `/` public with `definePageMeta({ auth: false })`, split the existing home hub into a `HomeHub` component, add a `PublicLanding` component for signed-out visitors, and render one or the other based on the session. Only `HomeHub` performs the existing active-event and preview fetches.
4. Use the existing DaisyUI/Tailwind classes and registered `px-menu` icon. Implement the mobile menu with a native `<details>` disclosure in `PublicHeader` and close it on link click and on route changes (watch `route.fullPath` and reset open state), avoiding new dependencies, shared drawer state, or coupling to the signed-in drawer.
5. Keep auth page files untouched. `/privacy` moves under the default shell by removing `layout: false` and its duplicate header/footer while keeping its prose content and `auth: false` metadata.

**Tradeoffs:**

- Choosing the shell by session means signed-in visitors on `/privacy` see the app nav rather than the privacy page's old standalone header; this matches "signed-in pages keep current app nav" and avoids two competing shells on the same page.
- Split home components add two files and move existing markup, which makes the signed-out `/` truly data-free. Existing home selectors and behavior must stay identical; the existing home Cypress specs protect this move.
- The public shell is intentionally separate from the signed-in drawer rather than reusing it, so auth-only nav links cannot leak into signed-out DOM. This duplicates a few link definitions between shells but keeps the signed-in drawer untouched and simpler.
- Keeping FAQ and status out avoids dead links and respects unselected candidates 3 and 4. The follow-up for #308 is to add the FAQ link to the public shell and signed-in footer/nav as applicable.
- No glossary term or ADR is needed: "installed mode" already exists in `GLOSSARY.md`, and the public shell and `/` branch are routine, reversible presentation and routing choices that follow existing patterns.

## Decisions

**Settled with the human in grilling round 1 on 2026-12-22:**

1. **Root route:** `/` serves the public explainer when signed out and the existing active-event hub when signed in; no separate `/about` route. Reason: the root link directly answers what the site is while preserving the signed-in hub and callback behavior.
2. **Landing structure and copy:** hero heading, intro, primary Sign in, secondary Add to Home Screen (hidden installed), and three steps (Add picks, See what's next, Keep the log); no event/member data or public status; Sign Up stays only on `/sign-in`; no invite-only claim while access policy is undecided. Reason: explains the private club plainly without over-promising or exposing data.
3. **Public menu links:** live links only: brand `/`, Add to Home Screen `/install` (when not installed), Privacy `/privacy`, Sign in `/sign-in`; footer Home and Privacy; mobile menu shows the same; FAQ/Help link is added by #308 when the page exists; no Status link until candidate 4 is decided. Reason: no dead links and matches the approved surface.
4. **Access hardening deferral:** after plan challenge round 1, Chris explicitly accepted deferring self-service access and PATCH/DELETE hardening for #307 on 2026-12-22 and keeping it as a linked follow-up. The discovery candidate 3 access decision and prior discovery candidate 4 authorization work remain open and are not silently dropped. Reason: #307 is informational and does not change accounts, permissions, APIs, or data; the gaps pre-exist and the follow-up keeps tracking them. Release approval must recheck this acceptance.

**Recorded by the agent (routine, reversible design choices):**

5. **Shell component split:** `PublicHeader.vue` and `PublicFooter.vue` render the signed-out shell from `default.vue`; signed-in drawer markup stays in place. Reason: isolates public navigation from auth-only drawer links and keeps the signed-in shell unchanged.
6. **Mobile menu behavior:** native `<details>` disclosure with accessible labeling, closed by a link-click handler and a `route.fullPath` watcher. Reason: keyboard accessible, no new dependencies, and no coupling to signed-in drawer state; route changes triggered outside the menu also leave it closed.
7. **Home split:** `/` uses `PublicLanding` when signed out and `HomeHub` when signed in; only `HomeHub` performs active-event and preview fetches. Reason: guarantees no auth-only API calls from the signed-out landing and keeps hub behavior unchanged.
8. **Privacy migration:** `/privacy` uses the default layout/public shell and drops its duplicate header/footer; article content and head metadata remain unchanged. Reason: all signed-out pages share one shell.
9. **Auth page content:** do not edit `sign-in.vue`, `sign-up.vue`, `password-reset.vue`, `password-update.vue`, `sign-in-with-email.vue`, or `email-verified.vue`; only their surrounding layout changes. Reason: avoids conflicting with #300, which modifies sign-in and password-reset pages and auth internals.

## Rejected alternatives

- **Separate `/about` route with `/` redirecting to sign-in:** Rejected by human decision on 2026-12-22; `/` should directly explain the site and retain the signed-in hub.
- **Dedicated `public.vue` layout assigned page by page:** Rejected because `/` is both the signed-out landing and signed-in hub, and the default layout already wraps auth/install/privacy/error pages. Branching the default layout covers all public surfaces without per-page layout metadata or a second root layout.
- **Reusing the signed-in drawer for the public menu:** Rejected because the drawer markup carries auth-only links and desktop/mobile triggers are tied to the signed-in navbar; a separate public header avoids leaking auth-only DOM and keeps existing signed-in tests untouched.
- **Editing auth page cards to add About/FAQ links:** Rejected because the public header provides navigation and #300 is modifying sign-in pages; keeping page content untouched reduces merge conflicts.
- **Adding FAQ or Status placeholder links:** Rejected as dead links; #308 owns FAQ content and candidate 4 owns status decisions.
- **Showing active event, status, or member examples on the landing:** Rejected by the private-group constraint and unselected candidate 4; the landing is static and contains no member or event data.
- **New UI library or heavy custom component system:** Rejected; existing Tailwind/DaisyUI components and pattern suffice.

## Repo facts

- `nuxt.config.ts:39-42` enables `@sidebase/nuxt-auth` with `globalAppMiddleware: true` and `baseUrl: "http://localhost:3000"`. The installed package is `@sidebase/nuxt-auth@0.6.7` (`pnpm-lock.yaml:3029`). Its runtime plugin fetches the session during SSR when state is undefined (`node_modules/@sidebase/nuxt-auth/dist/runtime/plugin.mjs:12-14`), and its auth middleware returns early for `meta.auth === false` (`node_modules/@sidebase/nuxt-auth/dist/runtime/middleware/auth.mjs:8-10`). Session state is shared through `useState("auth:data")` (`node_modules/@sidebase/nuxt-auth/dist/runtime/composables/commonAuthState.mjs:5-22`).
- `src/layouts/default.vue:6-11` reads `useAuth()` and unconditionally fetches `/api/events/active`; `:28` renders the navbar only for `user`; `:157-159` renders a footer with only Privacy; `:162-234` renders the mobile drawer markup with auth-only links regardless of user. `src/middleware/drawer.global.ts:1-9` closes `#main-nav-drawer` on client route changes.
- `src/pages/index.vue:1-61` currently has no page meta (so global middleware redirects signed-out visits), fetches `/api/events/active` on setup and `/api/watch-lists/movies` for preview; `:63-269` renders the hub with all existing `data-cy` markers. `cypress/e2e/home.cy.ts:145-509` covers editor hub, role gating, loading/error/empty states, and direct `/` hydration (`:489`).
- `src/pages/privacy.vue:2-5` sets `auth: false` and `layout: false`; `:21-30` has its own header with brand and Sign in link; `:174-178` has its own footer. Its prose content starts at `:33` and stays unchanged.
- `src/pages/install.vue:6-8` sets `auth: false`; `:90-150` renders the install template and `:100-108` shows the already-installed branch. `src/pages/install.vue:14` uses `useInstalledMode`; `src/composables/useInstalledMode.ts:20-36` updates installed mode on mount and handles `appinstalled`.
- `src/pages/sign-in.vue:2-6` uses `unauthenticatedOnly`; `src/pages/sign-up.vue:14-18` and `src/pages/password-reset.vue:2-6` and `src/pages/password-update.vue:2-6` do the same. `src/pages/sign-in-with-email.vue:2-4` and `src/pages/email-verified.vue:2-4` use `auth: false`. Their card content and callbacks stay unchanged in this ticket.
- `src/error.vue:32-45` renders through `NuxtLayout`; `src/app.vue:1-5` wraps `NuxtPage` in `NuxtLayout`. Signed-out error views will inherit the public shell through `default.vue`.
- `src/plugins/icons.ts:23-44` registers `PxMenu` (used by existing `v-icon name="px-menu"` in `src/layouts/default.vue:37`).
- Existing Cypress expectations: `cypress/e2e/install.cy.ts:581-587` checks the sign-in install link, `:589-596` checks `nav-install-mobile` without auth, `:598-640` checks signed-in desktop/mobile install links and installed hiding, and `:642-700` covers installed/minimal-ui/standalone hiding. `cypress/e2e/auth.cy.ts:6-26` tests sign-out and callback redirect; `cypress/support/commands.ts:14-25` is the session login helper.
- `src/pages` has 33 `.vue` files; top-level routes are email-verified, index, install, password-reset, password-update, privacy, sign-in-with-email, sign-in, sign-up. No `/faq`, `/help`, `/about`, or `/status` page exists.
- Pending branch `feat/300-make-sign-in-recoverable` modifies `src/pages/sign-in.vue`, `src/pages/sign-in-with-email.vue`, `src/pages/password-reset.vue`, auth server routes, email utilities, and Pulumi config; it does not modify `src/layouts/default.vue` or `src/pages/index.vue`, so this ticket avoids those auth page files and rebase conflicts stay limited.
- Repository baseline on 2026-12-22 at `5006cb3` (`main`, tag `v1.5.15`): `pnpm build` exits 0. `pnpm typecheck` exits 1 with 107 pre-existing errors (including `src/pages/events/[slug].vue` property access and generated MovieDb service types); no new errors are expected in touched files.
- Working tree currently has four untracked documents from the discovery/selection for #307 (`docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` and three report JSON files). No app code is modified. Implementation must keep these related docs with the ticket record and avoid bringing unrelated changes.
- Prior related shipping: #301 added manifest/icons/install page and installed-mode helpers; #304 turned signed-in `/` into the active-event hub and added home specs; #306 added the privacy page/footer. Their plans are `docs/plans/2026-12-21-home-screen-install.md`, `docs/plans/2026-12-21-home-event-hub.md`, and the release notes `docs/releases/2026-12-21-home-screen-install.md`.

## Slices

### Slice 1: Public shell around signed-out pages

- **Value:** Signed-out visitors on every existing public/auth page get a consistent header, footer, and mobile menu, with no auth-only drawer links and no failed active-event request.
- **Scope:** Add `src/components/PublicHeader.vue` and `src/components/PublicFooter.vue`; branch `src/layouts/default.vue` on `user` so signed-in drawer markup stays for members and the public shell wraps signed-out pages; guard the layout's `/api/events/active` fetch on user existence; update `src/pages/privacy.vue` to use the default layout and remove its duplicate header/footer while preserving article content and head metadata; keep all auth page contents unchanged; add Cypress selectors/markers and public-shell tests for signed-out pages, mobile menu closes on link and route change, installed-mode hiding, and no hydration/console errors; preserve existing signed-in install/nav tests.
- **Behavior and failure paths:** Signed-out `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, and `/privacy` render the public header/footer and a working mobile disclosure menu. Header links go to `/`, `/install` (hidden in installed mode), `/privacy`, and `/sign-in`; footer links go to `/` and `/privacy`. The mobile menu closes on link click and closes when `route.fullPath` changes. No auth-only drawer links or `/api/events/active` requests occur. Signed-in members keep the existing drawer, active-event label, and footer. Privacy article content stays readable within the shell; signed-out error pages also wrap in the public shell.
- **Acceptance criteria:** All signed-out pages share the public shell; all public links navigate correctly; mobile menu opens, is keyboard accessible, and closes after link selection and after an outside route change; installed mode hides Add to Home Screen links; no `/api/events/active` request or 403 occurs on signed-out pages; auth form controls and privacy article text remain unchanged; signed-out shell pages render without hydration warnings or new console errors; existing signed-in nav/drawer tests continue to pass.
- **Verification:** `pnpm build`; `pnpm typecheck` compared with 107-error baseline (no new errors in touched files); Cypress public-shell spec (new) for desktop/mobile/installed/links/network/route-close/hydration and console assertions; existing `cypress/e2e/install.cy.ts`; existing `cypress/e2e/auth.cy.ts` when credentials exist; SSR smoke with built server for `/sign-in`, `/install`, and `/privacy` (assert HTTP 200) plus a signed-out unknown route (assert HTTP 404), checking public shell markers in the HTML and absence of auth-only drawer links in every response.
- **Docs updates:** Plan/spec/report records for #307; no glossary/ADR edits. Follow-up note for #308 to add FAQ links to the public shell.
- **Depends on:** None.
- **Rollback or stop:** Revert layout/components and restore privacy's standalone layout/header/footer if the shell causes regressions. Stop if the library redirects `auth:false` pages unexpectedly, if signed-in layout behavior changes, or if #300 merges with conflicting layout/header changes.

### Slice 2: Public explainer landing at `/` with signed-in hub preserved

- **Value:** A signed-out visitor who opens the root URL immediately sees what Basement of Stinkology is and how to sign in or install it, while signed-in members still get the existing active-event home hub at the same URL.
- **Scope:** Add `definePageMeta({ auth: false })` to `src/pages/index.vue`; split the existing hub script/template into `src/components/HomeHub.vue` without changing its selectors or behavior; add `src/components/PublicLanding.vue` with the approved hero/steps/copy and buttons; render `HomeHub` for a signed-in user and `PublicLanding` otherwise; hide the landing install button in installed mode; add direct signed-out and signed-in `/` Cypress coverage and SSR smoke checks.
- **Behavior and failure paths:** Signed-out `/` renders the landing with no `/api/events/active` or `/api/watch-lists/movies` requests; Sign in goes to `/sign-in`; Add to Home Screen goes to `/install` and disappears in installed mode; no event/member data or public status appears. Signed-in `/` renders the existing hub with all loading, error, retry, no-active-event, preview, and role-gated states unchanged; direct signed-in load hydrates without mismatch; signed-in users visiting `/sign-in` still redirect to `/`; sign-in callback URLs remain untouched.
- **Acceptance criteria:** Signed-out `/` shows the approved heading, intro, Sign in, Add to Home Screen (when not installed), and three steps; no data requests or member/event details appear on signed-out `/`; signed-in `/` passes existing home specs unchanged; installed mode hides the landing install button; no hydration warnings on either state.
- **Verification:** `pnpm build`; `pnpm typecheck` compared with baseline; Cypress public-landing/public-shell spec for signed-out copy, links, no API requests, installed mode, and no hydration warnings or new console errors; existing `cypress/e2e/home.cy.ts`, `cypress/e2e/home-preview.cy.ts`, and `cypress/e2e/active-event-response.cy.ts`; SSR smoke with built server for `/` signed out (assert HTTP 200, landing heading and public shell markers in HTML, no auth-only drawer links) and with a generated signed-in session cookie if available (assert hub markers and no landing).
- **Docs updates:** Plan/spec/report records for #307; no glossary/ADR edits. Update `docs/agents/release.md:17` post-release check to expect the public landing when signed out (with a working Sign in link) and the home hub when signed in, instead of expecting `/` to reach the sign-in page. Follow-up note for #308 FAQ link and candidate 4 status decision in the handoff.
- **Depends on:** Slice 1 for the public shell and shared header/footer behavior.
- **Rollback or stop:** Revert `index.vue`/`HomeHub`/`PublicLanding` changes to restore the signed-in-only home and redirect. Stop if signed-out `/` fetches auth APIs, if signed-in hub specs regress, if auth session state is not available during SSR, or if #300's auth changes conflict with direct-load expectations.

## Risks and stop points

- **SSR session and hydration:** `public-route-with-session` behavior is verified from the installed library source, but direct `/` rendering must be tested with both a signed-out request and a signed-in session cookie. Stop and route back if the landing flips to the hub after hydration, if signed-in users see a landing flash, or if `useAuth` state is empty on the server.
- **#300 branch coordination:** `feat/300-make-sign-in-recoverable` is open and modifies sign-in/password-reset pages and auth internals. This plan does not edit those page contents; if it merges mid-work and conflicts with layout shell behavior, rebase carefully and preserve both. Stop if conflict resolution would require deciding sign-in behavior.
- **Deferred access hardening (explicit human acceptance):** Chris accepted deferring self-service access and PATCH/DELETE hardening for #307 on 2026-12-22 after plan challenge round 1. Discovery `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` candidate 3 and prior discovery `docs/discoveries/2026-12-21-member-access-home-and-discovery.md` candidate 4/prior ticket findings remain open and need a linked follow-up ticket: open self-sign-up still lets unverified VIEWERs read data and uncovered PATCH/DELETE routes (for example `src/server/api/movie-viewings/[id].patch.ts` and `.delete.ts`) still lack role/verification checks. Do not widen public promotion or add public status before this is addressed. Release approval must recheck this acceptance; if the human withdraws it, stop release until hardening lands.
- **Existing test contracts:** `cypress/e2e/install.cy.ts` expects `nav-install-mobile` without auth and signed-in nav links; preserve selectors or update tests with evidence. `auth.cy.ts` expects the exact sign-in callback URL after sign-out; do not change auth routing. Home specs depend on all existing `home-*` selectors and direct-load hydration.
- **Layout active-event fetch:** Guarding the fetch on user existence must not break signed-in Watch Lists labels or refresh behavior. If a reactive edge causes the signed-in label to stay empty or fetch twice, stop and route to spec/plan rather than adding ad hoc fetches.
- **Installed-mode timing:** Installed detection runs after mount, so SSR briefly includes install links; existing #301 behavior is accepted. Tests wait for mount/visibility refresh; do not claim raw SSR hides install UI.
- **Mobile menu and spacing:** Check 375px and desktop layouts for horizontal overflow, focus order, menu close on link click and outside route changes, and signed-out hydration/console cleanliness. If the new header changes existing page spacing on `/install` or privacy in a way that hides content, fix CSS within scope or stop.
- **Unrelated working tree artifacts:** Keep the four discovery/report documents with the ticket record; do not let them block a clean implementation checkout. Do not commit or modify unrelated tickets, docs, or infrastructure.
- **Credentialed QA:** `auth.cy.ts` and authenticated home tests require local `CYPRESS_admin_user`/`CYPRESS_admin_password` or a generated session cookie. Run what credentials permit; record unrun manual or credentialed checks explicitly rather than claiming them passed.

## Open questions

None blocking. Non-gating verification items for implementation and follow-up: confirm signed-out pages make no `/api/events/active` request in a real browser, verify the mobile menu on a phone-sized viewport, and add the FAQ link to the public shell/signed-in footer when #308 ships. Candidate 3 access policy and candidate 4 public status remain unselected.
