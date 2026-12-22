---
title: Make the app installable and findable from the home screen
status: active
date: 2026-12-21
Supersedes: docs/specs/2026-12-21-home-screen-install-review-1.md
---

# Make the app installable and findable from the home screen

## Source

- Ticket: [Issue #301](https://github.com/dierkens-dev/basement-of-stinkology/issues/301)
- Plan: `docs/plans/2026-12-21-home-screen-install.md` (status: active, approved 2026-12-21; challenge round 5 pass, confidence 88)
- Glossary and ADRs: `GLOSSARY.md` entry "Installed mode"; no ADR written.

## Change summary

Add a static web app manifest, home screen icons, and Apple/theme head metadata so the live site installs with the name "Basement of Stinkology" (short name "Stinkology") and the blue `bos` icon. Add a public `/install` page with short device-specific instructions, link it from the sign-in card and desktop/mobile nav while hiding install UI in installed mode, and show a custom Install button on `/install` when Chromium fires `beforeinstallprompt`.

## Code touchpoints

### Slice 1: manifest, icons, head metadata

- **`src/public/manifest.webmanifest` (new):** exact JSON:
  ```json
  {
    "name": "Basement of Stinkology",
    "short_name": "Stinkology",
    "start_url": "/",
    "scope": "/",
    "display": "standalone",
    "display_override": ["standalone"],
    "theme_color": "#1c4f82",
    "background_color": "#ffffff",
    "icons": [
      {
        "src": "/icons/icon-192.png",
        "sizes": "192x192",
        "type": "image/png",
        "purpose": "any"
      },
      {
        "src": "/icons/icon-512.png",
        "sizes": "512x512",
        "type": "image/png",
        "purpose": "any"
      },
      {
        "src": "/icons/icon-512-maskable.png",
        "sizes": "512x512",
        "type": "image/png",
        "purpose": "maskable"
      }
    ]
  }
  ```
- **`src/public/icons/icon.svg` (new, source only):** 512x512 SVG, full-bleed `#1c4f82` background, bold white lowercase text `bos` centered in the canvas. Not referenced by the manifest.
- **`src/public/icons/icon-192.png` (new):** 192x192 PNG rendered from the source artwork with QuickLook (`qlmanage -t -s 512`, which honors `text-anchor="middle"`) then `sips -z 192 192`; solid `#1c4f82` background, white `bos` centered with left and right ink margins differing by at most 3px, no transparency.
- **`src/public/icons/icon-512.png` (new):** 512x512 PNG rendered the same way from `icon.svg`; same design with left and right ink margins differing by at most 6px (QuickLook metrics measured 50px vs 46px).
- **`src/public/icons/icon-512-maskable.png` (new):** 512x512 PNG rendered with QuickLook from a temporary SVG variant with full-bleed `#1c4f82` background and `bos` centered and scaled to fit inside the central 80% safe zone; left and right ink margins differ by at most 6px and all ink stays inside the central 80% safe circle.
- **`src/public/apple-touch-icon.png` (new):** 180x180 PNG from the same centered 512 render resized with `sips -z 180 180`; solid `#1c4f82` background, white `bos` with left and right ink margins differing by at most 3px, no transparency (iOS applies its own mask).
- **`nuxt.config.ts` (`defineNuxtConfig` `app.head`):** extend the existing `app.head` object (currently has the Umami `script` array at HEAD `992bf63`) without removing or changing the script. Add:
  - `link`: `{ rel: "manifest", href: "/manifest.webmanifest" }`, `{ rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" }`.
  - `meta`: `{ name: "theme-color", content: "#1c4f82" }`, `{ name: "apple-mobile-web-app-title", content: "Stinkology" }`, `{ name: "apple-mobile-web-app-capable", content: "yes" }`, `{ name: "apple-mobile-web-app-status-bar-style", content: "default" }`.
- **Fallback only if built-server check fails:** replace `src/public/manifest.webmanifest` with `src/server/routes/manifest.webmanifest.ts` that sets `Content-Type: application/manifest+json` and returns the same JSON. Do not add this route unless the static file is served with the wrong content type.

### Slice 2: install instructions, entry links, installed mode, Chromium prompt

- **`src/utils/device.util.ts` (new):**
  - `export type DeviceKey = "iphone" | "ipad" | "android" | "desktop";`
  - `export function detectDevice(userAgent: string, platform: string, maxTouchPoints: number): DeviceKey | null`:
    - iPad: `/iPad/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)`.
    - iPhone: `/iPhone|iPod/i.test(userAgent)`.
    - Android: `/Android/i.test(userAgent)`.
    - Desktop: `/(Windows NT|Macintosh|X11|CrOS)/i.test(userAgent)` (after the mobile checks).
    - Otherwise `null`.
- **`src/composables/useInstalledMode.ts` (new):**
  - `export function isInstalledMode(): boolean`: returns false when `import.meta.client` is false; otherwise true when `window.matchMedia("(display-mode: standalone)").matches`, `window.matchMedia("(display-mode: minimal-ui)").matches`, or `(window.navigator as Navigator & { standalone?: boolean }).standalone === true` is true.
  - `export function useInstalledMode()`: returns `{ installed }` where `installed` is a module-level shared `Ref<boolean>` starting `false`. Keep module-level once-per-app guards (`let initialized = false; let listenerBound = false;`). On mount, if `!initialized` set `installed.value = isInstalledMode()` and `initialized = true`; if `!listenerBound` add the `window` `appinstalled` listener that sets `installed.value = true` and set `listenerBound = true`. Both guards are client-only (`import.meta.client`), so repeated component mounts neither re-read display mode nor add duplicate listeners. Because the ref is module-level, pages mounted after `appinstalled` via same-document navigation (such as `/sign-in`) see `installed.value === true`.
- **`src/composables/useInstallPrompt.ts` (new):**
  - `export interface BeforeInstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>; }`
  - Module-level `const deferredPrompt = shallowRef<BeforeInstallPromptEvent | null>(null)` using explicit imports from `vue`.
  - `export function setInstallPrompt(event: BeforeInstallPromptEvent | null): void` sets `deferredPrompt.value`.
  - `export function useInstallPrompt()` returns `{ canInstall: ComputedRef<boolean>, isPrompting: Ref<boolean>, promptInstall: () => Promise<void> }`. Use local `const isPrompting = ref(false)` inside the composable. `canInstall` is `deferredPrompt.value !== null`. `promptInstall`: return immediately when `isPrompting.value` is true or `deferredPrompt.value` is null; otherwise set `isPrompting.value = true`, capture the current event, run `try { await event.prompt(); await event.userChoice; } catch {} finally { if (deferredPrompt.value === event) deferredPrompt.value = null; isPrompting.value = false; }`. Clear the stored prompt on accepted, dismissed, or rejected prompt outcomes so the spent event never leaves a dead button; swallow prompt rejection to avoid an unhandled promise rejection.
- **`src/plugins/install-prompt.client.ts` (new):** client-only plugin that calls `window.addEventListener("beforeinstallprompt", event => { event.preventDefault(); setInstallPrompt(event as BeforeInstallPromptEvent); })` and `window.addEventListener("appinstalled", () => setInstallPrompt(null))`.
- **`src/pages/install.vue` (new):**
  - `definePageMeta({ auth: false })`; `useHead({ title: () => "Add to Home Screen - Basement of Stinkology" })`.
  - Uses `useInstalledMode()` and `useInstallPrompt()`.
  - Renders `<h1>Add Basement of Stinkology to your home screen</h1>` and intro `Install the app to open it from your home screen without keeping a browser tab open.`
  - When `installed` is true after mount: render `<div data-cy="already-installed" class="alert alert-info">This app is already installed. Open it from your home screen or app list.</div>` and `<NuxtLink to="/" data-cy="installed-home-link">Go to the app</NuxtLink>`. Do not render device sections or the Install button.
  - Otherwise render:
    - `<button v-if="canInstall" type="button" class="btn btn-primary" data-cy="install-button" :disabled="isPrompting" @click="promptInstall">Install app</button>`.
    - Device cards in an array with keys `iphone`, `ipad`, `android`, `desktop`, each with `data-cy="install-device-${key}"`, a title, and `<ol>` steps:
      - `iphone` / `ipad` title `iPhone (Safari)` / `iPad (Safari)`; steps: `Tap the Share button in Safari.`; `Scroll down and tap Add to Home Screen.`; `Tap Add.`; note `On iOS and iPadOS 26 the site opens as a web app by default. If you see Open as Web App, leave it on. The home screen app has separate storage and may ask you to sign in again.`
      - `android` title `Android (Chrome)`; steps: `Open the Chrome menu (three dots).`; `Tap Add to home screen or Install app.`; `Confirm by tapping Add or Install.`
      - `desktop` title `Desktop browser`; steps: `Chrome or Edge: click the install icon in the address bar or choose Install from the browser menu. You can also use the Install app button above when it appears.`; `Safari or Firefox: bookmark this page, or open it in Chrome or Edge to install. On macOS Safari you can also try File > Add to Dock.`
    - `matchedDevice = ref<DeviceKey | null>(null)` set on mount from `detectDevice(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)`.
    - `orderedDevices`: when `matchedDevice` is non-null, place the matching card first then the other three in fixed order `iphone`, `ipad`, `android`, `desktop`; when null, keep fixed order.
    - The matching card gets `ring-2 ring-primary` and `data-matched="true"`; non-matching cards get `data-matched="false"` and do not have `ring-2` or `ring-primary`. Matching card includes `<span data-cy="matched-device-badge">Recommended for your device</span>`. When `matchedDevice` is null, all four cards have `data-matched="false"`, no card has `ring-2` or `ring-primary`, no card has `data-matched="true"`, and no badge is rendered. All four cards stay visible in every state.
- **`src/layouts/default.vue`:** make the user reactive so the stubbed client session refresh renders the navbar: change `const user = data.value?.user;` to `const user = computed(() => data.value?.user);` (import `computed` explicitly or rely on Nuxt auto-import). Add `const { installed } = useInstalledMode();` in script. Add:
  - Desktop horizontal nav after the Events `<li>`: `<li v-if="!installed"><NuxtLink to="/install" data-cy="nav-install-desktop">Add to Home Screen</NuxtLink></li>`.
  - Mobile drawer after the What to Watch `<li>`: `<li v-if="!installed"><NuxtLink to="/install" data-cy="nav-install-mobile">Add to Home Screen</NuxtLink></li>`.
- **`src/pages/sign-in.vue`:** add `const { installed } = useInstalledMode();` in script. Inside `AuthCardLinks`, after the Reset Password link, add `<template v-if="!installed"><span>or</span><NuxtLink class="link hover:link-primary" to="/install" data-cy="sign-in-install-link">Add to Home Screen</NuxtLink></template>` so both the separator and link disappear in installed mode. Do not change the sign-in form or auth call.
- **`cypress/e2e/install.cy.ts` (new):** tests in Test cases below.

## Data and interface shapes

- Manifest JSON shape is fixed above; all icon `src` values are root-relative strings pointing at files in `src/public` copied to `.output/public` by `pnpm build`.
- `DeviceKey = "iphone" | "ipad" | "android" | "desktop"`.
- `BeforeInstallPromptEvent` extends DOM `Event` with `prompt(): Promise<void>` and `userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>`.
- `useInstalledMode(): { installed: Ref<boolean> }`.
- `useInstallPrompt(): { canInstall: ComputedRef<boolean>; isPrompting: Ref<boolean>; promptInstall: () => Promise<void> }`.
- No API routes, Prisma models, database rows, auth providers, or environment variables change. `manifest.webmanifest` is a new public static route, unless the conditional Nitro fallback route `src/server/routes/manifest.webmanifest.ts` is required by the built-server content-type check.

## Test cases

All tests live in `cypress/e2e/install.cy.ts` and run against a server at `http://localhost:3000` without requiring credentials. Each test must fail before implementation.

1. **Manifest and icons served correctly:** `cy.request("/manifest.webmanifest")` has status 200 and response header `content-type` containing `application/manifest+json`; `cy.request("/apple-touch-icon.png")`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/icon-512-maskable.png` each have status 200 and `content-type` containing `image/png`.
2. **Manifest contents match the install contract:** fetch `/manifest.webmanifest` and assert `name === "Basement of Stinkology"`, `short_name === "Stinkology"`, `start_url === "/"`, `scope === "/"`, `display === "standalone"`, `display_override` equals `["standalone"]`, `theme_color === "#1c4f82"`, `background_color === "#ffffff"`, and `icons` equals exactly `[{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }, { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }]`.
3. **Exact head metadata and preserved analytics on anonymous pages:** `cy.visit("/sign-in")` and assert in the rendered head: `link[rel="manifest"]` has `href="/manifest.webmanifest"`; `link[rel="apple-touch-icon"]` has `href="/apple-touch-icon.png"` and `sizes="180x180"`; `meta[name="theme-color"]` has `content="#1c4f82"`; `meta[name="apple-mobile-web-app-title"]` has `content="Stinkology"`; `meta[name="apple-mobile-web-app-capable"]` has `content="yes"`; `meta[name="apple-mobile-web-app-status-bar-style"]` has `content="default"`; a script with `src` containing `analytics.dierkens.dev/script.js` exists. Also assert `cy.request("/sign-in")` body contains `analytics.dierkens.dev/script.js`.
4. **`/install` is public and has all sections:** `cy.request({ url: "/install", followRedirect: false })` returns 200 with no redirect and its HTML body contains `data-cy="install-device-iphone"`, `data-cy="install-device-ipad"`, `data-cy="install-device-android"`, and `data-cy="install-device-desktop"` in that DOM order, with no `data-matched="true"` in the SSR HTML, so all four cards are server-rendered without JavaScript in fixed order; `cy.visit("/install")` stays at `/install`, shows the h1, has all four `[data-cy=install-device-iphone|ipad|android|desktop]`, and has no `[data-cy=install-button]` before a prompt event.
5. **iPhone user agent matches iPhone first:** visit `/install` with `navigator.userAgent` stubbed to an iPhone Safari string; assert `install-device-iphone` has `data-matched="true"`, has classes `ring-2` and `ring-primary`, and is the first device card in DOM order, exactly one `[data-matched="true"]` exists, exactly one `[data-cy=matched-device-badge]` is visible, and the other three cards have `data-matched="false"` and do not have classes `ring-2` or `ring-primary`.
6. **iPad user agents match iPad first and touch boundary is respected:** three visits. (a) Literal iPad Safari UA (`Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) ... Safari`), `navigator.platform` `"iPad"`, `maxTouchPoints` `5`: assert `install-device-ipad` has `data-matched="true"`, classes `ring-2` and `ring-primary`, is first, exactly one matched card and one badge exist, and other cards have `data-matched="false"` with no ring classes. (b) Macintosh Safari UA (`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ... Safari`), `navigator.platform` `"MacIntel"`, `maxTouchPoints` `5`: assert `install-device-ipad` is matched first with `ring-2`/`ring-primary`, exactly one matched card and one badge exist, and `install-device-desktop` has `data-matched="false"` with no ring classes. (c) Same macOS Safari UA, `navigator.platform` `"MacIntel"`, `maxTouchPoints` `1`: assert `install-device-desktop` is matched first and `install-device-ipad` has `data-matched="false"`.
7. **Android and desktop user agents match their sections first:** two visits with an Android Chrome UA and a desktop Chrome UA assert `install-device-android` and `install-device-desktop` respectively are first with `data-matched="true"`, have classes `ring-2` and `ring-primary`, exactly one matched card and one badge exist, and other cards have `data-matched="false"` and no `ring-2`/`ring-primary` classes.
8. **Unknown user agent has no match and shows all sections:** visit `/install` with `navigator.userAgent` stubbed `"Unknown"`; assert all four device cards exist in DOM order `iphone`, `ipad`, `android`, `desktop`, every card has `data-matched="false"`, no card has `data-matched="true"`, no card has classes `ring-2` or `ring-primary`, and no badge exists.
9. **Sign-in page links to install:** unauthenticated `cy.visit("/sign-in")` shows `[data-cy=sign-in-install-link]` with `href="/install"`; clicking navigates to `/install`.
10. **Mobile nav install link without auth:** on `/install` while unauthenticated, `[data-cy=nav-install-mobile]` exists with `href="/install"` inside the drawer menu.
11. **Desktop and mobile nav links when signed in without real credentials:** stub the client session endpoint with `cy.intercept("GET", "/api/auth/session*", { statusCode: 200, body: { user: { id: "test-editor", email: "editor@example.com", name: "Editor", role: "EDITOR", emailVerified: true, avatar: null } } }).as("session")`. Visit `/install`, wait for the page mounted, then trigger the auth refresh by dispatching `visibilitychange` on `document` while `visibilityState` is `"visible"` (the installed `@sidebase/nuxt-auth` plugin refreshes the session on visible window focus). Wait for `@session`, assert `[data-cy="sign-out"]` exists (proving the signed-in navbar rendered after the reactive refresh), then assert both `[data-cy=nav-install-desktop]` and `[data-cy=nav-install-mobile]` exist with `href="/install"`. Then `cy.visit("/install", { onBeforeLoad(win) { stub matchMedia standalone true } })`, wait for `[data-cy=already-installed]`, trigger `visibilitychange` again, wait for `@session`, assert `[data-cy="sign-out"]` exists, and assert both `[data-cy=nav-install-desktop]` and `[data-cy=nav-install-mobile]` do not exist.
12. **Installed mode hides install UI and steps (standalone display mode):** visit `/install` with `window.matchMedia` stubbed to return `matches: true` only for `(display-mode: standalone)`; after mount assert `[data-cy=already-installed]` exists, `[data-cy=installed-home-link]` exists with `href="/"`, no device cards exist, no `[data-cy=install-button]` exists, and `[data-cy=nav-install-mobile]` does not exist. Visit `/sign-in` with the same stub: `[data-cy=sign-in-install-link]` does not exist and the email/password form still renders.
13. **Installed mode minimal-ui and iOS standalone:** repeat test 12 twice, stubbing `(display-mode: minimal-ui)` true and stubbing `navigator.standalone` true; both hide `[data-cy=nav-install-mobile]` and `[data-cy=sign-in-install-link]` and show `[data-cy=already-installed]` on `/install`.
14. **Chromium prompt button lifecycle and shared installed state (same-document navigation):** visit `/sign-in` unauthenticated and assert `[data-cy=sign-in-install-link]` exists. Click it to navigate client-side to `/install` (same app instance), assert `[data-cy=install-button]` is absent. Dispatch a cancelable `beforeinstallprompt` event with a stubbed `prompt()` (Cypress alias `promptStub`) and `userChoice` resolved to `{ outcome: "accepted", platform: "web" }`; assert the dispatched event has `defaultPrevented === true` and `[data-cy=install-button]` appears. Click it and assert `promptStub` was called once and the button disappears. Dispatch a second cancelable prompt event, assert `defaultPrevented === true` and the button appears again, then dispatch `appinstalled`; assert the button disappears and `[data-cy=already-installed]` appears. Use `cy.go("back")` to return to `/sign-in` through same-document history navigation and assert `[data-cy=sign-in-install-link]` does not exist (shared installed state survived the route change). Dispatch a third `beforeinstallprompt` event while on `/sign-in`, then `cy.go("forward")` back to `/install` and assert `[data-cy=install-button]` remains absent because installed mode gates the button even with a captured prompt.
15. **Prompt captured before `/install` mounts persists:** visit `/sign-in` without auth, dispatch a cancelable `beforeinstallprompt` event with a stubbed `prompt()` and `userChoice`, assert `defaultPrevented === true`, then click `[data-cy=sign-in-install-link]` to navigate client-side to `/install` (same app instance, so the client plugin captured the event before the page mounted). Assert `[data-cy=install-button]` is visible on `/install` without dispatching another prompt event.
16. **No hydration warnings or new console errors:** capture `console.warn` and `console.error` calls on `/sign-in` unauthenticated as the baseline set of normalized first arguments, then capture them on `/install` in a normal visit and in a standalone-mode visit. Assert every `/install` warning/error message is in the `/sign-in` baseline set (no new console output), assert none matches `/hydration/i`, and assert no uncaught exception reaches Cypress.
17. **Icon pixels, dimensions, opacity, centering, and safe zone:** load `/apple-touch-icon.png`, `/icons/icon-192.png`, `/icons/icon-512.png`, and `/icons/icon-512-maskable.png` into an in-browser `Image` and canvas. Assert natural dimensions are 180x180, 192x192, 512x512, 512x512. Assert every pixel has alpha 255, proving fully opaque backgrounds, and assert all four corner pixels have RGB `#1c4f82` (28, 79, 130). Scan pixels with near-white RGB (each channel > 200) and assert ink exists. Assert the left and right ink margins differ by at most 6px for 512px icons (icon-512 and maskable) and at most 3px for 192px and 180px icons. For `/icons/icon-512-maskable.png`, compute the maximum Euclidean distance of any near-white ink pixel from the canvas center (256, 256) and assert it is at most 204.8px (the central 80% safe-zone radius).
18. **Dismissed prompt outcome and prompt rejection recovery:** visit `/install` and dispatch a cancelable `beforeinstallprompt` event with stubbed `prompt()` and `userChoice` resolved `{ outcome: "dismissed", platform: "web" }`. Click `[data-cy=install-button]`, assert `prompt()` was called once, the button disappears, and `[data-cy=already-installed]` does not exist. Dispatch a fresh prompt event and assert the Install button appears again. Click it with a prompt whose `prompt()` rejects; assert the button disappears, no uncaught exception reaches Cypress, and another fresh prompt event still shows the button.
19. **Prompt double-click is guarded while in flight:** visit `/install` and dispatch a cancelable prompt event whose `prompt()` resolves immediately and whose `userChoice` is a pending promise whose resolver is stored on `window`. In one `cy.get('[data-cy="install-button"]').then(($btn) => { ... })` callback, invoke two synchronous native clicks on the same task before Vue flushes the `disabled` attribute (`const el = $btn[0] as HTMLButtonElement; el.click(); el.click();`); assert `prompt()` was called once (the second click returns through the in-flight guard while the button is not yet disabled in the DOM). After Vue flushes, assert the button is disabled while `userChoice` is pending. Resolve `userChoice` with `dismissed`; assert the button disappears and a fresh prompt event shows a working enabled button.

## Verification commands

Run from the repo root on Node 22 / pnpm 10.

1. Build and start the built server on a spare port with the local env loaded and `AUTH_ORIGIN` set:
   ```bash
   pnpm build
   set -a
   . ./.env
   set +a
   PORT=3100 HOST=127.0.0.1 AUTH_ORIGIN=http://127.0.0.1:3100 node .output/server/index.mjs &
   ```
2. Manifest and icon status/type/dimensions:
   ```bash
   curl -sSI http://127.0.0.1:3100/manifest.webmanifest
   curl -sSI http://127.0.0.1:3100/apple-touch-icon.png
   curl -sSI http://127.0.0.1:3100/icons/icon-192.png
   curl -sSI http://127.0.0.1:3100/icons/icon-512.png
   curl -sSI http://127.0.0.1:3100/icons/icon-512-maskable.png
   curl -sSI http://127.0.0.1:3100/install
   sips -g pixelWidth -g pixelHeight src/public/apple-touch-icon.png src/public/icons/icon-192.png src/public/icons/icon-512.png src/public/icons/icon-512-maskable.png
   curl -sf http://127.0.0.1:3100/manifest.webmanifest | node -e 'let b="";process.stdin.on("data",d=>b+=d).on("end",()=>{const m=JSON.parse(b);const icons=[{src:"/icons/icon-192.png",sizes:"192x192",type:"image/png",purpose:"any"},{src:"/icons/icon-512.png",sizes:"512x512",type:"image/png",purpose:"any"},{src:"/icons/icon-512-maskable.png",sizes:"512x512",type:"image/png",purpose:"maskable"}];if(m.name!=="Basement of Stinkology"||m.short_name!=="Stinkology"||m.start_url!=="/"||m.scope!=="/"||m.display!=="standalone"||JSON.stringify(m.display_override)!==JSON.stringify(["standalone"])||m.theme_color!=="#1c4f82"||m.background_color!=="#ffffff"||JSON.stringify(m.icons)!==JSON.stringify(icons))process.exit(1)})'
   ```
   Expected: every `curl -sSI` line is `200`; manifest `Content-Type` contains `application/manifest+json`; PNG responses contain `image/png`; `/install` has no `Location` redirect; `sips` reports 180x180, 192x192, 512x512, 512x512.
3. Head tags and preserved analytics on the built server:
   ```bash
   curl -s http://127.0.0.1:3100/sign-in | grep -E 'manifest.webmanifest|apple-touch-icon.png|theme-color|apple-mobile-web-app-title|analytics.dierkens.dev'
   ```
   Expected: all five patterns appear.
4. Typecheck baseline comparison (repo already has 110 pre-existing TS errors):
   ```bash
   pnpm typecheck 2>&1 | grep -E 'src/pages/install.vue|src/pages/sign-in.vue|src/layouts/default.vue|src/composables/useInstalledMode|src/composables/useInstallPrompt|src/plugins/install-prompt.client|src/utils/device.util|nuxt.config.ts|cypress/e2e/install.cy.ts|src/server/routes/manifest.webmanifest.ts'
   ```
   Expected: no output (no new errors in touched or new files).
5. Cypress install spec against a dev or built server on port 3000:
   ```bash
   pnpm dev
   pnpm exec cypress run --spec cypress/e2e/install.cy.ts
   ```
   Expected: all install tests pass with 0 failing and 0 pending. Stop the port 3100 server and dev server afterward.
6. Optional regression when credentials exist:
   ```bash
   pnpm exec cypress run --spec cypress/e2e/auth.cy.ts
   ```
   Expected: existing auth test passes unchanged.
7. Manual device QA per ticket #301 checklist: iPhone Safari, iPad Safari, Android Chrome, desktop Chromium, manifest/icons 200, install instructions hidden in installed mode after load, launch from icon opens app, sign in again if iOS prompts, reach What to Watch.

## Docs and generated updates

- The implementation change description (commit message or PR body) notes the icon source file `src/public/icons/icon.svg` and the one-time export method: render centered 512px PNGs with QuickLook (`qlmanage -t -s 512 -o <dir> src/public/icons/icon.svg`), render the maskable variant from a temporary SVG variant with the mark scaled to the safe zone using the same command, then resize copies with `sips -z 192 192`, `sips -z 180 180`, and `sips -z 512 512`. Do not use `sips -s format png` directly on SVG because it shifts centered text.
- `GLOSSARY.md` already has "Installed mode"; no change needed unless wording drifts.
- Update `docs/plans/2026-12-21-home-screen-install.md` only if implementation uncovers a real behavior difference (stop and route to planning instead of changing behavior in code).
- No generated files, migrations, environment variables, Prisma changes, or infrastructure edits.
- Post-deploy check: confirm `https://basementofstinkology.app/manifest.webmanifest`, `/apple-touch-icon.png`, and the three `/icons/*.png` URLs return 200 with the expected content types.

## Rollback and stop points

- **Slice 1 rollback:** delete the new manifest, icons, and `apple-touch-icon.png`, and delete `src/server/routes/manifest.webmanifest.ts` if the conditional Nitro fallback route was added; remove only the added `link` and `meta` entries from `nuxt.config.ts` `app.head`, preserving the Umami `script` array. Existing favicon and analytics stay.
- **Slice 2 rollback:** delete `src/pages/install.vue`, `src/utils/device.util.ts`, `src/composables/useInstalledMode.ts`, `src/composables/useInstallPrompt.ts`, `src/plugins/install-prompt.client.ts`, and `cypress/e2e/install.cy.ts`; remove the install links and the added `useInstalledMode()` call/import from `src/layouts/default.vue` and `src/pages/sign-in.vue` (or revert those files to their pre-Slice-2 state), restoring `const user = data.value?.user;` in `src/layouts/default.vue` if the reactive user change is not otherwise needed. Slice 1 stays useful.
- **Stop and return to planning if:** built server serves `/manifest.webmanifest` with the wrong content type beyond the specified Nitro route fallback, icon artwork needs owner redesign, the default layout's anonymous render on `/install` exposes a new auth/API failure that changes behavior, or any acceptance criterion conflicts with current code.

## Open gaps

None. Manual real-device QA and post-deploy header checks remain planned validation work per the approved plan, not planning gaps.
