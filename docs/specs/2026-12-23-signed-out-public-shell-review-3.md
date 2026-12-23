---
title: Give signed-out pages a public shell and explainer landing
status: active
date: 2026-12-23
Supersedes: docs/specs/2026-12-23-signed-out-public-shell-review-2.md
---

# Give signed-out pages a public shell and explainer landing

## Source

- Ticket: [issue #307](https://github.com/dierkens-dev/basement-of-stinkology/issues/307)
- Plan: `docs/plans/2026-12-22-signed-out-public-shell.md` (status `active`)
- Review-fix revision round 1: `docs/reports/review-change-307-signed-out-public-shell-round-1.report.json` findings F1-F9 (implemented in review-1 spec; original spec superseded)
- Review-fix revision round 2: `docs/reports/review-change-307-signed-out-public-shell-round-2.report.json` findings F1 (session change during in-flight direct execute absorbed by dedupe), F2 (remove explicit keydown handlers; native summary keyboard activation), F3 (SSR mobile-menu markup + pre-hydration/no-JS test), F4 (verification server liveness/port ownership), F5 (layout Watch Lists label assertions after nav/retry), F6 (installed-mode header privacy links assertions), F7 (consistent awaited error contract)
- Review-fix revision round 3: `docs/reports/review-change-307-signed-out-public-shell-round-3.report.json` findings F1 (installed-mode `/sign-in` test must assert desktop `public-sign-in` visibility, not only href), F2 (verification command 3 must assert SSR `/` `data-cy="public-landing-heading"` and signed-in `/users/me/watch-list` `data-cy="public-footer"` absence)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-22-signed-out-public-shell-round-3.report.json` (`pass`, recommendation `proceed`, confidence 87)
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode`); no new ADR for this reversible shell/landing work
- Discovery: `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` candidate 1; deferred hardening follow-up [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309)
- Step body copy confirmed by Chris on 2026-12-22: `Put movies you want to see on the group watchlist.` / `Check what everyone is interested in before movie night.` / `Record what we watched at each event so we remember over the years.`

## Change summary

Add a shared public shell for signed-out pages and a public explainer landing at `/` while leaving signed-in navigation, drawer, footer, and home hub behavior unchanged. The default layout branches on the session: signed-in members keep the existing drawer shell, signed-out visitors get `PublicHeader`, `PublicFooter`, and their page content. `/` becomes public (`auth: false`) and renders `PublicLanding` when signed out or `HomeHub` when signed in. Signed-out pages no longer request `/api/events/active`, render no auth-only drawer markup, and show Add to Home Screen links only when not installed. `/privacy` moves onto the shared shell, its article content unchanged. Auth page contents are not edited. `useActiveEvent` shares one active-event state across layout, HomeHub, and watch-list for label synchronization and request deduplication. Public mobile menu visibility is owned entirely by native `<details>`/`details[open]`, including pre-hydration and no-JS behavior. Update the release contract post-release check for the new signed-out `/` behavior and fix the review-1 test/verification gaps.

## Code touchpoints

**Shared active-event state (review-2 F1/F7; originally review-1 F2):**

- Update `src/composables/useActiveEvent.ts`:

  ```ts
  import { computed, watch } from "vue";
  import type { ActiveEventResponseData } from "../features/events/active-event-response";

  const ACTIVE_EVENT_KEY = "active-event";

  export function useActiveEvent() {
    const { data: authData } = useAuth();
    const user = computed(() => authData.value?.user);
    const nuxtApp = useNuxtApp();
    const requestFetch = useRequestFetch();
    const error = useState<string | null>("active-event-error", () => null);
    const requestedUserId = useState<string | null>(
      "active-event-requested-user",
      () => null,
    );

    const asyncData = useAsyncData<{ data: ActiveEventResponseData | null }>(
      ACTIVE_EVENT_KEY,
      async () => {
        const requestedId = user.value?.id ?? null;
        requestedUserId.value = requestedId;
        if (!requestedId) {
          error.value = null;
          return { data: null };
        }
        try {
          const result = await requestFetch<{
            data: ActiveEventResponseData | null;
          }>("/api/events/active", { retry: false });
          error.value = null;
          return result;
        } catch (requestError) {
          error.value =
            requestError instanceof Error
              ? requestError.message
              : String(requestError);
          return { data: null };
        }
      },
      {
        dedupe: "defer",
        getCachedData(key, app) {
          if (import.meta.server || app.isHydrating) {
            return app.payload.data[key];
          }
          return undefined;
        },
      },
    );

    watch(
      () => user.value?.id,
      async (newId) => {
        const targetId = newId ?? null;
        const promises = (
          nuxtApp as unknown as {
            _asyncDataPromises?: Record<string, Promise<unknown>>;
          }
        )._asyncDataPromises;
        const inFlight = promises?.[ACTIVE_EVENT_KEY];
        if (inFlight) {
          await inFlight.catch(() => {});
        }
        if ((user.value?.id ?? null) !== targetId) return;
        if (requestedUserId.value === targetId) return;
        await asyncData.refresh();
      },
    );

    const shared = {
      data: asyncData.data,
      error,
      pending: asyncData.pending,
      refresh: asyncData.refresh,
    };
    return Object.assign(
      asyncData.then(() => shared),
      shared,
    );
  }
  ```

  One shared `"active-event"` asyncData key is used by `default.vue`, `HomeHub.vue`, and `users/me/watch-list.vue`. Signed-out loads resolve `{ data: null }` without calling `/api/events/active`, avoiding Nuxt's hydration rerun/dev warning for a null payload; `retry: false` prevents ofetch's default GET retry from duplicating one logical active-event failure request. A session acquisition changes `user.value?.id` and fetches once; same-id visibility refresh does not refetch; signing out resolves `{ data: null }` without a request.
  `getCachedData` reuses `nuxtApp.payload.data["active-event"]` only during SSR/hydration: the layout's awaited first fetch writes the payload, HomeHub/watch-list SSR/hydration calls reuse it without another request; on client navigation (not hydrating) it returns `undefined`, so the newly mounted page performs exactly one fetch that updates the shared entry and layout Watch Lists label, preserving HomeHub loading/error/retry behavior. `dedupe: "defer"` coalesces concurrent same-session mounts.
  **Session changes during in-flight requests (review-2 F1, refined by spec challenge C8):** `dedupe: "defer"` would otherwise absorb a `user.value?.id` watcher execute while a direct initial execute is in flight, because Nuxt only returns the existing promise without replaying the handler. The custom `watch` above waits for any active in-flight `_asyncDataPromises["active-event"]` to settle, checks the user id is still the new value, and calls `asyncData.refresh()` so a sign-out/session switch during a request resolves `{ data: null }`/new-session data rather than leaving stale state. Shared `useState("active-event-requested-user")` records the id of the latest request at the start of the handler, before its first await; each watcher skips refreshing when `requestedUserId` already equals its target id. That keeps multiple mounted watchers (layout plus HomeHub on signed-in `/`, or layout plus watch-list) to one request on a settled A-to-B session switch: the first watcher starts B and updates the shared requested id synchronously, and later watchers see B already requested and skip. On an in-flight switch all watchers await the old promise; the first resumed watcher starts one request for the new id, and the rest skip. Same-id coalescing and sign-out clearing (requested id `null`, no network request) are preserved.
  **Shared error contract (review-2 F7):** The handler catches request errors, stores the message in shared `active-event-error` state, and returns non-null `{ data: null }`, so SSR success and error payloads reuse through `getCachedData` without a second request. The composable returns a promise carrying shared refs for direct property access (`data`, `error`, `pending`, `refresh`) and resolving to the same shared refs on `await`, so an awaited destructure observes the shared error string, not Nuxt's always-null internal error. HomeHub's error alert/retry and layout label remain synchronized.

- The current `default.vue`, `HomeHub.vue`, and `users/me/watch-list.vue` already import and call `useActiveEvent` from review-1; no caller changes are needed for review-2 except verifying they consume the shared refs and `await useActiveEvent()` in layout resolves the shared object.
- Keep `src/components/HomeHub.vue` `const activeRequest = useActiveEvent();` and existing destructured `data/error/pending/refresh` logic.
- Keep `src/pages/users/me/watch-list.vue` `const { data: activeEvent } = useActiveEvent();` and existing heading/template behavior.

1. **`src/layouts/default.vue` (current 5cdf316 state already uses shared composable; no change)**
   - Current file already declares `const { data: activeEvent } = await useActiveEvent();` and branches the template on `user` into the signed-in drawer shell vs public `PublicHeader`/`slot`/`PublicFooter`. Do not reintroduce requestFetch/useAsyncData keys or change the template branch.

   - Branch the template root on `user`:
     - `v-if="user"`: keep the existing signed-in `<div class="drawer h-full">` markup (already implemented in current template) with all current signed-in navbar, desktop nav, avatar menu, verification alert, slot wrapper, footer, mobile drawer input/side, and admin refresh behavior unchanged.
     - `v-else`: render:
       ```html
       <div class="flex min-h-full flex-col bg-base-100">
         <PublicHeader />
         <div class="flex-1">
           <slot />
         </div>
         <PublicFooter />
       </div>
       ```
       The wrapper is a normal flex column, not the drawer, so signed-out pages contain no `#main-nav-drawer` input, no signed-in drawer side, and no auth-only links (`/events`, `/movies/what-to-watch`, `/users/me/profile`, sign-out, admin links). Use a plain `div` wrapper around `<slot />` because pages such as privacy keep their own `<main>` element.

2. **`src/components/PublicHeader.vue` (current 5cdf316 cleanup)**
   - Current `5cdf316` file already removed `menuOpen`/`v-show`/`@toggle`/`tabindex` and uses `<details ref="menu" class="dropdown group lg:hidden" data-cy="public-mobile-menu">` with `<ul class="dropdown-content menu ... hidden ... group-open:block">`, `closeMenu` on route/link/brand. It still contains the review-1 keydown workaround: `toggleMenu` (toggling `menu.value.open`) and `@keydown.enter.prevent="toggleMenu"` / `@keydown.space.prevent="toggleMenu"` on `<summary>`. Remove `toggleMenu` and both keydown handlers completely; leave only `closeMenu` + `watch(() => route.fullPath, closeMenu)`.
   - Keep template structure/classes/links unchanged from 5cdf316: native `<details>`/`<summary>` owns open/closed state, focus, Enter/Space activation, and no-JS/pre-hydration behavior via `hidden group-open:block`; no `menuOpen`, `v-show`, `@toggle`, custom keydown handlers, or `tabindex` overrides.
   - Do not change header/footer links, NuxtLink labels, `data-cy` attributes, or route-close handlers; no links to `/events`, `/movies/what-to-watch`, `/users/me/profile`, admin routes, or sign-out.

3. **`src/components/PublicFooter.vue` (current branch; no change)**
   - Keep the existing `<footer>` with `data-cy="public-footer"`, Home link `data-cy="public-footer-home"`, separator, and Privacy link `data-cy="public-footer-privacy"`. No other links; no signed-out install link in footer.

4. **`src/pages/privacy.vue` (already migrated in current branch; no change)**
   - Current file already has `definePageMeta({ auth: false })` and uses the default/public shell (no `layout: false`, no duplicate header/footer). Keep its `<main class="container mx-auto max-w-3xl flex-1 px-4 py-10"><article class="prose max-w-none"> ... </article></main>` and all article headings, paragraphs, effective date, email link, and line text unchanged.

5. **`src/components/auth/Card.tsx` (already changed in current branch; no change)**
   - Current file already uses `card w-full max-w-lg mx-auto my-6 bg-base-100 shadow-xl border border-neutral`; keep it. No page markup or form behavior changes.

6. **`src/components/PublicLanding.vue` (already implemented in current branch; no change)**
   - Script setup uses the existing installed mode composable:

     ```ts
     import { useInstalledMode } from "~/composables/useInstalledMode";

     const { installed } = useInstalledMode();
     ```

   - Template root `div.container.mx-auto.max-w-4xl.px-4.py-10.sm:py-16` with `data-cy="public-landing"`.
   - Hero section:
     - `<h1 class="text-4xl font-bold tracking-tight sm:text-5xl">A private movie club for our friends.</h1>` with `data-cy="public-landing-heading"`.
     - `<p class="mt-4 text-lg text-base-content/80" data-cy="public-landing-intro">Basement of Stinkology is where we add movies to the group watchlist, see what everyone wants to watch next, and keep a log of what we've watched together.</p>`
     - Actions:
       - `NuxtLink to="/sign-in" class="btn btn-primary" data-cy="public-landing-sign-in"` text `Sign in`.
       - If `!installed`: `NuxtLink to="/install" class="btn btn-outline" data-cy="public-landing-install"` text `Add to Home Screen`.
   - Steps section: `<section class="mt-12" aria-labelledby="public-landing-steps">` with `<h2 id="public-landing-steps" class="sr-only">How it works</h2>` and a responsive grid (`grid gap-4 md:grid-cols-3`) of three `article.card.card-bordered.bg-base-100.shadow-sm` cards, each with `data-cy="public-landing-step"`:
     1. Heading `Add picks`; body `Put movies you want to see on the group watchlist.`
     2. Heading `See what's next`; body `Check what everyone is interested in before movie night.`
     3. Heading `Keep the log`; body `Record what we watched at each event so we remember over the years.`
   - No data fetching, no event/watch-list/member data, no Sign Up link, no invite-only claim, no FAQ or Status links. The only interactive elements are the two links above.

7. **`src/components/HomeHub.vue` and `src/pages/index.vue` (already implemented in current 5cdf316 branch; no change)**
   - `src/pages/index.vue` is already implemented with `definePageMeta({ auth: false })`, `useHead`, `user`, and `HomeHub v-if="user"` / `PublicLanding v-else`; keep unchanged.
   - `src/components/HomeHub.vue` already uses `const activeRequest = useActiveEvent();`, keeping existing destructured data/error/pending/refresh and preview logic; keep unchanged.

8. **`docs/agents/release.md` (already updated in current branch; no change)**
   - Line 17 already reads: `- Open https://basementofstinkology.app signed out and confirm the public landing renders with a working Sign in link; confirm signed-in members still reach the home hub.` No further release contract edits.

9. **`cypress/e2e/public-shell.cy.ts` (existing spec at HEAD 93e7d3c) and `cypress/e2e/home.cy.ts`**
   - Current `93e7d3c` spec already covers review-2 findings F1-F7. For review-3 F1, change the installed-mode `/sign-in` block assertion for `[data-cy="public-sign-in"]` to assert visibility as well as `href="/sign-in"`: `.should("be.visible").and("have.attr", "href", "/sign-in")` (or separate `.should("be.visible")` and href assertions). Keep `public-nav-privacy-desktop` visibility and mobile privacy/sign-in existence assertions unchanged.
   - Do not add, remove, or rename any other tests or selectors; update existing home direct-load no-landing assertions only if needed; existing auth pages/assets/server files remain untouched.
   - Existing `install.cy.ts` selectors `nav-install-mobile`, `nav-install-desktop`, `main-nav-drawer`, `sign-in-install-link` and existing home selectors remain supported by the implementation above.

## Data and interface shapes

- No new API endpoints, database models, migrations, query parameters, environment variables, or feature flags.
- Shared composable `useActiveEvent()` returns a promise carrying shared refs `{ data, error, pending, refresh }` for property access and resolving to the same shared refs on `await`; the handler catches request failures into shared `useState("active-event-error")` and returns non-null `{ data: null }` so SSR success/error payloads cache and reuse without duplicate requests. `requestFetch` passes `{ retry: false }` so one logical failed active-event fetch is one request before manual retry. The composable uses key `"active-event"`, `dedupe: "defer"`, `getCachedData` (server/hydration only), shared `useState("active-event-requested-user")` recording the latest requested user id at handler start, and a custom `watch(() => user.value?.id)` that waits for any in-flight `_asyncDataPromises["active-event"]` before refreshing and skips when the target id was already requested. Session changes during an in-flight direct execute are not swallowed, and multiple mounted consumers issue one request per settled session switch. All three callers consume `{ data, error, pending, refresh }`. Signed-out/no-session values are `{ data: null }`, never `null`. Signed-in SSR executes one layout request for both success and error; HomeHub/watch-list reuse it; hydration performs zero extra active-event requests; client navigation fetches once per newly mounted page and updates the shared entry and layout label.
- Session input: `useAuth().data.value?.user` is the only branch input for layout shell selection, the shared composable, and whether `HomeHub` mounts. `useInstalledMode().installed` is the only input for hiding install links/buttons.
- Public components expose no props or events. `PublicHeader` owns its local `menu` element ref and route watcher; it emits no state to other components. `PublicFooter` is static. `PublicLanding` is static plus installed state. `HomeHub` keeps its existing internal data/state contract and `data-cy` attributes.
- Test-visible selectors:
  - Existing: `nav-install-desktop`, `nav-install-mobile`, `main-nav-drawer`, `sign-out`, `sign-out-mobile`, `home-hub`, `home-loading`, `home-error`, `home-no-active-event`, `home-preview`, etc. Keep all existing `data-cy` values unchanged.
  - New public shell: `public-header`, `public-mobile-menu` (details), `public-nav-menu` (summary), `public-brand`, `public-sign-in`, `public-nav-privacy-desktop`, `public-nav-privacy-mobile`, `public-nav-sign-in-mobile`, `public-footer`, `public-footer-home`, `public-footer-privacy`.
  - New landing: `public-landing`, `public-landing-heading`, `public-landing-intro`, `public-landing-sign-in`, `public-landing-install`, `public-landing-step` (three articles).
- URL shapes: `/`, `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, `/privacy` unchanged. `/` no longer redirects signed-out visitors to `/sign-in`; it renders the landing with HTTP 200. Signed-out unknown routes still return HTTP 404 and now wrap in the public shell.

## Test cases

Write the new tests first. Tests asserting new observable behavior (public shell/landing content, copy/link sets, direct-initial in-flight session switch, shared error retry and labels) must fail for the listed reason before implementation; session-switch guard tests that exercise Nuxt's built-in debounced watcher already pass on the 5cdf316 baseline and guard the replacement custom watcher. Existing regression specs already pass before the change and must keep passing after it.

1. **Signed-out public shell, route content, and exact links on every public/auth page (new `public-shell.cy.ts`).** Visit each route signed out with a route metadata table:
   - `/sign-in`: pathname stays `/sign-in`, `h1.card-title` contains `Sign In`, `input[name="email"]` and `input[name="password"]` exist.
   - `/sign-up`: pathname `/sign-up`, `h1.card-title` contains `Sign Up`, email/password inputs exist.
   - `/password-reset`: pathname `/password-reset`, `h1.card-title` contains `Reset Password`, email input exists.
   - `/password-update`: pathname `/password-update`, `h1.card-title` contains `Update Password`, password input exists.
   - `/sign-in-with-email`: pathname `/sign-in-with-email`, `h1.card-title` contains `Sign In`, email input exists.
   - `/email-verified`: pathname `/email-verified`, `.alert.alert-success` contains `verified`.
   - `/install`: pathname `/install`, `h1` contains `Add Basement of Stinkology to your home screen`, `[data-cy="install-device-iphone"]` exists.
   - `/privacy`: pathname `/privacy`, `article.prose h1` contains `Privacy notice`.
     For each route assert:
   - `cy.location("pathname")` equals the route and the route-specific marker above is visible/exists, proving no redirect to sign-in.
   - `[data-cy="public-header"]` and `[data-cy="public-footer"]` are visible.
   - `[data-cy="public-brand"]` has `href="/"`; `[data-cy="public-sign-in"]` and `[data-cy="public-nav-sign-in-mobile"]` have `href="/sign-in"`; `[data-cy="public-nav-privacy-desktop"]`, `[data-cy="public-nav-privacy-mobile"]`, and `[data-cy="public-footer-privacy"]` have `href="/privacy"`; footer Home has `href="/"`.
   - Non-installed mode: `[data-cy="nav-install-desktop"]` and `[data-cy="nav-install-mobile"]` have `href="/install"`.
   - `[data-cy="main-nav-drawer"]`, `[data-cy="sign-out"]`, `[data-cy="sign-out-mobile"]`, and links to `/events` and `/movies/what-to-watch` do not exist.
   - Collect all anchor `href` attributes inside `[data-cy="public-header"]` and `[data-cy="public-footer"]`, dedupe and sort, and assert the exact set is `["/", "/install", "/privacy", "/sign-in"]` (no other links allowed).
   - `cy.request({ url: route, followRedirect: false, headers: { Accept: "text/html" } })` returns status `200`, body contains `data-cy="public-header"` and `data-cy="public-footer"`, and body does not contain `api/events/active` or `Unauthenticated`. Parse the SSR body with `DOMParser`: `[data-cy="public-mobile-menu"]` is a `details` with class `group`, and its `ul` has classes `hidden` and `group-open:block` with no inline `display:none` style (regression guard for F1 visibility/pre-hydration/no-JS). Browser intercept alias covers client requests only; this SSR assertion covers Nitro-side requests.
   - No `/api/events/active` request is made by any of these signed-out page loads. Before implementation this fails: pages have no public header/footer and the layout sends a signed-out active-event request.
2. **Privacy page uses the shared shell and keeps its content.** Visit `/privacy` signed out; assert `[data-cy="public-header"]` and `[data-cy="public-footer"]` exist, there is exactly one `header` element, `article.prose h1` contains `Privacy notice`, the effective date contains `Effective December 22, 2026`, and body text contains `Who is responsible` and `cjdierkens@gmail.com`. Before implementation this fails: the page renders its own header/footer and no `public-header`.
3. **Mobile menu works, closes on same-route/link click and outside route change, and supports native keyboard toggle.** At viewport `375x812`, visit `/privacy`:
   - `[data-cy="public-mobile-menu"]` is a `details` element without `open`; `[data-cy="public-nav-menu"]` is visible; desktop `[data-cy="public-nav-privacy-desktop"]` is not visible.
   - Click `[data-cy="public-nav-menu"]`; details gets `open` and mobile privacy and sign-in links are visible.
   - Click `[data-cy="public-nav-privacy-mobile"]` while already on `/privacy` (same-route click); path stays `/privacy`, details no longer has `open`, mobile link is not visible (proves link-click close independent of route watcher).
   - Open again and click `[data-cy="public-nav-sign-in-mobile"]`; path becomes `/sign-in` and details no longer has `open`.
   - On `/sign-in`, open the menu again, then click `[data-cy="public-brand"]` (outside the menu); path becomes `/` and details no longer has `open`.
   - On `/`, open the menu and click `[data-cy="public-brand"]` (same-route brand click); path stays `/` and details no longer has `open`.
   - Native summary activation (review-2 F2): focus the native summary via DOM `($summary[0] as HTMLElement).focus()` and assert `document.activeElement` is summary; activate the native disclosure via `($summary[0] as HTMLElement).click()` (native default action) and assert details gets `open` and mobile sign-in link is visible; activate again and assert details has no `open` and link is hidden. Do not retain custom keydown handlers or rely on synthetic keyboard events; real-browser Enter/Space and held-key behavior are covered by manual QA (architecture/auth lenses confirmed native Chromium summary toggles once on trusted keypress).
   - No-JS/pre-hydration regression (review-2 F3): `cy.request("/privacy", headers Accept text/html)` gets SSR HTML; strip all `<script>...</script>` tags, write the result into the current document (`document.open/write/close`), set viewport `375x812`, assert `[data-cy="public-mobile-menu"]` is closed and `[data-cy="public-nav-sign-in-mobile"]` not visible; click `[data-cy="public-nav-menu"]` and assert details opens and the sign-in link is visible without any JavaScript/hydration. Restore by visiting a normal route afterward if needed.
   - Before implementation this fails: no public menu elements exist.
4. **Signed-out 404 uses the public shell.** Request `/missing-public-shell-test` with `failOnStatusCode: false`; assert status 404, response body contains `data-cy="public-header"` and `data-cy="public-footer"`, does not contain `data-cy="main-nav-drawer"`, and does not contain `api/events/active` or `Unauthenticated`. Also visit it in the browser with `failOnStatusCode: false` and assert the public shell renders. Before implementation this fails: there is no public header/footer.
5. **Installed mode hides all install links/buttons on public pages and desktop nav is visible/clickable.** Stub `(display-mode: standalone)` matchMedia on `/sign-in` and `/`:
   - On `/sign-in` at `1280x800`: `nav-install-desktop`, `nav-install-mobile`, and the old `sign-in-install-link` do not exist; `[data-cy="public-nav-privacy-desktop"]` and `[data-cy="public-sign-in"]` are visible; `[data-cy="public-sign-in"]` also has `href="/sign-in"`; `[data-cy="public-nav-privacy-mobile"]` and `[data-cy="public-nav-sign-in-mobile"]` exist in the mobile disclosure; header/footer unique href set is `["/", "/privacy", "/sign-in"]` (review-2 F6 explicitly asserts privacy links, not just footer href set; review-3 F1 explicitly asserts desktop sign-in visibility).
   - On `/`: `public-landing` exists, `public-landing-install` does not exist, and `public-landing-sign-in` still exists; landing unique href set is `["/sign-in"]`.
   - At `1280x800` signed out on `/install`: `[data-cy="public-nav-privacy-desktop"]`, `[data-cy="public-sign-in"]`, and `[data-cy="nav-install-desktop"]` are visible; `[data-cy="public-mobile-menu"]` is not visible. Click privacy desktop -> pathname `/privacy`; click sign-in -> pathname `/sign-in`.
   - Before implementation this fails: `/` redirects to sign-in and has no landing; public shell links do not exist and desktop nav is hidden.
6. **Signed-out `/` renders approved landing copy and links.** Intercept `GET /api/events/active*` and `GET /api/watch-lists/movies*` (alias both). Visit `/` signed out:
   - Status succeeds and URL is `/` (no redirect to `/sign-in`).
   - `[data-cy="public-header"]`, `[data-cy="public-footer"]`, and `[data-cy="public-landing"]` are visible.
   - `[data-cy="public-landing-heading"]` has text `A private movie club for our friends.`
   - `[data-cy="public-landing-intro"]` contains `Basement of Stinkology is where we add movies to the group watchlist` and `keep a log of what we've watched together.`
   - `[data-cy="public-landing-sign-in"]` has `href="/sign-in"`; `[data-cy="public-landing-install"]` has `href="/install"`; unique anchor href set inside `[data-cy="public-landing"]` is exactly `["/install", "/sign-in"]`; header/footer unique href set is exactly `["/", "/install", "/privacy", "/sign-in"]`.
   - `[data-cy="public-landing-step"]` has length 3 with headings `Add picks`, `See what's next`, `Keep the log` and their bodies.
   - No `[data-cy="home-hub"]`, `[data-cy="home-loading"]`, `[data-cy="home-no-active-event"]`, `[data-cy="main-nav-drawer"]`, `[data-cy="sign-out"]`, or `[data-cy="sign-out-mobile"]`; no `img` inside `[data-cy="public-landing"]`; no email-address text pattern `/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i`; no links to `/events` or `/movies/what-to-watch`; no reference to `Stinkfest` or another event name.
   - No `/sign-up`, `/faq`, `/help`, or `/status` link anywhere inside `[data-cy="public-landing"]`, `[data-cy="public-header"]`, or `[data-cy="public-footer"]`; body text does not match `/invite[\s-]?only|request an invite|ask for an invite/i`.
   - Both intercepted API aliases have length 0; `cy.request({ url: "/", headers: { Accept: "text/html" } })` then assert body contains `data-cy="public-landing"`, `data-cy="public-header"`, `data-cy="public-footer"`, does not contain `api/events/active`, `Unauthenticated`, `data-cy="main-nav-drawer"`, `data-cy="sign-out"`, or `data-cy="sign-out-mobile"`, and parse body with `DOMParser` to assert `[data-cy="public-mobile-menu"]` is a details with class `group` and its list has `hidden` + `group-open:block` and no inline `display:none` style. Browser intercepts cover client requests only; the `cy.request` assertion covers the server-rendered response. Before implementation this fails: `/` redirects to `/sign-in`, has no landing, and may issue active-event requests.
7. **Landing Sign in button navigates to sign-in.** Visit `/` signed out, click `[data-cy="public-landing-sign-in"]`, assert pathname `/sign-in`, `[data-cy="public-header"]` visible, and `input[name=email]` exists. Before implementation this fails: no landing button.
8. **Signed-out pages have no hydration warnings or console errors.** With a console capture helper on `window` (record `warn:`/`error:` messages from `console.warn`/`console.error`), visit `/`, `/sign-in`, `/install`, and `/privacy` signed out:
   - On `/` assert `[data-cy="public-landing"]` and `[data-cy="public-header"]` exist; on the other routes assert `[data-cy="public-header"]` exists.
   - Wait for `#__nuxt` to have `__vue_app__`; assert captured messages contain no match for `/hydration/i` and no message beginning with `error:`.
     Before implementation this fails on the public shell/landing marker assertions because those elements do not exist, and it verifies no hydration or console errors once added.
9. **Signed-in layout, session transition, and hub regression coverage.** Run existing `cypress/e2e/home.cy.ts`, `cypress/e2e/home-preview.cy.ts`, `cypress/e2e/active-event-response.cy.ts`, and `cypress/e2e/install.cy.ts`:
   - Update the direct-load `/` hydration test at `home.cy.ts:489-508` to additionally assert `[data-cy="public-landing"]`, `[data-cy="public-header"]`, and `[data-cy="public-footer"]` do not exist (regression guard for signed-in SSR/no landing flash).
   - Existing `install.cy.ts:598-640` covers the signed-in session-stub nav and installed-mode hiding and must still pass: `sign-out` stays present in installed signed-in mode, while `nav-install-desktop` and `nav-install-mobile` are present when signed in and not installed and absent when installed.
   - Add a new session-transition test to `public-shell.cy.ts`: at viewport `1280x800`, intercept `GET /api/events/active*` with `{ body: { data: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } } }` as `activeEvent`. Visit `/install` signed out and assert `cy.get("@activeEvent.all").should("have.length", 0)`. Use a mutable session body with `cy.intercept("GET", "/api/auth/session*", (req) => req.reply({ statusCode: 200, body: currentSession })).as("session")`, starting with an editor session same shape as `install.cy.ts:598-611`; trigger `visibilitychange` with `visibilityState = "visible"`, wait for `@session`, wait for `@activeEvent`, assert `cy.get("@activeEvent.all").should("have.length", 1)`. Click the desktop `Watch Lists` summary and assert the dropdown contains `Stinkfest 26`. Trigger visibility refresh again with the same editor session; wait `@session`; assert active-event count remains 1 (same user id no refetch). Inside `cy.then(() => { currentSession = {}; })` clear session, trigger visibility refresh, wait `@session`; assert `[data-cy="public-header"]` and `[data-cy="public-footer"]` are visible, `[data-cy="main-nav-drawer"]` does not exist, and active-event count remains 1 (sign-out transition clears without a request). This fails before the shared reactive fetch change because the mounted signed-out layout never requests the active event after session acquisition and cannot transition back cleanly.
   - Add a session-switch guard test for the custom watcher (review-2 F1) with an observable post-settle assertion: at viewport `1280x800`, intercept `GET /api/events/active*` with a handler counting requests: first request replies delayed 500ms with `{ data: { name: "Stale Event A", slug:"stale-a", year:2026, isLocked:false, _count:{movieViewing:1}, _sum:{runtime:120} } }`, subsequent requests reply immediately with `{ data: { name: "Fresh Event B", slug:"fresh-b", year:2026, isLocked:false, _count:{movieViewing:1}, _sum:{runtime:120} } }`. Intercept preview `{results:{}}`. Visit `/install` and wait for install mount; intercept `GET /api/auth/session*` with mutable session body (editor A id `test-editor-a`, then editor B id `test-editor-b`), trigger visibility and wait `@session`; assert `@activeEvent.all` becomes length 1 (request in flight, do not await response); inside `cy.then` switch currentSession to editor B, trigger visibility, wait `@session`; assert `@activeEvent.all` becomes length 2 (post-settle refresh for B), then open desktop `Watch Lists` dropdown and assert its label contains `Fresh Event B` (proves shared data updated after in-flight settle, not stale A). On the pre-change 5cdf316 baseline, Nuxt's built-in `options.watch` uses the debounced `_execute` wrapper whose trailing replay issues B after A settles, so this test already produces `[A, B]`; it guards the replacement custom watcher, which bypasses `_execute`, against a naive `dedupe: "defer"` implementation that would issue only 1 request and leave Stale Event A. The direct-initial test below reproduces the pre-change F1 failure.
   - Add a direct-initial in-flight session switch test (review-2 F1, spec challenge C10) that fails on the pre-change 5cdf316 baseline: at viewport `1280x800`, intercept `GET /api/events/active*` with a request-counting handler: request 1 replies immediately with `{ data: { name: "Initial Event A", slug: "initial-a", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`, request 2 replies after a 1000ms delay with `{ data: { name: "Stale Event A", slug: "stale-a", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`, and request 3+ replies immediately with `{ data: { name: "Fresh Event B", slug: "fresh-b", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`, aliasing the intercept `activeEvent`; intercept `GET /api/watch-lists/movies*` with `{ results: {} }` as `preview`. Visit `/install`, wait for install mount, and assert `@activeEvent.all` has length 0. Intercept `GET /api/auth/session*` with a mutable session body (editor A id `test-editor-a`, then editor B id `test-editor-b`) as `session`; trigger visibilitychange, wait for `@session` and `@activeEvent`, assert the signed-in layout (`[data-cy="main-nav-drawer"]`) exists, and assert `@activeEvent.all` has length 1 (layout request settled). Click the signed-in navbar brand `.navbar a[href="/"]` to client-navigate to `/`; assert pathname `/`; HomeHub mounts and its `useActiveEvent()` initial fetch runs directly against the shared key (cause `initial`, bypassing `_execute`), starting request 2; assert `@activeEvent.all` has length 2 without waiting for the delayed response. While request 2 is in flight, inside `cy.then` switch `currentSession` to editor B and trigger visibilitychange; wait for `@session`; then assert `@activeEvent.all` eventually has length 3 (exactly one post-settle request for B across the mounted layout and HomeHub watchers), open the desktop `Watch Lists` dropdown, and assert its label contains `Fresh Event B` and does not contain `Stale Event A`. On current 5cdf316 this yields only 2 requests and stale Event A because the single built-in watcher `_execute` call during the direct initial fetch is absorbed by `dedupe: "defer"` with no trailing replay; with the custom watcher plus shared requested-user-id tracking it yields request 3 and Fresh Event B.
   - Add a multi-watcher settled session-switch guard test (spec challenge C8) on signed-in `/` with layout and HomeHub both mounted: at viewport `1280x800`, intercept `GET /api/events/active*` with a handler counting requests: the first request replies after a short delay (100ms) with `{ data: { name: "Stale Event A", slug: "stale-a", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`, subsequent requests reply immediately with `{ data: { name: "Fresh Event B", slug: "fresh-b", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } }`, and alias the intercept `activeEvent`; intercept `GET /api/watch-lists/movies*` with `{ results: {} }`. Intercept `GET /api/auth/session*` with a mutable session body (editor A id `test-editor-a`, then editor B id `test-editor-b`) and alias it `session`. Visit `/` signed out, trigger visibilitychange, wait for `@session` and `@activeEvent`; assert `[data-cy="home-hub"]` exists and `@activeEvent.all` has length 1 (request for A settled with layout and HomeHub both mounted). Inside `cy.then` switch `currentSession` to editor B, trigger visibilitychange, wait for `@session` and `@activeEvent`; assert `@activeEvent.all` has length 2 (exactly one new request for B across the two mounted watchers), then open the desktop `Watch Lists` dropdown and assert its label contains `Fresh Event B` (shared state updated for B). On the pre-change baseline both built-in watchers share the same `_execute` debounce, so baseline also yields 2 requests; this guards the proposed custom watcher against the duplicate refresh (length 3) that occurs without shared requested-user-id tracking when each mounted consumer awaits and refreshes separately.
   - Add a mandatory signed-out-to-signed-in browser landing test to `public-shell.cy.ts` (no credentials needed): at viewport `1280x800`, intercept `GET /api/events/active*` with the active-event fixture above as `activeEvent` and `GET /api/watch-lists/movies*` with `{ results: {} }`. Visit `/` with `captureConsole`; assert `[data-cy="public-landing"]` visible, `[data-cy="home-hub"]` absent, and `@activeEvent.all` length 0. Intercept `GET /api/auth/session*` with editor session as `session`, trigger `visibilitychange`, wait `@session` and `@activeEvent`; assert `[data-cy="home-hub"]` exists, `[data-cy="public-landing"]`, `[data-cy="public-header"]`, and `[data-cy="public-footer"]` do not exist, `[data-cy="main-nav-drawer"]` exists, `[data-cy="sign-out"]` href includes `/api/auth/signout?callbackUrl=`, and `@activeEvent.all` has length 1 (layout and HomeHub share one request). Wait for hydration and assert no hydration/console errors. This covers F6 browser hub/no-public-shell without credentials and fails before shared state/reactive fetch.
   - Add a shared-fetch error test to `public-shell.cy.ts`: intercept `GET /api/events/active*` with status 500 as `activeEvent` and session editor; visit `/` signed out, trigger visibilitychange, wait `@session` and `@activeEvent`; assert `[data-cy="home-error"]` exists, `@activeEvent.all` length 1 (layout+HomeHub single failed request, shared error state), then set `failActive=false` inside `cy.then`, click `[data-cy="home-error-retry"]`, wait activeEvent, assert `[data-cy="home-hub"]` appears, `@activeEvent.all` length 2 (shared retry refresh updates hub), and open the layout Watch Lists dropdown to assert its label also shows the updated fixture name (review-2 F5). Use fixture name `Shared Watch Event` for the retry success so stale label detection is concrete.
   - Add a signed-in direct-load browser test to `public-shell.cy.ts` that runs when `CYPRESS_BOS_TEST_SESSION_TOKEN` is supplied (token required at verification): define a distinct client fixture name `Shared Watch Event` (different from SSR real data); intercept `GET /api/events/active*` with that fixture as `activeEvent` before visiting, `cy.setCookie("next-auth.session-token", token)`, set viewport `1280x800`, visit `/` with `captureConsole`, assert `[data-cy="home-hub"]` exists, `[data-cy="public-landing"]`/`public-header`/`public-footer` do not exist, wait for hydration, assert no hydration/console errors, assert `[data-cy="sign-out"]` href includes `/api/auth/signout?callbackUrl=`, and assert `@activeEvent.all` length 0 (SSR fetch reused through hydration; custom `getCachedData` prevents browser/SSR second request). Requires active event row, ADMIN session token, generated/authorized token; if prerequisites unavailable, record blocked/unrun. Then ensure the signed-in `Watch Lists` dropdown is open, click `.dropdown-content a[href="/users/me/watch-list"]` (scoped to dropdown, not HomeHub's `home-your-watch-list` link), assert pathname `/users/me/watch-list`, wait `@activeEvent`, assert `@activeEvent.all` length 1 (one shared client-navigation fetch), assert watch-list `h1` and opened layout Watch Lists dropdown both contain `Shared Watch Event` (review-2 F5 proves shared label state, not a local fetch).
   - These existing specs already pass before the fix except the new assertions/transition test; they remain regression guards and must pass after refactor.
10. **SSR smoke checks on built server.** After `pnpm build` and starting `.output/server/index.mjs` with `AUTH_ORIGIN=http://localhost:3000`:

- `GET /sign-in`, `/install`, `/privacy` return HTTP 200; HTML contains `data-cy="public-header"` and `data-cy="public-footer"` and does not contain `data-cy="main-nav-drawer"`.
- `GET /missing-public-shell-test` returns HTTP 404; HTML contains public shell markers and not `data-cy="main-nav-drawer"`.
- `GET /` returns HTTP 200; HTML contains `data-cy="public-landing"`, `data-cy="public-landing-heading"`, `data-cy="public-header"`, and `data-cy="public-footer"`, and does not contain `data-cy="home-hub"`.
- Every signed-out SSR HTML response (`/`, `/sign-in`, `/install`, `/privacy`, and the signed-out 404) contains neither `api/events/active` nor `Unauthenticated`, proving the server did not attempt the active-event fetch or serialize a 403 error for signed-out visitors. Browser-side intercepts in tests 1, 6, and 9 cover client requests only; these SSR assertions cover Nitro-side requests.
- When a signed-in session token is generated from local `.env`/DB (`BOS_TEST_SESSION_TOKEN`, never printed) or supplied from an authorized test login, `GET /` with `Cookie: next-auth.session-token=<token>` and `Accept: text/html` returns HTTP 200; HTML contains `data-cy="home-hub"` and does not contain `data-cy="public-landing"`, `data-cy="public-header"`, or `data-cy="public-footer"`; `GET /users/me/watch-list` with the same cookie returns 200 and HTML contains `Watch List` and no public shell markers. The Cypress signed-in cookie test asserts hydration makes 0 browser `/api/events/active` requests (payload reuse) and client navigation to watch-list makes exactly 1 shared request updating the heading. SSR request-count dedupe is enforced by the handler catching errors into non-null `{ data: null }` and `getCachedData` returning `nuxtApp.payload.data[key]` during server/hydration; no proxy claim is made. Requires an active event row and ADMIN token; if prerequisites cannot be supplied, record this as blocked/unrun, not pass.
- Existing `GET /manifest.webmanifest` and icon routes still return 200.
  Before implementation the SSR responses redirect or omit the public markers and `/` returns a redirect to `/sign-in`.

## Verification commands

Run from the repo root; do not print secret values.

1. Build and typecheck baseline comparison (run as one fail-fast block):

   ```bash
   (
     set -e
     pnpm build
     if pnpm typecheck > /tmp/bos-typecheck.log 2>&1; then
       echo "expected pnpm typecheck to exit nonzero"; exit 1
     fi
     count=$(grep -c "error TS" /tmp/bos-typecheck.log || true)
     [ "$count" -eq 107 ] || { echo "unexpected typecheck error count: $count (expected 107)"; exit 1; }
     if grep -E "src/(layouts/default\.vue|pages/(index|privacy|users/me/watch-list)\.vue|components/(PublicHeader|PublicFooter|PublicLanding|HomeHub)\.vue|composables/useActiveEvent\.ts)" /tmp/bos-typecheck.log; then
       echo "new-or-changed-file type errors"; exit 1
     fi
     card_count=$(grep -c "src/components/auth/Card.tsx" /tmp/bos-typecheck.log || true)
     [ "$card_count" -eq 3 ] || { echo "unexpected Card.tsx type errors: $card_count"; exit 1; }
     echo "typecheck baseline ok: $count total, 0 new-or-changed, $card_count pre-existing Card"
   )
   ```

   Expected: block exits 0; build succeeds; typecheck exits nonzero with exactly 107 pre-existing errors; zero errors in `src/layouts/default.vue`, `src/pages/index.vue`, `src/pages/privacy.vue`, `src/pages/users/me/watch-list.vue`, `src/components/PublicHeader.vue`, `src/components/PublicFooter.vue`, `src/components/PublicLanding.vue`, `src/components/HomeHub.vue`, and `src/composables/useActiveEvent.ts`; exactly 3 pre-existing `Card.tsx` JSX errors.

2. Before command 3, obtain `BOS_TEST_SESSION_TOKEN` without printing it: generate read-only from local `.env`/database via Prisma + `next-auth/jwt.encode({ token: { sub: <admin user id> }, secret: BOS_SESSION_STORAGE_SECRET })`, or supply an authorized test-login session token. The signed-in SSR and browser checks require it; if prerequisites are absent, record verification blocked/unverified rather than pass.

3. Built-server SSR smoke and Cypress in one started-server block. `set -e` aborts on any explicit `exit 1`; `assert_has`/`assert_lacks` avoid `! grep` under `set -e` (negated commands are exempt from errexit). `AUTH_ORIGIN` is required for the production build (`.env` does not include it), the readiness loop waits for `/sign-in` before curling, and the `trap` stops the server when the block exits. `Accept: text/html` is required for the 404 HTML response (default curl Accept returns JSON):

   ```bash
   (
     set -e
     set -a; . ./.env; set +a
     export AUTH_ORIGIN=http://localhost:3000 PORT=3000
     [ -n "${BOS_TEST_SESSION_TOKEN:-}" ] || { echo "BOS_TEST_SESSION_TOKEN required (generate from local .env/DB or authorized login)"; exit 1; }
     if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then
       echo "port 3000 already serving before server start"; exit 1
     fi
     node .output/server/index.mjs > /tmp/bos-server.log 2>&1 &
     SERVER_PID=$!
     trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
     for i in $(seq 1 30); do
       if ! kill -0 "$SERVER_PID" 2>/dev/null; then
         echo "server exited during startup"; tail -20 /tmp/bos-server.log; exit 1
       fi
       if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then break; fi
       sleep 1
     done
     kill -0 "$SERVER_PID" 2>/dev/null || { echo "server not running after readiness"; tail -20 /tmp/bos-server.log; exit 1; }
     assert_status() { [ "$1" = "$2" ] || { echo "unexpected status $1 for $3 (expected $2)"; exit 1; }; }
     assert_has() { grep -q "$1" "$2" || { echo "missing $1 in $2"; exit 1; }; }
     assert_lacks() { if grep -q "$1" "$2"; then echo "unexpected $1 in $2"; exit 1; fi; }
     fetch_html() {
       code=$(curl -sS -H 'Accept: text/html' -o "$1" -w '%{http_code}' "http://localhost:3000$2")
       assert_status "$code" "$3" "$2"
     }
     fetch_html /tmp/bos-root.html / 200
     fetch_html /tmp/bos-sign-in.html /sign-in 200
     fetch_html /tmp/bos-install.html /install 200
     fetch_html /tmp/bos-privacy.html /privacy 200
     fetch_html /tmp/bos-404.html /missing-public-shell-test 404
     assert_has 'data-cy="public-landing"' /tmp/bos-root.html
     assert_has 'data-cy="public-landing-heading"' /tmp/bos-root.html
     assert_has 'data-cy="public-header"' /tmp/bos-root.html
     assert_has 'data-cy="public-footer"' /tmp/bos-root.html
     assert_lacks 'data-cy="home-hub"' /tmp/bos-root.html
     assert_has 'data-cy="public-header"' /tmp/bos-sign-in.html
     assert_has 'data-cy="public-footer"' /tmp/bos-sign-in.html
     assert_has 'group-open:block' /tmp/bos-sign-in.html
     assert_no_inline_display_none() {
       if grep -Eq 'style="[^"]*display[[:space:]]*:[[:space:]]*none' "$1"; then
         echo "inline display:none found in $1"; exit 1
       fi
     }
     for html in /tmp/bos-root.html /tmp/bos-sign-in.html /tmp/bos-install.html /tmp/bos-privacy.html /tmp/bos-404.html; do
       assert_has 'data-cy="public-header"' "$html"
       assert_has 'data-cy="public-footer"' "$html"
       assert_has 'group-open:block' "$html"
       assert_no_inline_display_none "$html"
       assert_lacks 'data-cy="main-nav-drawer"' "$html"
       assert_lacks 'data-cy="sign-out"' "$html"
       assert_lacks 'data-cy="sign-out-mobile"' "$html"
     done
     for html in /tmp/bos-root.html /tmp/bos-sign-in.html /tmp/bos-install.html /tmp/bos-privacy.html /tmp/bos-404.html; do
       assert_lacks 'api/events/active' "$html"
       assert_lacks 'Unauthenticated' "$html"
     done
     code=$(curl -sS -H 'Accept: text/html' -H "Cookie: next-auth.session-token=${BOS_TEST_SESSION_TOKEN}" -o /tmp/bos-root-signed-in.html -w '%{http_code}' http://localhost:3000/)
     assert_status "$code" 200 "signed-in /"
     assert_has 'data-cy="home-hub"' /tmp/bos-root-signed-in.html
     assert_lacks 'data-cy="public-landing"' /tmp/bos-root-signed-in.html
     assert_lacks 'data-cy="public-header"' /tmp/bos-root-signed-in.html
     assert_lacks 'data-cy="public-footer"' /tmp/bos-root-signed-in.html
     code=$(curl -sS -H 'Accept: text/html' -H "Cookie: next-auth.session-token=${BOS_TEST_SESSION_TOKEN}" -o /tmp/bos-watch-list.html -w '%{http_code}' http://localhost:3000/users/me/watch-list)
     assert_status "$code" 200 "signed-in /users/me/watch-list"
     assert_has 'Watch List' /tmp/bos-watch-list.html
     assert_lacks 'data-cy="public-landing"' /tmp/bos-watch-list.html
     assert_lacks 'data-cy="public-header"' /tmp/bos-watch-list.html
     assert_lacks 'data-cy="public-footer"' /tmp/bos-watch-list.html
     export CYPRESS_BOS_TEST_SESSION_TOKEN="$BOS_TEST_SESSION_TOKEN"
     pnpm exec cypress run \
       --spec cypress/e2e/public-shell.cy.ts,cypress/e2e/install.cy.ts,cypress/e2e/active-event-response.cy.ts,cypress/e2e/home-preview.cy.ts
     if [ -n "${CYPRESS_admin_user:-}" ] && [ -n "${CYPRESS_admin_password:-}" ]; then
       pnpm exec cypress run --spec cypress/e2e/home.cy.ts,cypress/e2e/auth.cy.ts
     else
       echo "authenticated Cypress specs not run: admin credentials unavailable"
     fi
   )
   ```

   Expected: `/ 200`, `/sign-in 200`, `/install 200`, `/privacy 200`, `/missing-public-shell-test 404`; any mismatch or failed `assert_has`/`assert_lacks` exits 1. Every signed-out HTML response lacks `api/events/active` and `Unauthenticated`; SSR `/` contains `data-cy="public-landing"` and `data-cy="public-landing-heading"`. Signed-in `/` returns 200 with hub markers and no landing/public shell; signed-in `/users/me/watch-list` returns 200 with `Watch List` and no public landing/header/footer markers. Cypress public-shell (including signed-in cookie direct-load test with token and watch-list client-navigation request count/heading, mandatory landing-to-hub transition count, shared-fetch error retry, route content/status, desktop nav, same-route close, allowed link sets, sign-in/sign-out transitions, hydration/console) + install + pure specs pass. Admin-credentialed `home.cy.ts`/`auth.cy.ts` run when credentials exist; record pending/unrun otherwise.

4. Manual QA checklist after implementation/validation: desktop and mobile public pages (`/`, `/sign-in`, `/install`, `/privacy`), mobile menu open/close/keyboard, installed-mode hiding, signed-out no `/api/events/active` network request, signed-in nav and hub unchanged, and real-device check if available.

## Docs and generated updates

- `docs/agents/release.md:17`: update post-release root check to expect the signed-out public landing with a working Sign in link and the signed-in home hub.
- Ticket #307: record manual QA steps/status and report links during later stages.
- No glossary, ADR, generated files, migrations, or infrastructure changes.
- Existing follow-up ticket #309 covers deferred access and PATCH/DELETE hardening.

## Rollback and stop points

**Rollback:** Revert the release commit; no data or schema exists to migrate. For a code-only rollback, restore `src/layouts/default.vue`, `src/pages/index.vue`, `src/pages/privacy.vue`, `src/pages/users/me/watch-list.vue`, `src/components/auth/Card.tsx`, `docs/agents/release.md`, and delete the new components/composable/spec (`PublicHeader.vue`, `PublicFooter.vue`, `PublicLanding.vue`, `HomeHub.vue`, `useActiveEvent.ts`, and the new test file if reverting test changes). This restores the signed-in-only `/` redirect and the old privacy header/footer without losing data.

**Stop and route back to plan/spec if:**

- `@sidebase/nuxt-auth` does not expose the session during SSR for `auth: false` `/`, causing signed-in users to see landing markup or hydration mismatches.
- A signed-out page still sends `/api/events/active`, the shared `useActiveEvent` composable fails to fill the Watch Lists label or keep layout/HomeHub/watch-list state synchronized, session sign-out leaves the signed-in shell active, or same-id refresh/SSR/multi-watcher session switches trigger duplicate active-event requests.
- Existing signed-in home tests or auth login/redirect tests regress.
- Public pages report hydration warnings or console errors that cannot be removed within the planned shell/landing scope.
- `#300` merges with conflicting layout or auth-page behavior requiring a product decision.
- The built server returns a public-shell 404 different from expected behavior in a way that requires changing error handling beyond this spec.

## Open gaps

None. Inherited discovery audits remain recorded but are explicitly accepted as deferred for this ticket; the linked hardening follow-up #309 exists.
