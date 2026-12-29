# Responsive design audit, 2026-12-27

Production audit of `https://basementofstinkology.app` (`v1.5.24`, main `a870c27`) in headless Chromium (Cypress Electron) across public and signed-in surfaces.

## Scope

- Public routes: `/`, `/faq`, `/install`, `/privacy`, `/sign-in` (including `?error=CredentialsSignin`), `/sign-up`, `/password-reset`, `/sign-in-with-email`, `/password-update`, `/email-verified`, and a signed-out 404.
- Signed-in routes as a temporary verified ADMIN: `/`, `/events`, `/events/point-stink`, `/events/the-return-of-jake-gyllenhands`, `/events/Stink2025`, `/movies/what-to-watch`, `/users/me/watch-list`, `/users/me/default-watch-list`, `/users/me/profile`, `/admin/users`.
- 17 modal routes at 320x568, 768x1024, and 1280x800: add event, lock/unlock/set active, upload backdrop, log movie, edit/remove movie, add/remove watch list movie, add movie from What to Watch, profile edit/upload avatar, and admin invite/edit/send verification/delete.
- Viewports: 320x568, 360x640 (header and drawer spot checks), 375x812, 375x667 (drawer), 768x1024, 1024x768, 1100x800, 1200x800, 1279x800, and 1280x800.
- Interactions: open/scroll mobile public menu and signed-in drawer, desktop navbar and avatar dropdown, scroll-to-bottom on long pages, focus reveal of movie-card controls, and Add Movie / Log Movie search results with a live TMDB query.
- Temporary production audit data was limited to one verified ADMIN account and five seeded watch-list rows. Cleanup deleted 5 watch-list rows, 1 Prisma user, and 1 Firebase user, with zero remaining. No member-list screenshots were retained.

## Findings

### High: signed-in desktop navbar wraps and covers content at 1024 to 1200px

At 1024, 1100, and 1200px wide, the signed-in navbar wraps to two rows. Its fixed height is 129px while page content starts at 76px (64px `pt-16` plus 12px container padding), so the navbar covers the top 53px of every signed-in page. On `/` the event title is cut off; on `/movies/what-to-watch` the page heading and toggle are behind the navbar. At 1279 and 1280px the navbar stays on one row but is still 80px tall against the 64px content offset, leaving a 4px overlap.

Where: `src/layouts/default.vue:64`, `:80`, `:86`, `:182`, and `:232`. The desktop nav switches on at `lg` (1024px) with the brand, Watch Lists dropdown, What to Watch, Events, FAQ, Add to Home Screen, and avatar. The fixed navbar height is not tied to the `pt-16`/`mt-16` offsets.

Fix direction: keep the drawer nav until `xl` (1280px), or compact the desktop bar at `lg` (shorter brand, hide or move Add to Home Screen) and reserve the actual header height with a sticky header layout or a measured CSS variable instead of `pt-16`.

### High: signed-in mobile drawer clips bottom items on short screens

On 320x568, 360x640, and 375x667 the bottom of the signed-in drawer is off-screen. The drawer side is `position: fixed` with `height: 100vh` and `mt-16`, placing its top at 64px and its bottom 64px below the viewport.

- 320x568: drawer bottom is 632px; maximum scroll is 64px, and Sign Out still ends at 616px, 48px below the viewport.
- 360x640: drawer bottom is 704px; content fits the panel so maximum scroll is 0; Sign Out spans 647px to 680px and is fully off-screen.
- 375x667: drawer bottom is 731px; maximum scroll is 0; Sign Out is half cut off at the bottom edge.
- 375x812: all items are reachable.

This affects shorter phones and landscape phone heights. Sign Out is the first item lost, and any item below it becomes unreachable.

Where: `src/layouts/default.vue:232`.

Fix direction: make the drawer height `calc(100dvh - 4rem)` (or `top-16 bottom-0`), keep `overflow-y: auto` on the panel, and verify 320x568, 360x640, 375x667, 375x812, and a landscape height.

### High: Add Movie and Log Movie search results overflow horizontally at every width

Searching for `star` in both movie-search modals produces a 3234px wide results list (`ul`), with 3226px wide result buttons, inside modal boxes that are 320px, 375px, or 512px wide. The release year lands around x=3337 to 3374, and the overview text is cut at the modal edge. This happens at 320, 375, 768, and 1280px. The modal box's computed horizontal overflow lets the panel scroll sideways instead of wrapping the rows.

Where: identical markup in `src/components/movie/AddMovie.vue:149-186` and `src/pages/events/[slug]/log-movie.vue:152-189`.

Fix direction: constrain the list and rows with `w-full max-w-full`, keep the poster and year columns fixed, allow the middle column to shrink and wrap or clamp the overview to two lines, and add a layout assertion that each result row and list stays within the modal width. Apply the same fix to both components.

### High: public header brand overflows narrow phones

At 320px wide the `Basement of Stinkology` brand link in the public header is 300px wide starting at x=68, ending at x=368. Every public route tested then has a document scroll width of 368px instead of 320px, creating horizontal page scroll and clipping the brand. At 360px it still overflows by 8px. At 375px it fits with 7px to spare.

Where: `src/components/PublicHeader.vue:17-20` and `:68-76`.

Fix direction: allow the brand to shrink below `sm`, for example smaller text and padding, a flexible `min-w-0` container with truncation, or hide the wordmark below a small breakpoint. Recheck 320, 360, and 375px on every public page.

### Medium: sign-in auth card and action links are cramped on phones and inputs are narrow on larger screens

The auth card spans the full viewport width at 320 and 375px with no outer margin or padding, so it touches both edges. At 320px the three action links wrap to a 63px tall block and break labels across lines with orphaned `or` separators. At 768 and 1280px the card's inner content is 448px wide but the email and password inputs are fixed at 320px, narrower than the Google button and links above and below them. The `Add to Home Screen` link also wraps to two lines at 375px.

Where: `src/components/auth/Card.tsx:5` (`w-full max-w-lg mx-auto my-6`, no page padding), `src/components/auth/CardLinks.tsx:5` (`flex gap-1`, no wrapping rules), and `src/components/Input.tsx:44` (`input` without `w-full`).

Fix direction: add horizontal page padding or `mx-4` around the auth card, let the action links wrap as whole items with `flex-wrap items-center justify-center gap-x-2` or stack them on small screens, and give inputs `w-full` inside their flex column. Verify the normal sign-in, error state, password reset, and email sign-in cards at 320, 375, 768, and 1280px.

### Medium: movie-card edit and remove controls are hidden until hover or focus and use 32px targets

On `/events/the-return-of-jake-gyllenhands` and `/users/me/watch-list` the edit and remove controls start at `display: none`. Focusing the card reveals them, but the two buttons are 32x32px, below the 44px touch target guideline. On touch screens there is no hover path, and tap-to-focus behavior needs a real device check. This matches the earlier discovery note that touch discoverability was unverified.

Where: `src/pages/events/[slug].vue:241`, `:250`, `:263` and `src/pages/users/me/watch-list.vue:59`, `:68`.

Fix direction: expose an always-visible overflow or actions button on coarse pointers or small screens, or make the card footer controls visible by default on mobile. Increase the hit area to at least 44px while keeping the visual icon compact.

### Medium: fixed floating action buttons overlap page content

The fixed bottom-right action buttons sit over other content while scrolling.

- On `/events` at 375px, scrolled to the bottom, the Add Event button overlaps the playlist iframe corner.
- On `/admin/users` at 320 and 1280px, the invite button overlaps table rows and the actions area.
- On `/movies/what-to-watch` at 320px, the Add Movie button floats over card text.
- On event detail pages, up to four 48px fixed buttons span 228px of a 320px viewport.

Where: `src/pages/events/index.vue` (fixed add button), `src/pages/movies/what-to-watch.vue:79`, `src/pages/users/me/watch-list.vue:28`, `src/pages/events/[slug].vue:112` and `:151`, and `src/pages/admin/users.vue` (fixed invite button).

Fix direction: reserve bottom padding equal to the button area on affected pages, move the event actions into a toolbar or bottom sheet on mobile, and avoid overlaying the admin table actions and embedded playlist.

### Low: event card stats scroll horizontally at 320px

On `/events` at 320px each card's `.stats` block has a 254px client width and 277px scroll width, producing a 23px nested horizontal scroll inside every event card. The labels are still mostly visible, so this is small-phone polish. Consider vertical stats below `sm` or tighter stat padding.

Where: `src/pages/events/index.vue` stats block in each event card.

### Low: several touch targets are under 44px

Examples measured at 320/375px: event title links 29px high, home active-event title 36px, `Open What to Watch` 32px high, profile upload-avatar button 32x32px, event/watch-list edit and remove buttons 32x32px, What to Watch add buttons 40x40px, and sign-in action links 42px high. The What to Watch toggle is 40x24px inside a larger clickable label. Raise the icon buttons and toggles to at least 44px effective hit area.

### Observation: full-width poster cards make long lists tall on phones

`MovieCard` uses one column below `sm` (`basis-full`), so at 375px each poster is about 375x562px. The viewed-event page is 17,594px tall and What to Watch is 12,132px tall in the test data. Nothing overflows, but a two-column grid or capped poster height on phones would reduce scrolling. This is a design tradeoff, not a layout failure.

## What passed

- No page-level horizontal overflow on signed-in routes at 320, 375, 768, 1024, and 1280px.
- All 17 modal routes stayed within the viewport at 320x568, 768x1024, and 1280x800; long titles wrapped and the avatar file input fit at 320px.
- Public mobile menu opened and stayed within the viewport at 320 and 375px.
- Signed-in drawer fit the width at 320, 375, and 768px; width was not the problem, only the short-height cutoff above.
- FAQ, privacy, install, landing, and auth body content wrapped cleanly; inputs use 16px font size so iOS does not auto-zoom.
- Admin users table stays inside its page with an intentional horizontal scroll container (754px table inside 320 and 375px viewports).
- Avatar dropdown stayed within the viewport at 1024 and 1280px, including a long email address.
- Auto-focused movie cards reveal edit/remove controls at 375px.
- The full signed-in drawer fits at 375x812.

## Limitations

- Headless Electron/Chromium at simulated viewports, not physical iOS Safari or Android Chrome.
- No virtual keyboard, notch, safe-area, or landscape phone sweep beyond the short-height drawer checks.
- Dark theme and installed PWA mode were not audited.
- Live production data was used only for layout checks; temporary account and seeded watch-list rows were removed afterward.
