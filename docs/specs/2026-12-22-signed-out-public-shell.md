---
title: Give signed-out pages a public shell and explainer landing
status: superseded
date: 2026-12-22
---

# Give signed-out pages a public shell and explainer landing

## Source

- Ticket: [issue #307](https://github.com/dierkens-dev/basement-of-stinkology/issues/307)
- Plan: `docs/plans/2026-12-22-signed-out-public-shell.md` (status `active`)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-22-signed-out-public-shell-round-3.report.json` (`pass`, recommendation `proceed`, confidence 87)
- Glossary and ADRs: `GLOSSARY.md` (`Installed mode`); no new ADR for this reversible shell/landing work
- Discovery: `docs/discoveries/2026-12-22-signed-out-menus-and-public-status.md` candidate 1; deferred hardening follow-up [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309)
- Step body copy confirmed by Chris on 2026-12-22: `Put movies you want to see on the group watchlist.` / `Check what everyone is interested in before movie night.` / `Record what we watched at each event so we remember over the years.`

## Change summary

Add a shared public shell for signed-out pages and a public explainer landing at `/` while leaving signed-in navigation, drawer, footer, and home hub behavior unchanged. The default layout branches on the session: signed-in members keep the existing drawer shell, signed-out visitors get `PublicHeader`, `PublicFooter`, and their page content. `/` becomes public (`auth: false`) and renders `PublicLanding` when signed out or `HomeHub` when signed in. Signed-out pages no longer request `/api/events/active`, render no auth-only drawer markup, and show Add to Home Screen links only when not installed. `/privacy` moves onto the shared shell, its article content unchanged. Auth page contents are not edited. Update the release contract post-release check for the new signed-out `/` behavior.

## Code touchpoints

1. **`src/layouts/default.vue`**
   - Keep `user = computed(() => data.value?.user)` and `const { installed } = useInstalledMode()`.
   - Replace `const { data: activeEvent } = await useFetch("/api/events/active");` at line 11 with a reactive signed-in fetch so signed-out pages make no request and a mounted signed-out layout that later acquires a session fetches the active event once and fills the Watch Lists label:

     ```ts
     import type { ActiveEventResponseData } from "~/features/events/active-event-response";

     const requestFetch = useRequestFetch();
     const { data: activeEvent } = await useAsyncData(
       "layout-active-event",
       () =>
         user.value
           ? requestFetch<{ data: ActiveEventResponseData | null }>(
               "/api/events/active",
             )
           : Promise.resolve({ data: null }),
       { watch: [() => user.value?.id] },
     );
     ```

     Signed-out initial loads resolve `{ data: null }` without calling `/api/events/active`, avoiding Nuxt's hydration rerun/dev warning for a null payload. A later session acquisition on the same mounted layout changes `user.value?.id` from `undefined` to an id, triggering one fetch; repeated visibility refresh with the same user id does not refetch; signing out changes the id to `undefined` and resolves `{ data: null }` without a request. Signed-in SSR still resolves the event for the initial label (`activeEvent?.data?.name`), and existing signed-in error tolerance is unchanged because `useAsyncData` stores errors without throwing. Do not add ad hoc fetch calls elsewhere. No other layout script changes beyond replacing the line 11 fetch with this block.

   - Branch the template root on `user`:
     - `v-if="user"`: keep the existing `<div class="drawer h-full">` markup and all current signed-in navbar, desktop nav, avatar menu, verification alert, slot wrapper, footer, mobile drawer input/side, and admin refresh behavior exactly as today (lines 25-235).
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

2. **`src/components/PublicHeader.vue` (new, root component auto-import)**
   - Script setup:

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

   - Template: a normal-flow `<header>` (not fixed) with `data-cy="public-header"` and a DaisyUI `navbar` container:
     - Brand `NuxtLink` to `/` with `data-cy="public-brand"`, text `Basement of Stinkology`, class `btn btn-ghost normal-case text-xl`, and `@click="closeMenu"` so clicking the brand while already on `/` also closes the mobile menu.
     - Mobile menu `details` with `ref="menu"`, `class="dropdown lg:hidden"`, `data-cy="public-mobile-menu"`. Summary button class `btn btn-square btn-ghost`, `aria-label="Open menu"`, `data-cy="public-nav-menu"`, containing `<v-icon name="px-menu" />` and `<span class="sr-only">Open menu</span>`. Inside `ul.menu.dropdown-content`:
       - If `!installed`: `NuxtLink to="/install" data-cy="nav-install-mobile" @click="closeMenu"` text `Add to Home Screen`.
       - `NuxtLink to="/privacy" data-cy="public-nav-privacy-mobile" @click="closeMenu"` text `Privacy`.
       - `NuxtLink to="/sign-in" data-cy="public-nav-sign-in-mobile" @click="closeMenu"` text `Sign in`.
     - Desktop nav `div.hidden.lg:flex` with `ul.menu.menu-horizontal`:
       - If `!installed`: `NuxtLink to="/install" data-cy="nav-install-desktop"` text `Add to Home Screen`.
       - `NuxtLink to="/privacy" data-cy="public-nav-privacy-desktop"` text `Privacy`.
       - `NuxtLink to="/sign-in" data-cy="public-sign-in"` class `btn btn-primary btn-sm` text `Sign in`.
     - No links to `/events`, `/movies/what-to-watch`, `/users/me/profile`, admin routes, or sign-out. No FAQ or Status links. Use the existing registered `px-menu` icon (`src/plugins/icons.ts:37`).
   - `watch` closes the menu on any client route change; each link also calls `closeMenu` on click so same-route or interrupted navigation closes it. Native `<details>` handles keyboard toggle and focus.

3. **`src/components/PublicFooter.vue` (new)**
   - Template:
     ```html
     <footer
       class="border-t border-base-300 py-4 text-center text-sm"
       data-cy="public-footer"
     >
       <NuxtLink class="link link-hover" to="/" data-cy="public-footer-home">
         Home
       </NuxtLink>
       <span aria-hidden="true"> · </span>
       <NuxtLink
         class="link link-hover"
         to="/privacy"
         data-cy="public-footer-privacy"
       >
         Privacy
       </NuxtLink>
     </footer>
     ```
   - No other links; no signed-out install link in footer.

4. **`src/pages/privacy.vue`**
   - Keep `definePageMeta` `auth: false` and remove `layout: false` (lines 2-5 become `definePageMeta({ auth: false });`). Keep the existing `useHead` title/description unchanged (lines 7-16).
   - Remove the outer `<div class="flex min-h-screen flex-col bg-base-100">`, the duplicate `<header>` (lines 21-30), and duplicate `<footer>` (lines 174-178). Keep the existing `<main class="container mx-auto max-w-3xl flex-1 px-4 py-10"><article class="prose max-w-none"> ... </article></main>` and all article headings, paragraphs, effective date, email link, and line of text unchanged. The default layout now supplies the public shell signed out and app nav signed in.

5. **`src/components/auth/Card.tsx`**
   - Change the root class at line 5 from `card w-full max-w-lg m-auto bg-base-100 shadow-xl border border-neutral` to `card w-full max-w-lg mx-auto my-6 bg-base-100 shadow-xl border border-neutral`. Auth cards remain centered horizontally and gain consistent top/bottom spacing in the non-fixed public shell. No page markup or form behavior changes.

6. **`src/components/PublicLanding.vue` (new)**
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

7. **`src/components/HomeHub.vue` (new) and `src/pages/index.vue`**
   - Move the existing home hub code from `src/pages/index.vue` into `src/components/HomeHub.vue`:
     - Move current script lines 2-60 (imports, `activeRequest`, `watchListResponse`, `retryActiveEvent`, `previewMovies`, `useAuth`/`user`/`canEdit`, `movieYear`) and template lines 63-269 unchanged, including every `data-cy` marker (`home-loading`, `home-error`, `home-no-active-event`, `home-hub`, `home-preview`, etc.).
     - Remove `useHead` from the moved code and remove the blank top-level `useHead`/page metadata; `HomeHub` does not declare page meta and performs the existing active-event and preview fetches only while mounted.
   - Replace `src/pages/index.vue` with:

     ```vue
     <script lang="ts" setup>
     definePageMeta({
       auth: false,
     });

     useHead({
       title: () => "Basement of Stinkology",
     });

     const { data } = useAuth();
     const user = computed(() => data.value?.user);
     </script>

     <template>
       <HomeHub v-if="user" />
       <PublicLanding v-else />
     </template>
     ```

     Keep the existing title function exactly. `HomeHub` and `PublicLanding` are auto-imported root components. With no session, only `PublicLanding` mounts, so no hub fetches run. With a session, only `HomeHub` mounts and all existing hub states/selectors remain. Global auth middleware skips this page because `auth: false`; signed-in users are not redirected and signed-out users get the landing.

8. **`docs/agents/release.md`**
   - Replace line 17 `- Open https://basementofstinkology.app and confirm it reaches the sign-in page.` with:
     `- Open https://basementofstinkology.app signed out and confirm the public landing renders with a working Sign in link; confirm signed-in members still reach the home hub.`
   - No other release contract edits.

9. **`cypress/e2e/public-shell.cy.ts` (new spec)** and any test fixtures/helpers inside it.
   - No changes to auth page files, `nuxt.config.ts`, `src/server`, `prisma`, `public` assets, or existing specs unless a selector conflicts. Existing `install.cy.ts` selectors `nav-install-mobile`, `nav-install-desktop`, `main-nav-drawer`, `sign-in-install-link` and existing home selectors remain supported by the implementation above.

## Data and interface shapes

- No new API endpoints, database models, migrations, query parameters, environment variables, or feature flags.
- Session input: `useAuth().data.value?.user` is the only branch input for layout shell selection and for whether `HomeHub` mounts. `useInstalledMode().installed` is the only input for hiding install links/buttons.
- Public components expose no props or events. `PublicHeader` owns its local `menu` element ref and route watcher; it emits no state to other components. `PublicFooter` is static. `PublicLanding` is static plus installed state. `HomeHub` keeps its existing internal data/state contract and `data-cy` attributes.
- Test-visible selectors:
  - Existing: `nav-install-desktop`, `nav-install-mobile`, `main-nav-drawer`, `sign-out`, `sign-out-mobile`, `home-hub`, `home-loading`, `home-error`, `home-no-active-event`, `home-preview`, etc. Keep all existing `data-cy` values unchanged.
  - New public shell: `public-header`, `public-mobile-menu` (details), `public-nav-menu` (summary), `public-brand`, `public-sign-in`, `public-nav-privacy-desktop`, `public-nav-privacy-mobile`, `public-nav-sign-in-mobile`, `public-footer`, `public-footer-home`, `public-footer-privacy`.
  - New landing: `public-landing`, `public-landing-heading`, `public-landing-intro`, `public-landing-sign-in`, `public-landing-install`, `public-landing-step` (three articles).
- URL shapes: `/`, `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, `/privacy` unchanged. `/` no longer redirects signed-out visitors to `/sign-in`; it renders the landing with HTTP 200. Signed-out unknown routes still return HTTP 404 and now wrap in the public shell.

## Test cases

Write the new tests first and show them failing for the listed reason before implementation. Existing regression specs already pass before the change and must keep passing after it.

1. **Signed-out public shell and links on every public/auth page (new `public-shell.cy.ts`).** Visit each route signed out: `/sign-in`, `/sign-up`, `/password-reset`, `/password-update`, `/sign-in-with-email`, `/email-verified`, `/install`, `/privacy`. For each assert:
   - `[data-cy="public-header"]` and `[data-cy="public-footer"]` are visible.
   - `[data-cy="public-brand"]` has `href="/"`; `[data-cy="public-sign-in"]` and `[data-cy="public-nav-sign-in-mobile"]` have `href="/sign-in"`; `[data-cy="public-nav-privacy-desktop"]`, `[data-cy="public-nav-privacy-mobile"]`, and `[data-cy="public-footer-privacy"]` have `href="/privacy"`; footer Home has `href="/"`.
   - Non-installed mode: `[data-cy="nav-install-desktop"]` and `[data-cy="nav-install-mobile"]` have `href="/install"`.
   - `[data-cy="main-nav-drawer"]`, `[data-cy="sign-out"]`, `[data-cy="sign-out-mobile"]`, and links to `/events` and `/movies/what-to-watch` do not exist.
   - Within `[data-cy="public-header"]` and `[data-cy="public-footer"]`, there are no links to `/sign-up`, `/faq`, `/help`, or `/status`; the only shell navigation links are `/`, `/install` (when not installed), `/privacy`, and `/sign-in`.
   - For each route also request the server-rendered HTML with `cy.request(route)`, assert its `body` does not contain `api/events/active` or `Unauthenticated`, and verify the page renders the public shell markers. The browser intercept alias covers client-initiated requests only; this SSR assertion covers Nitro-side requests.
   - No `/api/events/active` request is made by any of these signed-out page loads. Before implementation this fails: pages have no public header/footer and the layout sends a signed-out active-event request.
2. **Privacy page uses the shared shell and keeps its content.** Visit `/privacy` signed out; assert `[data-cy="public-header"]` and `[data-cy="public-footer"]` exist, there is exactly one `header` element, `article.prose h1` contains `Privacy notice`, the effective date contains `Effective December 22, 2026`, and body text contains `Who is responsible` and `cjdierkens@gmail.com`. Before implementation this fails: the page renders its own header/footer and no `public-header`.
3. **Mobile menu works and closes on link click and outside route change.** At viewport `375x812`, visit `/privacy`:
   - `[data-cy="public-mobile-menu"]` is a `details` element without `open`; `[data-cy="public-nav-menu"]` is visible; desktop `[data-cy="public-nav-privacy-desktop"]` is not visible.
   - Click `[data-cy="public-nav-menu"]`; details gets `open` and mobile privacy and sign-in links are visible.
   - Click `[data-cy="public-nav-sign-in-mobile"]`; path becomes `/sign-in` and details no longer has `open`.
   - On `/sign-in`, open the menu again, then click `[data-cy="public-brand"]` (outside the menu); path becomes `/` and details no longer has `open`.
   - Keyboard: focus `[data-cy="public-nav-menu"]` and press `{enter}`; details gets `open` and the mobile sign-in link is visible and focusable. Press `{enter}` again (or `{space}` on a fresh open) to close; assert the mobile link is no longer visible and details has no `open` attribute.
     Before implementation this fails: no public menu elements exist.
4. **Signed-out 404 uses the public shell.** Request `/missing-public-shell-test` with `failOnStatusCode: false`; assert status 404, response body contains `data-cy="public-header"` and `data-cy="public-footer"`, does not contain `data-cy="main-nav-drawer"`, and does not contain `api/events/active` or `Unauthenticated`. Also visit it in the browser with `failOnStatusCode: false` and assert the public shell renders. Before implementation this fails: there is no public header/footer.
5. **Installed mode hides all install links/buttons on public pages.** Stub `(display-mode: standalone)` matchMedia on `/sign-in` and `/`:
   - On `/sign-in`: `nav-install-desktop`, `nav-install-mobile`, and the old `sign-in-install-link` do not exist; mobile/desktop public nav links and sign-in links still exist.
   - On `/`: `public-landing` exists, `public-landing-install` does not exist, and `public-landing-sign-in` still exists.
     Before implementation this fails: `/` redirects to sign-in and has no landing; public shell links do not exist.
6. **Signed-out `/` renders approved landing copy and links.** Intercept `GET /api/events/active*` and `GET /api/watch-lists/movies*` (alias both). Visit `/` signed out:
   - Status succeeds and URL is `/` (no redirect to `/sign-in`).
   - `[data-cy="public-header"]`, `[data-cy="public-footer"]`, and `[data-cy="public-landing"]` are visible.
   - `[data-cy="public-landing-heading"]` has text `A private movie club for our friends.`
   - `[data-cy="public-landing-intro"]` contains `Basement of Stinkology is where we add movies to the group watchlist` and `keep a log of what we've watched together.`
   - `[data-cy="public-landing-sign-in"]` has `href="/sign-in"`; `[data-cy="public-landing-install"]` has `href="/install"`.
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
   - Add a new session-transition test to `public-shell.cy.ts`: at viewport `1280x800`, intercept `GET /api/events/active*` with `{ body: { data: { name: "Stinkfest 26", slug: "stinkfest-26", year: 2026, isLocked: false, _count: { movieViewing: 1 }, _sum: { runtime: 120 } } } }` as `activeEvent`. Visit `/install` signed out and assert `cy.get("@activeEvent.all").should("have.length", 0)`. Stub `GET /api/auth/session*` with an editor session (same shape as `install.cy.ts:598-611`), trigger `visibilitychange` with `visibilityState = "visible"`, wait for `@session`; wait for `@activeEvent` and assert `cy.get("@activeEvent.all").should("have.length", 1)`. Click the desktop `Watch Lists` summary and assert the dropdown contains `Stinkfest 26`. This fails before the reactive fetch change because the mounted signed-out layout never requests the active event after session acquisition and the label is blank or `Current Event`.
     These existing specs already pass before the change; they are regression guards and the transition test fails before implementation.
10. **SSR smoke checks on built server.** After `pnpm build` and starting `.output/server/index.mjs` with `AUTH_ORIGIN=http://localhost:3000`:

- `GET /sign-in`, `/install`, `/privacy` return HTTP 200; HTML contains `data-cy="public-header"` and `data-cy="public-footer"` and does not contain `data-cy="main-nav-drawer"`.
- `GET /missing-public-shell-test` returns HTTP 404; HTML contains public shell markers and not `data-cy="main-nav-drawer"`.
- `GET /` returns HTTP 200; HTML contains `data-cy="public-landing"`, `data-cy="public-landing-heading"`, `data-cy="public-header"`, and `data-cy="public-footer"`, and does not contain `data-cy="home-hub"`.
- Every signed-out SSR HTML response (`/`, `/sign-in`, `/install`, `/privacy`, and the signed-out 404) contains neither `api/events/active` nor `Unauthenticated`, proving the server did not attempt the active-event fetch or serialize a 403 error for signed-out visitors. Browser-side intercepts in tests 1, 6, and 9 cover client requests only; these SSR assertions cover Nitro-side requests.
- When a signed-in session cookie is available from credentials or an authorized test login, `GET /` with that cookie returns HTTP 200; HTML contains `data-cy="home-hub"` and does not contain `data-cy="public-landing"`, `data-cy="public-header"`, or `data-cy="public-footer"`. If no session cookie can be obtained, record this check as unrun and rely on the updated signed-in direct-load browser assertion and manual QA.
- Existing `GET /manifest.webmanifest` and icon routes still return 200.
  Before implementation the SSR responses redirect or omit the public markers and `/` returns a redirect to `/sign-in`.

## Verification commands

Run from the repo root; do not print secret values.

1. Build and typecheck baseline comparison:

   ```bash
   pnpm build
   pnpm typecheck > /tmp/bos-typecheck.log 2>&1; echo "typecheck exit=$?"
   grep -c "error TS" /tmp/bos-typecheck.log
   if grep -E "src/(layouts/default\.vue|pages/(index|privacy)\.vue|components/(PublicHeader|PublicFooter|PublicLanding|HomeHub)\.vue|components/auth/Card\.tsx)" /tmp/bos-typecheck.log; then
     echo "touched-file type errors"
   else
     echo "no touched-file type errors"
   fi
   ```

   Expected: `pnpm build` exits 0; `pnpm typecheck` exits 1 with no more than the recorded 107 pre-existing errors; the touched-file grep prints `no touched-file type errors` and matches none of `src/layouts/default.vue`, `src/pages/index.vue`, `src/pages/privacy.vue`, `src/components/PublicHeader.vue`, `src/components/PublicFooter.vue`, `src/components/PublicLanding.vue`, `src/components/HomeHub.vue`, or `src/components/auth/Card.tsx`.

2. Built-server SSR smoke and Cypress in one started-server block. `AUTH_ORIGIN` is required for the production build (`.env` does not include it), and the readiness loop waits for `/sign-in` before curling; the `trap` stops the server when the block exits:

   ```bash
   (
     set -a; . ./.env; set +a
     export AUTH_ORIGIN=http://localhost:3000 PORT=3000
     node .output/server/index.mjs > /tmp/bos-server.log 2>&1 &
     SERVER_PID=$!
     trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
     for i in $(seq 1 30); do
       if curl -fsS http://localhost:3000/sign-in >/dev/null 2>&1; then break; fi
       sleep 1
     done
     curl -sS -o /tmp/bos-root.html -w '/ %{http_code}\n' http://localhost:3000/
     curl -sS -o /tmp/bos-sign-in.html -w '/sign-in %{http_code}\n' http://localhost:3000/sign-in
     curl -sS -o /tmp/bos-install.html -w '/install %{http_code}\n' http://localhost:3000/install
     curl -sS -o /tmp/bos-privacy.html -w '/privacy %{http_code}\n' http://localhost:3000/privacy
     curl -sS -o /tmp/bos-404.html -w '/missing-public-shell-test %{http_code}\n' http://localhost:3000/missing-public-shell-test
     grep -q 'data-cy="public-landing"' /tmp/bos-root.html
     grep -q 'data-cy="public-header"' /tmp/bos-root.html
     grep -q 'data-cy="public-footer"' /tmp/bos-root.html
     ! grep -q 'data-cy="home-hub"' /tmp/bos-root.html
     for html in /tmp/bos-sign-in.html /tmp/bos-install.html /tmp/bos-privacy.html /tmp/bos-404.html; do
       grep -q 'data-cy="public-header"' "$html"
       grep -q 'data-cy="public-footer"' "$html"
       ! grep -q 'data-cy="main-nav-drawer"' "$html"
     done
     for html in /tmp/bos-root.html /tmp/bos-sign-in.html /tmp/bos-install.html /tmp/bos-privacy.html /tmp/bos-404.html; do
       ! grep -q 'api/events/active' "$html"
       ! grep -q 'Unauthenticated' "$html"
     done
     if [ -n "${BOS_TEST_SESSION_COOKIE:-}" ]; then
       curl -sS -H "Cookie: $BOS_TEST_SESSION_COOKIE" -o /tmp/bos-root-signed-in.html -w 'signed-in / %{http_code}\n' http://localhost:3000/
       grep -q 'data-cy="home-hub"' /tmp/bos-root-signed-in.html
       ! grep -q 'data-cy="public-landing"' /tmp/bos-root-signed-in.html
       ! grep -q 'data-cy="public-header"' /tmp/bos-root-signed-in.html
       ! grep -q 'data-cy="public-footer"' /tmp/bos-root-signed-in.html
     else
       echo "signed-in SSR smoke not run: no session cookie available"
     fi
     pnpm exec cypress run \
       --spec cypress/e2e/public-shell.cy.ts,cypress/e2e/install.cy.ts,cypress/e2e/active-event-response.cy.ts,cypress/e2e/home-preview.cy.ts
     if [ -n "${CYPRESS_admin_user:-}" ] && [ -n "${CYPRESS_admin_password:-}" ]; then
       pnpm exec cypress run --spec cypress/e2e/home.cy.ts,cypress/e2e/auth.cy.ts
     else
       echo "authenticated Cypress specs not run: admin credentials unavailable"
     fi
   )
   ```

   Expected statuses: `/ 200`, `/sign-in 200`, `/install 200`, `/privacy 200`, `/missing-public-shell-test 404`. All `grep -q` checks exit 0; the `! grep` checks also exit 0, including absence of `api/events/active` and `Unauthenticated` from every signed-out SSR HTML response. If `BOS_TEST_SESSION_COOKIE` is supplied (from an authorized test login; do not print it), signed-in `/` returns 200 and prints hub markers only; otherwise record the signed-in SSR smoke as unrun and rely on the updated signed-in direct-load browser assertion and manual QA. Cypress public-shell, install, active-event-response, and home-preview specs must pass; if admin credentials are absent, record that `home.cy.ts` and `auth.cy.ts` were not run. The trap kills the server on exit.

3. Manual QA checklist after implementation/validation: desktop and mobile public pages (`/`, `/sign-in`, `/install`, `/privacy`), mobile menu open/close/keyboard, installed-mode hiding, signed-out no `/api/events/active` network request, signed-in nav and hub unchanged, and real-device check if available.

## Docs and generated updates

- `docs/agents/release.md:17`: update post-release root check to expect the signed-out public landing with a working Sign in link and the signed-in home hub.
- Ticket #307: record manual QA steps/status and report links during later stages.
- No glossary, ADR, generated files, migrations, or infrastructure changes.
- Existing follow-up ticket #309 covers deferred access and PATCH/DELETE hardening.

## Rollback and stop points

**Rollback:** Revert the release commit; no data or schema exists to migrate. For a code-only rollback, restore `src/layouts/default.vue`, `src/pages/index.vue`, `src/pages/privacy.vue`, `src/components/auth/Card.tsx`, `docs/agents/release.md`, and delete the new components/spec. This restores the signed-in-only `/` redirect and the old privacy header/footer without losing data.

**Stop and route back to plan/spec if:**

- `@sidebase/nuxt-auth` does not expose the session during SSR for `auth: false` `/`, causing signed-in users to see landing markup or hydration mismatches.
- A signed-out layout still sends `/api/events/active`, the reactive `useAsyncData` fetch does not fill the Watch Lists label after session acquisition, or session refresh with the same user id triggers duplicate active-event requests.
- Existing signed-in home tests or auth login/redirect tests regress.
- Public pages report hydration warnings or console errors that cannot be removed within the planned shell/landing scope.
- `#300` merges with conflicting layout or auth-page behavior requiring a product decision.
- The built server returns a public-shell 404 different from expected behavior in a way that requires changing error handling beyond this spec.

## Open gaps

None. Inherited discovery audits remain recorded but are explicitly accepted as deferred for this ticket; the linked hardening follow-up #309 exists.
