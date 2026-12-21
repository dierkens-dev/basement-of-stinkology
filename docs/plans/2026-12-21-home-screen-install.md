---
title: Make the app installable and findable from the home screen
status: active
date: 2026-12-21
---

# Make the app installable and findable from the home screen

## Ticket

[Issue #301](https://github.com/dierkens-dev/basement-of-stinkology/issues/301): Make the app installable and findable from the home screen.

- **Problem:** Andy loses the app unless it stays open in a Chrome tab. Production has no web app manifest, home screen icon, or in-app Add to Home Screen instructions. iOS needs manual Share > Add to Home Screen steps, and an iOS home screen app starts with separate storage so it may ask for a sign-in again.
- **Intended outcome:** A member can add `https://basementofstinkology.app` to a phone home screen with a real icon and name, follow short instructions matched to their device, and reopen the app without keeping a browser tab open. The existing domain stays canonical.
- **Done criteria:** Manifest and icon URLs return 200; the site can be added with the correct icon and name on iOS and Android; launching from the icon opens the app reliably; device-matched instructions are reachable from an obvious place; install UI is hidden in installed mode. Manual QA on real iPhone Safari, Android Chrome, and desktop Chromium remains part of done.

## Scope and non-goals

In scope:

- Static web app manifest with name, short name, `start_url`, standalone display, theme and background colors, and 192px, 512px, and maskable icons.
- 180px `apple-touch-icon` at `/apple-touch-icon.png` and Nuxt head wiring for manifest, icons, app title, and theme color.
- Public `/install` page with short instructions for iPhone, iPad, Android Chrome, and desktop browsers, auto-selecting a device guess while keeping every device reachable.
- Links to `/install` from the sign-in card and from the desktop and mobile nav, hidden in installed mode.
- Optional Chromium install button on `/install` using `beforeinstallprompt`, plus hiding install UI in installed mode.

Non-goals:

- No DNS, Cloud Run domain mapping, or infrastructure changes. `https://basementofstinkology.app` stays canonical.
- No service worker, offline caching, push notifications, or background sync.
- No PWA Nuxt module or new dependency.
- No full Help/FAQ page (candidate 5 stays separate) and no share link or QR code.
- No change to sign-in providers, roles, or Firebase auth storage behavior.
- No dismissible install banner on home or global nav.

## Behavior and systems model

**Actors:** any visitor on `/sign-in`, any signed-in member using desktop or mobile nav, and a member who already launched from a home screen icon.

**Install metadata path:** Nuxt serves static files from `src/public`; the production build copies them to `.output/public`, and the Docker runtime runs `.output/server/index.mjs` (Dockerfile). The manifest lives at `src/public/manifest.webmanifest` and icons under `src/public/icons/`, with `src/public/apple-touch-icon.png` at the root path used by iOS. Global head tags come from `nuxt.config.ts` `app.head`, so they apply to both anonymous and signed-in pages.

**Install instructions path:** `/install` is a Nuxt page with `auth: false`, so the global auth middleware lets both anonymous and signed-in visitors through. The page renders in the existing default layout, which already tolerates no user: the top navbar renders only when `user` exists, and the mobile drawer shows the brand plus app links. The page shows four device sections (iPhone, iPad, Android Chrome, desktop). On the client, it guesses the device from `navigator.userAgent` and for iPad also checks `MacIntel` plus `navigator.maxTouchPoints > 1`. The matched device is selected first and highlighted; all devices stay selectable. With JavaScript disabled the page still lists every section in order.

**Installed mode:** a composable or client helper checks `matchMedia("(display-mode: standalone)")`, `matchMedia("(display-mode: minimal-ui)")`, and the iOS `navigator.standalone` flag. On the server and before mount it returns false, then updates on mount, so SSR output does not mismatch. When true, nav `/install` links, the `/install` link on the sign-in page, and the Chromium install button are hidden. The `/install` page stays reachable by URL and shows only a short "This app is already installed" notice with a link back to the app; the device instruction sections are hidden, matching the ticket manual QA criterion that install instructions do not show inside an installed/standalone app. Accepted limitation: because detection runs on mount, the SSR HTML briefly contains the install links and `/install` device sections until hydration; installed-mode QA checks run after the page settles, and the plan accepts this small pre-hydration flash rather than suppressing SSR UI or adding display-mode CSS.

**Chromium install button:** a client-only listener captures `beforeinstallprompt`, calls `preventDefault`, and stores the event in shared state so it is not lost if the event fires before `/install` mounts. The page shows an Install button only when a stored prompt exists and the app is not in installed mode. Clicking calls `prompt()` and clears the stored prompt after the choice. An `appinstalled` listener clears the prompt and flips installed state. On browsers without `beforeinstallprompt` (iOS Safari, Firefox, desktop Safari) the button is absent and the manual steps stand alone.

**Instructions content:**

- iPhone and iPad Safari: tap Share, scroll to Add to Home Screen, tap Add. On iOS/iPadOS 26 the site opens as a web app by default; if an "Open as Web App" option appears, leave it on. Note that the home screen app has separate storage and may ask you to sign in again.
- Android Chrome: open the three-dot menu, choose Add to home screen or Install app, confirm.
- Desktop Chromium (Chrome, Edge): use the install icon in the address bar or the menu's Install option, or the page's Install button when offered.
- Desktop Safari and Firefox: no install prompt; bookmark the page, or open it in Chrome/Edge to install. On macOS Safari, Add to Dock can also be mentioned as an optional note if the site offers it.

**Failure and recovery paths:**

- Head tags or manifest missing on sign-in page: prevented by global `app.head`; verified by loading `/sign-in` and checking the rendered head.
- Static `.webmanifest` served with the wrong content type: verified against the built server with `curl -I`; if Nitro mis-serves it, replace the static file with a Nitro server route returning `application/manifest+json` while keeping the same URL.
- Unknown or spoofed user agent: default to a neutral state with no matched device, all sections visible and selectable.
- `beforeinstallprompt` never fires: no Install button, manual instructions remain.
- Storage or manifest cached from an earlier build: no prior manifest exists in production, so there is no stale cache. Future icon changes should use new filenames.
- iOS corner masking or transparency: icons are solid backgrounds with padding; verify visually on device.

**System boundary:** static assets and client-side UI only. No server API, database, Prisma, auth provider, or infrastructure changes.

## Approach and tradeoffs

Use plain static assets in `src/public` plus `app.head` wiring in `nuxt.config.ts`, and a small client-side page for instructions. The repo already serves `favicon.ico` and `robots.txt` from `src/public` through Nuxt and the Docker build, and the app is a small Nuxt 3 app with no PWA module. A static manifest and committed PNG icons are the smallest change that meets installability and keeps the deploy path untouched.

Tradeoff: no offline behavior because there is no service worker. Chromium installability no longer requires a service worker, and the group needs an icon and reopen path, not offline use. Tradeoff: device detection is a best-effort guess; showing every section keeps wrong guesses harmless. Tradeoff: hiding install links in installed mode means a user cannot reach `/install` from nav inside the home screen app, which is intended; the reference page stays at its URL.

The instructions live on one public page rather than a modal or inline sign-in block. Sign-in is where an unauthenticated member lands after following the domain, so linking from the sign-in card covers Andy's "how do I find it again" moment, and the nav link covers signed-in members on a browser tab. Modelling the shared Chromium prompt in client state avoids the event-firing-before-page-mount problem on direct visits to `/install`.

## Decisions

Human-confirmed in round 1 (2026-12-21):

1. **Icon artwork:** redraw the existing blue `#1c4f82` rounded square with white "bos" as a clean source and export 512px, 192px, and 180px `apple-touch-icon` PNGs with a solid background. Reason: preserves current brand, iOS ignores transparency, and the repo has no other artwork. Human decision.
2. **App names:** manifest `name` is "Basement of Stinkology", `short_name` is "Stinkology", and iOS `apple-mobile-web-app-title` is "Stinkology". Reason: full name is too long under an icon, and "Stinkology" is more recognizable than "BOS". Human decision.
3. **Instructions placement:** one public `/install` page linked from the sign-in card and desktop/mobile nav, with matched instructions for iPhone, iPad, Android Chrome, and desktop browsers. No dismissible banner. Reason: covers the anonymous return path and signed-in nav without adding another surface; full Help/FAQ remains candidate 5. Human decision.
4. **Chromium button and installed mode:** show a custom Install button on `/install` only when `beforeinstallprompt` fires, hide install links and button in installed mode, and record "Installed mode" in `GLOSSARY.md`. Reason: the optional button is small if scoped to the install page, and hiding UI in installed mode avoids a dead affordance. Human decision.
5. **Theme colors:** `theme_color` brand blue `#1c4f82`, `background_color` white `#ffffff`, and the same blue for iOS status bar/meta theme color. Reason: matches the favicon and light theme base. Human decision.

Agent-recorded routine choices:

- Static `manifest.webmanifest` and PNG icons in `src/public`; no PWA module and no new dependency. Routine reversible choice.
- `start_url` and `scope` are `/`; `display` is `standalone`; `prefer_related_applications` is omitted (or false). Routine; matches current root entry point and the ticket.
- Also ship a 512px maskable icon with the logo inside the safe zone, listed as a separate `purpose: "maskable"` entry. Routine; avoids Android cropping the rounded-square icon.
- Icons exported with a committed SVG source under `src/public/icons/` or generated once by a script; SVG is not referenced by the manifest. Routine; PNGs are what browsers consume and keep the source easy to re-export.
- Device sections are plain content blocks with client-side selection, not a new component library pattern. Routine.
- Use `auth: false` on `/install` because `@sidebase/nuxt-auth` returns early from the global middleware when page meta has `auth: false`. Routine, verified in the installed module.
- No glossary terms beyond "Installed mode"; no ADRs because every choice is additive and easily reversed.

## Rejected alternatives

- **`@vite-pwa/nuxt` or a service worker:** adds a dependency, generated manifest, and caching behavior the group does not need. Rejected for a small private app.
- **Dismissible install prompt on home or a global banner:** adds state and nag surface without evidence it helps; nav plus sign-in link is enough. Rejected by human decision.
- **Full Help/FAQ page in this ticket:** candidate 5, better written after other flows settle. The ticket only requires install instructions.
- **Changing DNS or Cloud Run domain mapping:** production domain already works; explicitly constrained out.
- **Trying to keep iOS home screen storage in sync with Safari:** platform behavior, not controllable without auth redesign. Instructions warn about the possible second sign-in instead.
- **Raster-only source icon:** hard to re-export cleanly at 180/192/512 and future maskable sizes. Rejected in favor of a small SVG source plus exported PNGs.

## Repo facts

- `src/public` contains only `favicon.ico` and `robots.txt`. The favicon is a 48px blue `#1c4f82` rounded square with white "bos" text (inspected 2026-12-21).
- `nuxt.config.ts` sets `srcDir: "./src"`, `modules` without a PWA module, and has an existing `app.head` block with the Umami analytics script (from HEAD `992bf63`). Existing per-page `useHead({ title })` calls are in `src/pages/sign-in.vue:17` and other pages. Slice 1 must extend the existing `app.head` object and preserve the analytics script.
- `src/app.vue` renders `NuxtLayout` and `NuxtPage`; `src/layouts/default.vue` shows the desktop navbar only when `user` exists (`v-if="user"`), has desktop links at lines 49-82 and mobile drawer links at lines 170-190, and fetches user/active event. Adding nav links touches both lists.
- `src/pages/sign-in.vue` uses `definePageMeta({ auth: { unauthenticatedOnly: true } })` and has `AuthCardLinks` with Sign Up and Reset Password links at lines 77-85; an install link fits inside `AuthCardLinks` or next to it.
- `src/pages/sign-in.vue` and sign-up routes are reachable anonymously; `/` redirects to sign-in in production per the ticket evidence.
- `@sidebase/nuxt-auth` global middleware (`node_modules/.../dist/runtime/middleware/auth.mjs`) returns immediately when `to.meta.auth === false`, so a public page can opt out.
- Tailwind/DaisyUI theme primary is `#1c92f2` and neutral is `#161827` (`tailwind.config.js`), but the favicon brand blue is `#1c4f82`.
- `Dockerfile` copies `.output` from the build and runs `pnpm start` (`.output/server/index.mjs`); Nuxt copies `src/public` into `.output/public` (confirmed by a baseline `pnpm build` on 2026-12-21 showing `favicon.ico` and `robots.txt` there).
- `oh-vue-icons` is registered in `src/plugins/icons.ts`; new icons would need an import if used, or existing icons like `px-link`, `px-forward`, `px-plus`, `px-menu` can be reused.
- Test baseline on 2026-12-21: `pnpm build` passes; `pnpm typecheck` fails with 110 pre-existing `error TS` lines across components, forms, moviedb generated services, and event page, including 11 in `src/server/lib/moviedb/services/DefaultService.ts` and 11 in `src/features/movies/lib/moviedb/services/DefaultService.ts`. Do not attribute those to this ticket; compare against the baseline error list.
- Cypress setup has one spec `cypress/e2e/auth.cy.ts` that needs `admin_user`/`admin_password` env and a running app. `cypress.config.ts` exists; a no-auth install spec runs headless with `pnpm exec cypress run --spec cypress/e2e/install.cy.ts` (or `pnpm run e2e -- --spec cypress/e2e/install.cy.ts`). The `package.json` `cypress` script opens the interactive runner, so it is not the headless command.
- No plan, specs, or glossary existed for this ticket before this run; this run creates the plan and `GLOSSARY.md`, and the write-plan report is written at handoff after the plan challenge. Another concurrent ticket's artifacts exist (`docs/plans/2026-12-21-make-sign-in-recoverable.md`, `docs/reports/write-plan-2026-12-21-make-sign-in-recoverable.report.json`, and `docs/adr/0001-google-sign-in-via-nextauth-oauth.md` for #300); this plan writes no ADR.

## Slices

### Slice 1: Installable manifest, icons, and head metadata

- **Value:** A member can add the site to a phone home screen and see the correct name and icon, even before any instruction page exists.
- **Scope:** Create icon source and export `src/public/icons/icon-192.png`, `src/public/icons/icon-512.png`, `src/public/icons/icon-512-maskable.png`, and `src/public/apple-touch-icon.png` (180px). Add `src/public/manifest.webmanifest` with name "Basement of Stinkology", short_name "Stinkology", `start_url: "/"`, `scope: "/"`, `display: "standalone"`, theme `#1c4f82`, background `#ffffff`, 192/512 `any` icons, and 512 maskable icon. Extend the existing `app.head` block in `nuxt.config.ts` (keeping the Umami analytics script) with: manifest link, apple-touch-icon link, meta theme-color, apple-mobile-web-app-title "Stinkology", and iOS web app capable/status bar meta.
- **Behavior and failure paths:** Manifest and icon URLs serve 200 with expected content types. If the built server serves `.webmanifest` as octet-stream, move it to a Nitro route at the same path. No standalone-mode UI yet.
- **Acceptance criteria:** Manifest contains every required field and references existing icon files; icons have the right pixel dimensions and solid backgrounds; `/manifest.webmanifest`, `/apple-touch-icon.png`, and each icon URL return 200; rendered `/sign-in` head includes manifest, apple-touch-icon, theme-color, and app title tags.
- **Verification:** `pnpm build`; start `.output/server/index.mjs` on a local port; `curl -sSI` each URL and check status and `Content-Type`; parse manifest JSON with `node -e` and assert required keys and icon files; check dimensions with `sips -g pixelWidth -g pixelHeight`; load `/sign-in` locally and inspect head with `curl`. No new typecheck errors beyond the 110-line baseline. Manual: add to home screen on iPhone Safari and Android Chrome, confirm icon/name and launch.
- **Docs updates:** None beyond the plan; icon export commands or source noted in the change description.
- **Depends on:** None.
- **Rollback or stop:** Delete manifest and icons and remove only the added install metadata entries from `app.head`, keeping the Umami analytics script. Stop if icon artwork needs owner review before committing.

### Slice 2: Public install instructions, nav and sign-in entries, Chromium button, and installed-mode hiding

- **Value:** A member who lands on sign-in or uses the app in a browser tab can find short steps for their device, and installed users no longer see install prompts.
- **Scope:** Add `src/pages/install.vue` with `auth: false`, device-matched sections for iPhone, iPad, Android Chrome, and desktop browsers, the iOS second sign-in note, and an installed-mode notice that hides the device sections. Add client device detection and shared `beforeinstallprompt`/`appinstalled` state (plugin or composable), installed-mode detection helper, and the Install button on `/install`. Add "Add to Home Screen" links to `src/pages/sign-in.vue` and both desktop and mobile nav in `src/layouts/default.vue`, hidden in installed mode. Add a no-auth Cypress spec `cypress/e2e/install.cy.ts` covering the page, metadata URLs, links, device matching, installed-mode hiding, prompt button, and console/hydration errors using client stubs.
- **Behavior and failure paths:** Anonymous visits to `/install` render without redirect; unknown user agent shows all device sections with no matched highlight; no `beforeinstallprompt` means no Install button; standalone, minimal-ui, or iOS standalone mode hides nav `/install` links, the `/install` link on the sign-in page, and the Install button after mount with no SSR hydration error and replaces `/install` step sections with the already-installed notice; `appinstalled` clears the prompt, hides the button, and switches to the installed-mode notice; JavaScript disabled still shows all sections on `/install` in a browser tab.
- **Acceptance criteria:** `/install` returns 200 without signing in and from inside the app; all four device sections are present and the matched one is selected first; sign-in card and both nav variants link to `/install`; nav `/install` links, the sign-in page `/install` link, and `/install` device sections are absent after hydration when `display-mode: standalone`, `minimal-ui`, or iOS standalone is reported; Install button appears only with a captured prompt and calls `prompt()`; no new console errors or hydration warnings.
- **Verification:** `pnpm build` and `pnpm dev` or built server; `curl -sSI /install` returns 200 without auth. Add `cypress/e2e/install.cy.ts` and run it headless with `pnpm exec cypress run --spec cypress/e2e/install.cy.ts` (or `pnpm run e2e -- --spec cypress/e2e/install.cy.ts`). The spec must assert: manifest and icon URLs return 200 with expected content type; `/sign-in` links to `/install` and `/install` renders without auth with all four device sections; iPhone, Android, desktop, and iPad user agents select the matching section first (iPad via `MacIntel` platform with `maxTouchPoints > 1`); an unknown user agent selects none and still shows all sections; optionally assert the mobile nav `/install` link without auth, and assert both desktop and mobile nav `/install` links when signed in (existing `auth.cy.ts` credentials or stubbed session state); the Install button is absent before any `beforeinstallprompt` event; `onBeforeLoad` stubs for `matchMedia("(display-mode: standalone)")`, `minimal-ui`, and `navigator.standalone` hide nav `/install` links and the sign-in page `/install` link (not sign-in itself), hide the Install button, and show only the installed notice on `/install`; dispatching `beforeinstallprompt` with a stubbed `prompt()` shows the Install button, clicking calls `prompt()`, and dispatching `appinstalled` hides it; assert no unexpected console errors and no hydration warnings. Run existing `cypress/e2e/auth.cy.ts` if credentials are available; check baseline typecheck diff for touched files. Manual device QA per ticket checklist (iPhone Safari, iPad Safari, Android Chrome, desktop Chromium, installed-mode hiding after load, launch from icon, sign in again on iOS if prompted, reach What to Watch) covers real browser behavior that stubs cannot prove.
- **Docs updates:** `GLOSSARY.md` already records "Installed mode"; update this plan file (`docs/plans/2026-12-21-home-screen-install.md`) if implementation details change. No write-plan report update is required during the slice.
- **Depends on:** Slice 1 for working manifest and icons when testing real installs.
- **Rollback or stop:** Remove `/install`, links, plugin/composable, and Cypress spec; slice 1 stays useful. Stop if production `.webmanifest` content type cannot be fixed without infra changes.

## Risks and stop points

- **Icon look needs eyes:** the exported artwork should be checked before deploy; stop for owner review if the redrawn "bos" drifts from the favicon. iOS masks corners and ignores transparency, so all icons use solid backgrounds with padding.
- **Manifest serving:** if the production server or proxy rewrites or mis-types `/manifest.webmanifest`, the install check fails. Verify built output locally and after deploy; fallback is a Nitro route at the same path.
- **Device QA cannot be automated:** iPhone Safari, Android Chrome, and desktop Chromium installs need a human with devices. The plan covers automated URL and content checks; ticket manual QA stays open until done.
- **iOS separate storage:** signing in again on the installed app is expected; instructions name it instead of hiding it. No auth change in this ticket.
- **Hydration and event timing:** standalone detection and `beforeinstallprompt` are client-only; guard with mount and shared state so SSR HTML stays stable. The accepted tradeoff is a brief pre-hydration flash of install links or `/install` device sections inside an installed app; installed-mode QA runs after load.
- **Caching:** new URLs have no old cache; later icon changes need new filenames to avoid stale home screen icons.
- **Existing typecheck noise:** 110 pre-existing errors mean typecheck cannot be a clean gate; compare touched files against the baseline instead.
- **No domain changes:** infrastructure is untouched; if production domain mapping ownership affects HTTPS serving, that is outside repo and out of scope.

## Open questions

None blocking. Remaining manual QA needs real iPhone Safari, Android Chrome, and desktop Chromium devices, and the owner should glance at the generated icon before it ships.

## Follow-up candidates

- Link to the home-screen instructions from the Help/FAQ page if candidate 5 ships | Source: docs/plans/2026-12-21-home-screen-install.md (issue #301 follow-up)
