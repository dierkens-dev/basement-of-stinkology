---
title: Give signed-out pages a public shell and explainer landing
status: superseded
date: 2026-12-23
Supersedes: docs/specs/2026-12-22-signed-out-public-shell.md
---

# Give signed-out pages a public shell and explainer landing

## Source

- Ticket: [issue #307](https://github.com/dierkens-dev/basement-of-stinkology/issues/307)
- Plan: `docs/plans/2026-12-22-signed-out-public-shell.md` (status `active`)
- Review-fix revision: `docs/reports/review-change-307-signed-out-public-shell-round-1.report.json` findings F1 (PublicHeader native details visibility), F2 (shared active-event state/composable), F3 (spec/SSR smoke command failure propagation and Accept header), F4-F9 (public shell route assertions, desktop nav coverage, signed-in browser cookie coverage, same-route menu close, exhaustive allowed link set, signed-in-to-null session transition).
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-22-signed-out-public-shell-round-3.report.json` (`pass`, recommendation `proceed`, confidence 87)
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode`); no new ADR for this reversible shell/landing work
- Discovery: `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` candidate 1; deferred hardening follow-up [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309)
- Step body copy confirmed by Chris on 2026-12-22: `Put movies you want to see on the group watchlist.` / `Check what everyone is interested in before movie night.` / `Record what we watched at each event so we remember over the years.`

## Change summary

Add a shared public shell for signed-out pages and a public explainer landing at `/` while leaving signed-in navigation, drawer, footer, and home hub behavior unchanged. The default layout branches on the session: signed-in members keep the existing drawer shell, signed-out visitors get `PublicHeader`, `PublicFooter`, and their page content. `/` becomes public (`auth: false`) and renders `PublicLanding` when signed out or `HomeHub` when signed in. Signed-out pages no longer request `/api/events/active`, render no auth-only drawer markup, and show Add to Home Screen links only when not installed. `/privacy` moves onto the shared shell, its article content unchanged. Auth page contents are not edited. `useActiveEvent` shares one active-event state across layout, HomeHub, and watch-list for label synchronization and request deduplication. Public mobile menu visibility is owned entirely by native `<details>`/`details[open]`, including pre-hydration and no-JS behavior. Update the release contract post-release check for the new signed-out `/` behavior and fix the review-1 test/verification gaps.

## Code touchpoints

**Shared active-event state (F2):**

- Update `src/composables/useActiveEvent.ts` (new):

  ```ts
  import type { ActiveEventResponseData } from "~/features/events/active-event-response";

  export function useActiveEvent() {
    const { data: authData } = useAuth();
    const user = computed(() => authData.value?.user);
    const requestFetch = useRequestFetch();
    const error = useState<string | null>("active-event-error", () => null);

    const asyncData = useAsyncData<{ data: ActiveEventResponseData | null }>(
      "active-event",
      async () => {
        if (!user.value) {
          error.value = null;
          return { data: null };
        }
        try {
          const result = await requestFetch<{
            data: ActiveEventResponseData | null;
          }>("/api/events/active");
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
        watch: [() => user.value?.id],
        dedupe: "defer",
        getCachedData(key, nuxtApp) {
          if (import.meta.server || nuxtApp.isHydrating) {
            return nuxtApp.payload.data[key];
          }
          return undefined;
        },
      },
    );

    return Object.assign(asyncData, { error });
  }
  ```

  One shared `"active-event"` asyncData key is used by `default.vue`, `HomeHub.vue`, and `users/me/watch-list.vue`. Signed-out loads resolve `{ data: null }` without calling `/api/events/active`, avoiding Nuxt's hydration rerun/dev warning for a null payload. A session acquisition changes `user.value?.id` and fetches once; same-id visibility refresh does not refetch; signing out resolves `{ data: null }` without a request.
  `getCachedData` is the required SSR/hydration dedupe: in Nuxt 3.19.2 `dedupe: "defer"` only reuses an in-flight promise and default `getCachedData` reads empty `nuxtApp.static.data` once the layout's awaited promise settles, so HomeHub/watch-list would otherwise issue duplicate SSR requests. During SSR and hydration `getCachedData` returns `nuxtApp.payload.data["active-event"]` written by the layout's first fetch; HomeHub/watch-list reuse it without another request. On client navigation (not hydrating) it returns `undefined`, so the newly mounted page performs exactly one fetch that updates the shared entry and layout Watch Lists label, preserving HomeHub loading/error/retry behavior. `dedupe: "defer"` additionally coalesces concurrent callers during session transitions.
  The handler catches active-event request errors itself, stores the message in shared `active-event-error` state, and still returns `{ data: null }`. That guarantees a non-null payload on both success and failure, so SSR error responses are reused through `getCachedData` without a second request; the overridden `error` ref keeps HomeHub's error alert and retry behavior (`refresh` re-executes the handler and clears the shared error on success). HomeHub's retry `refreshActiveEvent` refreshes the shared entry so the layout Watch Lists label stays synchronized.

- Replace the current `useFetch("/api/events/active")` calls in layout, HomeHub, and watch-list with `useActiveEvent`; import it from `~/composables/useActiveEvent` explicitly in each.
- Update `src/components/HomeHub.vue:9-11`: replace `const activeRequest = useFetch("/api/events/active", { key: "home-active-event" });` with `const activeRequest = useActiveEvent();`; keep the existing destructured `data/error/pending/refresh` and preview logic unchanged.
- Update `src/pages/users/me/watch-list.vue:14`: replace `const { data: activeEvent } = useFetch("/api/events/active");` with `const { data: activeEvent } = useActiveEvent();`; keep the existing heading/template behavior.

1. **`src/layouts/default.vue`**
   - Current `baccbe0` lines 11-22 compute `user` and then declare `requestFetch` plus `await useAsyncData("layout-active-event", ...)`. Replace lines 12-22 with the shared composable and remove the now-unused `ActiveEventResponseData` type import and `requestFetch`:

     ```ts
     const { data: activeEvent } = await useActiveEvent();
     ```

     Keep `user = computed(() => data.value?.user)` and `const { installed } = useInstalledMode()`. Signed-out initial loads make no active-event request; session acquisition/sign-out transitions and label hydration come from the shared composable above; no duplicate SSR/hydration requests. Do not add ad hoc fetch calls elsewhere.

   - Branch the template root on `user`:
     - `v-if="user"`: keep the existing signed-in `<div class="drawer h-full">` markup (already implemented in current `baccbe0` template) with all current signed-in navbar, desktop nav, avatar menu, verification alert, slot wrapper, footer, mobile drawer input/side, and admin refresh behavior unchanged.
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

2. **`src/components/PublicHeader.vue` (current file cleanup)**
   - Current `baccbe0` file has duplicated menu state: `menuOpen` (line 7), `closeMenu` setting `menuOpen` (lines 9-12), `toggleMenu` (lines 14-18), `@toggle` on `details` (line 31), `tabindex="0"` and explicit `@keydown.enter/space.prevent` on `summary` (lines 37-39), and `v-show="menuOpen"` on the menu `ul` (line 45). Remove all of those. Keep only:

     ```ts
     import { useInstalledMode } from "~/composables/useInstalledMode";

     const route = useRoute();
     const { installed } = useInstalledMode();
     const menu = ref<HTMLDetailsElement | null>(null);

     function closeMenu() {
       menu.value?.removeAttribute("open");
     }

     watch(() => route.fullPath, closeMenu);
     ```

     Do not reintroduce `menuOpen`, `v-show`, `@toggle`, custom keydown handlers, or `tabindex` overrides; native `<details>` owns open/closed visibility and keyboard/focus behavior.

   - Template: a normal-flow `<header>` (not fixed) with `data-cy="public-header"` and a DaisyUI `navbar` container:
     - Brand `NuxtLink` to `/` with `data-cy="public-brand"`, text `Basement of Stinkology`, class `btn btn-ghost normal-case text-xl`, and `@click="closeMenu"` (already present) so clicking the brand while already on `/` also closes the mobile menu.
     - Mobile menu `details` with `ref="menu"`, `class="dropdown group lg:hidden"`, `data-cy="public-mobile-menu"` and no `@toggle` or state binding. Summary button class `btn btn-square btn-ghost`, `aria-label="Open menu"`, `data-cy="public-nav-menu"`, containing `<v-icon name="px-menu" />` and `<span class="sr-only">Open menu</span>` (no `tabindex`/keydown overrides). Inside `ul.dropdown-content.menu` replace `v-show="menuOpen"` with `hidden group-open:block` utilities alongside the existing layout classes so closed content is hidden and open content appears purely from native `details[open]`, including pre-hydration and no-JS states:
       - If `!installed`: `NuxtLink to="/install" data-cy="nav-install-mobile" @click="closeMenu"` text `Add to Home Screen`.
       - `NuxtLink to="/privacy" data-cy="public-nav-privacy-mobile" @click="closeMenu"` text `Privacy`.
       - `NuxtLink to="/sign-in" data-cy="public-nav-sign-in-mobile" @click="closeMenu"` text `Sign in`.
     - Desktop nav `div.hidden.lg:flex` with `ul.menu.menu-horizontal`:
       - If `!installed`: `NuxtLink to="/install" data-cy="nav-install-desktop"` text `Add to Home Screen`.
       - `NuxtLink to="/privacy" data-cy="public-nav-privacy-desktop"` text `Privacy`.
       - `NuxtLink to="/sign-in" class="btn btn-primary btn-sm" data-cy="public-sign-in"` text `Sign in`.
     - No links to `/events`, `/movies/what-to-watch`, `/users/me/profile`, admin routes, or sign-out. No FAQ or Status links. Keep the existing registered `px-menu` icon (`src/plugins/icons.ts:37`).
   - `watch` closes the menu on any client route change; each link and the brand also call `closeMenu` on click so same-route or interrupted navigation closes it. Native `<details>` handles keyboard toggle and focus; verify `group-open:block` compiles and opens only while `details[open]` is present.

3. **`src/components/PublicFooter.vue` (already implemented at `baccbe0`; no change)**
   - Keep the existing `<footer>` with `data-cy="public-footer"`, Home link `data-cy="public-footer-home"`, separator, and Privacy link `data-cy="public-footer-privacy"`. No other links; no signed-out install link in footer.

4. **`src/pages/privacy.vue` (already migrated at `baccbe0`; no change)**
   - Current file already has `definePageMeta({ auth: false })` and uses the default/public shell (no `layout: false`, no duplicate header/footer). Keep its `<main class="container mx-auto max-w-3xl flex-1 px-4 py-10"><article class="prose max-w-none"> ... </article></main>` and all article headings, paragraphs, effective date, email link, and line text unchanged.

5. **`src/components/auth/Card.tsx` (already changed at `baccbe0`; no change)**
   - Current file already uses `card w-full max-w-lg mx-auto my-6 bg-base-100 shadow-xl border border-neutral`; keep it. No page markup or form behavior changes.

6. **`src/components/PublicLanding.vue` (already implemented at `baccbe0`; no change)**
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

7. **`src/components/HomeHub.vue` and `src/pages/index.vue` (already split at `baccbe0`)**
   - `src/pages/index.vue` is already implemented with `definePageMeta({ auth: false })`, `useHead`, `user`, and `HomeHub v-if="user"` / `PublicLanding v-else`; no change except keep existing title and branch behavior.
   - In `src/components/HomeHub.vue`, keep all existing hub script/template/selectors unchanged except replace lines 9-11 `const activeRequest = useFetch("/api/events/active", { key: "home-active-event" });` with `const activeRequest = useActiveEvent();` (explicit import per shared state section) so it shares the layout/watch-list entry.

8. **`docs/agents/release.md` (already updated at `baccbe0`; no change)**
   - Line 17 already reads: `- Open https://basementofstinkology.app signed out and confirm the public landing renders with a working Sign in link; confirm signed-in members still reach the home hub.` No further release contract edits.

9. **`cypress/e2e/public-shell.cy.ts` (existing spec from `baccbe0`) and `cypress/e2e/home.cy.ts`**
   - Extend the existing public-shell spec to cover review findings F4-F9 and the shared active-event transitions as listed in Test cases. Update the existing home direct-load no-landing assertions only if needed; existing auth pages/assets/server files remain untouched.
   - Existing `install.cy.ts` selectors `nav-install-mobile`, `nav-install-desktop`, `main-nav-drawer`, `sign-in-install-link` and existing home selectors remain supported by the implementation above.

## Data and interface shapes

- No new API endpoints, database models, migrations, query parameters, environment variables, or feature flags.
- Shared composable `useActiveEvent()` returns the `useAsyncData` thenable with its `error` property overridden by shared `useState("active-event-error")`; it uses key `"active-event"`, `{ watch: [() => user.value?.id], dedupe: "defer", getCachedData }`. The handler catches request failures into shared error state and returns non-null `{ data: null }` so both success and error SSR results cache and reuse without duplicate requests. All three callers consume `{ data, error, pending, refresh }`. `getCachedData` returns `nuxtApp.payload.data[key]` only while `import.meta.server || nuxtApp.isHydrating`, and `undefined` on client navigation. Signed-out/no-session values are `{ data: null }`, never `null`. Signed-in SSR executes one layout request for both success and error; HomeHub/watch-list reuse it; hydration performs zero extra active-event requests; client navigation fetches once per newly mounted page and updates the shared entry.
- Session input: `useAuth().data.value?.user` is the only branch input for layout shell selection, the shared composable, and whether `HomeHub` mounts. `useInstalledMode().installed` is the only input for hiding install links/buttons.
- Public components expose no props or events. `PublicHeader` owns its local `menu` element ref and route watcher; it emits no state to other components. `PublicFooter` is static. `PublicLanding` is static plus installed state. `HomeHub` keeps its existing internal data/state contract and `data-cy` attributes.
- Test-visible selectors:
  - Existing: `nav-install-desktop`, `nav-install-mobile`, `main-nav-drawer`, `sign-out`, `sign-out-mobile`, `home-hub`, `home-loading`, `home-error`, `home-no-active-event`, `home-preview`, etc. Keep all existing `data-cy` values unchanged.
  - New public shell: `public-header`, `public-mobile-menu` (details), `public-nav-menu` (summary), `public-brand`, `public-sign-in`, `public-nav-privacy-desktop`, `public-nav-privacy-mobile`, `public-nav-sign-in-mobile`, `public-footer`, `public-footer-home`, `public-footer-privacy`.
  - New landing: `public-landing`, `public-landing-heading`, `public-landing-intro`, `public-landing-sign-in`, `public-landing-install`, `public-landing-step` (three articles).
- URL shapes: `/`, `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, `/privacy` unchanged. `/` no longer redirects signed-out visitors to `/sign-in`; it renders the landing with HTTP 200. Signed-out unknown routes still return HTTP 404 and now wrap in the public shell.

## Test cases

Write the new tests first and show them failing for the listed reason before implementation. Existing regression specs already pass before the change and must keep passing after it.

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
   - `cy.request({ url: route, followRedirect: false, headers: { Accept: "text/html" } })` returns status `200`, body contains `data-cy="public-header"` and `data-cy="public-footer"`, and body does not contain `api/events/active` or `Unauthenticated`. Browser intercept alias covers client requests only; this SSR assertion covers Nitro-side requests.
   - No `/api/events/active` request is made by any of these signed-out page loads. Before implementation this fails: pages have no public header/footer and the layout sends a signed-out active-event request.
2. **Privacy page uses the shared shell and keeps its content.** Visit `/privacy` signed out; assert `[data-cy="public-header"]` and `[data-cy="public-footer"]` exist, there is exactly one `header` element, `article.prose h1` contains `Privacy notice`, the effective date contains `Effective December 22, 2026`, and body text contains `Who is responsible` and `cjdierkens@gmail.com`. Before implementation this fails: the page renders its own header/footer and no `public-header`.
3. **Mobile menu works, closes on same-route/link click and outside route change, and supports native keyboard toggle.** At viewport `375x812`, visit `/privacy`:
   - `[data-cy="public-mobile-menu"]` is a `details` element without `open`; `[data-cy="public-nav-menu"]` is visible; desktop `[data-cy="public-nav-privacy-desktop"]` is not visible.
   - Click `[data-cy="public-nav-menu"]`; details gets `open` and mobile privacy and sign-in links are visible.
   - Click `[data-cy="public-nav-privacy-mobile"]` while already on `/privacy` (same-route click); path stays `/privacy`, details no longer has `open`, mobile link is not visible (proves link-click close independent of route watcher).
   - Open again and click `[data-cy="public-nav-sign-in-mobile"]`; path becomes `/sign-in` and details no longer has `open`.
   - On `/sign-in`, open the menu again, then click `[data-cy="public-brand"]` (outside the menu); path becomes `/` and details no longer has `open`.
   - On `/`, open the menu and click `[data-cy="public-brand"]` (same-route brand click); path stays `/` and details no longer has `open`.
   - Keyboard: focus the native summary via DOM (`($summary[0] as HTMLElement).focus()`), assert `cy.focused()` is `[data-cy="public-nav-menu"]`, type `{enter}`; details gets `open` and mobile sign-in link is visible. Type `{enter}` again (or `{space}`); details has no `open` and link is not visible. Do not use Cypress `.focus()` directly on summary (Cypress focusable check rejects native summary).
   - Before implementation this fails: no public menu elements exist.
4. **Signed-out 404 uses the public shell.** Request `/missing-public-shell-test` with `failOnStatusCode: false`; assert status 404, response body contains `data-cy="public-header"` and `data-cy="public-footer"`, does not contain `data-cy="main-nav-drawer"`, and does not contain `api/events/active` or `Unauthenticated`. Also visit it in the browser with `failOnStatusCode: false` and assert the public shell renders. Before implementation this fails: there is no public header/footer.
5. **Installed mode hides all install links/buttons on public pages and desktop nav is visible/clickable.** Stub `(display-mode: standalone)` matchMedia on `/sign-in` and `/`:
   - On `/sign-in`: `nav-install-desktop`, `nav-install-mobile`, and the old `sign-in-install-link` do not exist; mobile/desktop public nav links and sign-in links still exist; header/footer unique href set is `["/", "/privacy", "/sign-in"]`.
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
   - No `[data-cy="home-hub"]`, `[data-cy="home-loading"]`, or `[data-cy="home-no-active-event"]`; no `img` inside `[data-cy="public-landing"]`; no email-address text pattern `/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i`; no links to `/events` or `/movies/what-to-watch`; no reference to `Stinkfest` or another event name.
   - No `/sign-up`, `/faq`, `/help`, or `/status` link anywhere inside `[data-cy="public-landing"]`, `[data-cy="public-header"]`, or `[data-cy="public-footer"]`; body text does not match `/invite[\s-]?only|request an invite|ask for an invite/i`.
   - Both intercepted API aliases have length 0; `cy.request("/")` HTML does not contain `api/events/active` or `Unauthenticated`. Browser intercepts cover client requests only; the `cy.request` assertion covers the server-rendered response. Before implementation this fails: `/` redirects to `/sign-in`, has no landing, and may issue active-event requests.
7. **Landing Sign in button navigates to sign-in.** Visit `/` signed out, click `[data-cy="public-landing-sign-in"]`, assert pathname `/sign-in`, `[data-cy="public-header"]` visible, and `input[name=email]` exists. Before implementation this fails: no landing button.
8. **Signed-out pages have no hydration warnings or console errors.** With a console capture helper on `window` (record `warn:`/`error:` messages from `console.warn`/`console.error`), visit `/`, `/sign-in`, `/install`, and `/privacy` signed out:
   - On `/` assert `[data-cy="public-landing"]` and `[data-cy="public-header"]` exist; on the other routes assert `[data-cy="public-header"]` exists.
   - Wait for `#__nuxt` to have `__vue_app__`; assert captured messages contain no match for `/hydration/i` and no message beginning with `error:`.
     Before implementation this fails on the public shell/landing marker assertions because those elements do not exist, and it verifies no hydration or console errors once added.
9. **Signed-in layout, session transition, and hub regression coverage.** Run existing `cypress/e2e/home.cy.ts`, `cypress/e2e/home-preview.cy.ts`, `cypress/e2e/active-event-response.cy.ts`, and `cypress/e2e/install.cy.ts`:
   - Update the direct-load `/` hydration test at `home.cy.ts:489-508` to additionally assert `[data-cy="public-landing"]`, `[data-cy="public-header"]`, and `[data-cy="public-footer"]` do not exist (regression guard for signed-in SSR/no landing flash).
   - Existing `install.cy.ts:598-640` covers the signed-in session-stub nav and installed-mode hiding and must still pass: `sign-out` stays present in installed signed-in mode, while `nav-install-desktop` and `nav-install-mobile` are present when signed in and not installed and absent when installed.
   - Add a new session-transition test to `public-shell.cy.ts`: at viewport `1280x800`, intercept `GET /api/events/active*` with `{ body: { data: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } } }` as `activeEvent`. Visit `/install` signed out and assert `cy.get("@activeEvent.all").should("have.length", 0)`. Use a mutable session body with `cy.intercept("GET", "/api/auth/session*", (req) => req.reply({ statusCode: 200, body: currentSession })).as("session")`, starting with an editor session same shape as `install.cy.ts:598-611`; trigger `visibilitychange` with `visibilityState = "visible"`, wait for `@session`, wait for `@activeEvent`, assert `cy.get("@activeEvent.all").should("have.length", 1)`. Click the desktop `Watch Lists` summary and assert the dropdown contains `Stinkfest 26`. Trigger visibility refresh again with the same editor session; wait `@session`; assert active-event count remains 1 (same user id no refetch). Then set `currentSession = {}` (empty session), trigger visibility refresh, wait `@session`; assert `[data-cy="public-header"]` and `[data-cy="public-footer"]` are visible, `[data-cy="main-nav-drawer"]` does not exist, and active-event count remains 1 (sign-out transition clears without a request). This fails before the shared reactive fetch change because the mounted signed-out layout never requests the active event after session acquisition and cannot transition back cleanly.
   - Add a mandatory signed-out-to-signed-in browser landing test to `public-shell.cy.ts` (no credentials needed): at viewport `1280x800`, intercept `GET /api/events/active*` with the active-event fixture above as `activeEvent` and `GET /api/watch-lists/movies*` with `{ results: {} }`. Visit `/` with `captureConsole`; assert `[data-cy="public-landing"]` visible, `[data-cy="home-hub"]` absent, and `@activeEvent.all` length 0. Intercept `GET /api/auth/session*` with editor session as `session`, trigger `visibilitychange`, wait `@session` and `@activeEvent`; assert `[data-cy="home-hub"]` exists, `[data-cy="public-landing"]`, `[data-cy="public-header"]`, and `[data-cy="public-footer"]` do not exist, `[data-cy="main-nav-drawer"]` exists, `[data-cy="sign-out"]` href includes `/api/auth/signout?callbackUrl=`, and `@activeEvent.all` has length 1 (layout and HomeHub share one request). Wait for hydration and assert no hydration/console errors. This covers F6 browser hub/no-public-shell without credentials and fails before shared state/reactive fetch.
   - Add a shared-fetch error test to `public-shell.cy.ts`: intercept `GET /api/events/active*` with status 500 as `activeEvent` and session editor; visit `/` signed out, trigger visibilitychange, wait `@session` and `@activeEvent`; assert `[data-cy="home-error"]` exists, `@activeEvent.all` length 1 (layout+HomeHub single failed request, shared error state), then switch intercept to active-event fixture and click `[data-cy="home-error-retry"]`; assert `[data-cy="home-hub"]` appears and `@activeEvent.all` length 2 (shared retry refresh updates hub). This fails before shared error-state handling.
   - Add a signed-in direct-load browser test to `public-shell.cy.ts` that runs when `CYPRESS_BOS_TEST_SESSION_TOKEN` is supplied (token required at verification): intercept `GET /api/events/active*` as `activeEvent` before visiting, `cy.setCookie("next-auth.session-token", token)`, set viewport `1280x800`, visit `/` with `captureConsole`, assert `[data-cy="home-hub"]` exists, `[data-cy="public-landing"]`/`public-header`/`public-footer` do not exist, wait for hydration, assert no hydration/console errors, assert `[data-cy="sign-out"]` href includes `/api/auth/signout?callbackUrl=`, and assert `@activeEvent.all` length 0 (SSR fetch is reused through hydration; custom `getCachedData` prevents a browser/SSR second request). Requires an active event row, an ADMIN session token, and generated/authorized test token; if those prerequisites cannot be supplied, record the test as unrun/blocked rather than passing verification. Then open the signed-in `Watch Lists` dropdown, click `a[href="/users/me/watch-list"]`, assert pathname `/users/me/watch-list`, wait `@activeEvent`, assert `@activeEvent.all` length 1 (one shared client-navigation fetch), and assert the watch-list `h1` contains `Stinkfest 26` proving the layout and watch-list share one updated active-event entry.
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
     node .output/server/index.mjs > /tmp/bos-server.log 2>&1 &
     SERVER_PID=$!
     trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
     for i in $(seq 1 30); do
       if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then break; fi
       sleep 1
     done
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
     assert_has 'data-cy="public-header"' /tmp/bos-root.html
     assert_has 'data-cy="public-footer"' /tmp/bos-root.html
     assert_lacks 'data-cy="home-hub"' /tmp/bos-root.html
     for html in /tmp/bos-sign-in.html /tmp/bos-install.html /tmp/bos-privacy.html /tmp/bos-404.html; do
       assert_has 'data-cy="public-header"' "$html"
       assert_has 'data-cy="public-footer"' "$html"
       assert_lacks 'data-cy="main-nav-drawer"' "$html"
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

   Expected: `/ 200`, `/sign-in 200`, `/install 200`, `/privacy 200`, `/missing-public-shell-test 404`; any mismatch or failed `assert_has`/`assert_lacks` exits 1. Every signed-out HTML response lacks `api/events/active` and `Unauthenticated`. Signed-in `/` returns 200 with hub markers and no landing/public shell; signed-in `/users/me/watch-list` returns 200 with `Watch List` and no public shell markers. Cypress public-shell (including signed-in cookie direct-load test with token and watch-list client-navigation request count/heading, mandatory landing-to-hub transition count, shared-fetch error retry, route content/status, desktop nav, same-route close, allowed link sets, sign-in/sign-out transitions, hydration/console) + install + pure specs pass. Admin-credentialed `home.cy.ts`/`auth.cy.ts` run when credentials exist; record pending/unrun otherwise.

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
- A signed-out page still sends `/api/events/active`, the shared `useActiveEvent` composable fails to fill the Watch Lists label or keep layout/HomeHub/watch-list state synchronized, session sign-out leaves the signed-in shell active, or same-id refresh/SSR triggers duplicate active-event requests.
- Existing signed-in home tests or auth login/redirect tests regress.
- Public pages report hydration warnings or console errors that cannot be removed within the planned shell/landing scope.
- `#300` merges with conflicting layout or auth-page behavior requiring a product decision.
- The built server returns a public-shell 404 different from expected behavior in a way that requires changing error handling beyond this spec.

## Open gaps

None. Inherited discovery audits remain recorded but are explicitly accepted as deferred for this ticket; the linked hardening follow-up #309 exists.
