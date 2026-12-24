---
title: Fix Remove Movie modal close links
status: active
date: 2026-12-23
---

# Fix Remove Movie modal close links

## Ticket

[Issue #312](https://github.com/dierkens-dev/basement-of-stinkology/issues/312): Fix Remove Movie modal close links to return to the event or watch list.

- **Problem:** Both Remove Movie dialogs send backdrop and Close Modal clicks to `/admin/users` instead of the page that opened the dialog. Event removal should return to `/events/[slug]` and watch-list removal to `/users/me/watch-list`. Non-admin editors can also hit the `/admin` gate and get an unauthorized response.
- **Intended outcome:** Backdrop clicks and Close Modal links return to the correct parent page and match the Cancel buttons. Neither dialog links to `/admin/users`.
- **Done criteria:** Backdrop clicks from each Remove Movie dialog land on the correct parent page; neither dialog links to `/admin/users`; Cancel, Escape, and Confirm behavior stays unchanged; targeted regression coverage is added; `pnpm build` succeeds and verification is recorded.
- **Discovery:** `docs/discoveries/2026-12-23-post-public-shell-member-follow-ups.md` candidate 3 (ranked 2). Latest challenge round is `pass` with recommendation `proceed` and confidence 90 (`docs/reports/challenge-artifact-discovery-2026-12-23-post-public-shell-member-follow-ups-round-3.report.json`). No required audits are missing. Signed-in production QA was not part of discovery and remains a verification item.

## Scope and non-goals

**In scope:**

- Change the event Remove Movie backdrop link from `/admin/users` to the event parent path `/events/${slug}`.
- Change the watch-list Remove Movie backdrop link from `/admin/users` to `/users/me/watch-list`.
- Add one Cypress regression spec covering the backdrop and Close Modal path for both dialogs, including the absence of `/admin/users` links in either dialog.

**Non-goals:**

- No change to Cancel links, Escape handling, Confirm/delete behavior, toasts, dialog markup, styles, or focus behavior.
- No change to admin user modals, which legitimately return to `/admin/users`.
- No change to other event, watch-list, profile, add-movie, add-event, lock, unlock, active-event, or upload-backdrop modals.
- No change to `/admin` server middleware or authorization, no API change, and no Prisma schema or data migration.
- No cleanup of the trailing slash in `src/pages/events/add-event.vue` or other unrelated modal-routing cleanup.
- No work on #311 member page states, #309 access hardening, #308 Help/FAQ, or other backlog items.

## Behavior and systems model

**Actors:** signed-in verified editor or admin opening a Remove Movie route from an event page or own watch-list page. Existing focus behavior puts initial focus on Confirm; no actor or permission changes.

**Event Remove Movie route:** `/events/[slug]/remove-movie?id=<viewingId>`. The page reads `slug` from `useRoute().params` and loads `/api/movie-viewings/${query.id}` (`src/pages/events/[slug]/remove-movie.vue:6-12`). The backdrop link sits in `.modal-backdrop` at `:68-70`; it currently points at `/admin/users` and must point at `/events/${slug}`, matching Cancel at `:54` and `escapeDialog(path)` at `:46`. Confirm still calls `DELETE /api/movie-viewings/${query.id}`, navigates to `/events/${slug}`, and refreshes `${slug}/movies` (`:15-35`).

**Watch-list Remove Movie route:** `/users/me/watch-list/remove-movie?id=<watchListMovieId>`. The page loads `/api/users/me/watch-list/movies/${id}` (`src/pages/users/me/watch-list/remove-movie.vue:8-14`). The backdrop link at `:66-68` currently points at `/admin/users` and must point at `/users/me/watch-list`, matching Cancel at `:52` and `escapeDialog(path)` at `:43`. Confirm still deletes the watch-list row and navigates to `/users/me/watch-list` (`:17-32`).

**Failure and recovery paths:**

- Both pages use top-level `await useFetch` (`src/pages/events/[slug]/remove-movie.vue:10-12`; `src/pages/users/me/watch-list/remove-movie.vue:12-14`), so the dialog and its backdrop do not render until the fetch settles. If the fetch resolves without a record or with an error, the modal box is behind `v-if` and only the dialog and backdrop link render; the backdrop must still point at the correct parent so a member can leave. Do not change fetch semantics or assume the backdrop renders while the request is pending.
- Clicking the backdrop link now follows a normal NuxtLink route to the parent page. The dialog closes because the route changes.
- The previous `/admin/users` target matched `src/server/middleware/auth.ts:5-26`: unauthenticated requests get 403 (`:14-19`), and ADMINS-only paths reject a non-admin editor (`:21-27`). Pointing at the parent removes that admin-gate failure.
- Cancel and Escape already resolve to the same parent paths via explicit links and `escapeDialog` (`src/utils/escapeDialog.ts:1-6` computes the path before the last slash). Confirm still removes the record exactly as before.
- No session, API, database, cookie, or feature-flag behavior changes.

**System boundary:** two Vue page templates plus one Cypress end-to-end spec. No server, API, data, infrastructure, or auth changes.

## Approach and tradeoffs

**Chosen approach:**

1. In `src/pages/events/[slug]/remove-movie.vue`, change the backdrop link at `:69` to `:to="`/events/${slug}`"` (same destination as Cancel at `:54`).
2. In `src/pages/users/me/watch-list/remove-movie.vue`, change the backdrop link at `:67` to `to="/users/me/watch-list"` (same destination as Cancel at `:52`).
3. Add `cypress/e2e/remove-movie-modal.cy.ts` following the existing `requireAdmin`-style credential skip and `cy.login` pattern. Stub the modal fetch endpoints with small fixtures, assert both backdrop links have the expected text and `href` and that no link in the dialog points to `/admin`, verify the Cancel `href` stays correct, then click the backdrop link and assert the parent pathname. Keep the source change to the two `to` targets only.

**Tradeoffs:**

- Explicit parent links mirror Cancel and `escapeDialog` instead of `router.back()` or browser history navigation. Direct visits to a modal route and loaded tabs still return to a known parent, and tests assert a deterministic path.
- Keep the fix page-local instead of extracting a shared modal backdrop component or helper. A shared component would touch unrelated modals and tests for a two-line bug.
- Do not add `data-cy` attributes to the source links; the ticket says change only the two backdrop `to` targets. Cypress can locate the link by `.modal-backdrop a` and text.
- One new spec covers both Remove Movie dialogs rather than extending `events.cy.ts`, since the watch-list modal is not part of the events playlist. It uses credential-gated tests like existing authenticated specs and skips cleanly without local admin credentials.
- No glossary term or ADR is needed: "Remove Movie" is ordinary UI copy, and the change is a routine, reversible bug fix with no new domain concept or hard-to-reverse choice.

## Decisions

No human product, scope, behavior, or hard-to-reverse decisions were open; ticket #312 and the existing Cancel and Escape destinations settle the behavior. Agent-recorded routine choices:

1. **Mirror Cancel destinations:** event backdrop goes to `/events/${slug}` and watch-list backdrop goes to `/users/me/watch-list`. Reason: same deterministic parent as Cancel and `escapeDialog`.
2. **Dynamic event path from route state:** use the existing `slug` route param for the event link; use the literal path for the watch list. Reason: those are the existing parent routes used by entry links and Confirm navigation (`src/pages/events/[slug].vue:152-158`; `src/pages/users/me/watch-list.vue:61-67`).
3. **One new Cypress spec:** `cypress/e2e/remove-movie-modal.cy.ts` with a `requireAdmin` credential guard and API stubs. Reason: repo has Cypress and no unit-test runner; one spec regresses both dialogs without touching existing specs.
4. **No test-only source attributes:** locate `.modal-backdrop a` and Cancel by role/text instead of adding `data-cy` markers. Reason: respects the ticket constraint to change only the two backdrop targets in source.
5. **Leave other modals and middleware alone:** admin modals correctly return to `/admin/users`, and relaxing `/admin` would be a security regression. Reason: fix the wrong destinations at the page layer.
6. **No glossary or ADR edits:** no new domain term, no durable architectural decision; revert is simple.

## Rejected alternatives

- **Use `router.back()` or a click handler calling `navigateTo` history back:** depends on browser history, can leave the app or do nothing on a direct modal load, and is harder to assert than an explicit parent link.
- **Extract a shared modal/backdrop component or helper:** rewrites several working modals and tests for a two-link bug; out of scope.
- **Relax `/admin` server middleware for editors:** weakens an existing authorization boundary to hide a wrong client link; rejected.
- **Redirect editors away from `/admin/users`:** keeps the wrong destination and touches admin behavior; rejected.
- **Change Cancel, Escape, or Confirm while editing the backdrop link:** they already return to the correct parent and work; keep them untouched to keep the diff small.
- **Static source-string test or new unit runner:** does not exercise navigation and adds tooling; Cypress already covers browser navigation.
- **Fix `/events/` trailing slash in `add-event.vue` in the same change:** unrelated cleanup and not reported broken; leave it out.
- **Bundle #311 member page state work:** separate selected ticket and much larger surface; #312 should ship independently.

## Repo facts

- `src/pages/events/[slug]/remove-movie.vue:68-70` renders `<div class="modal-backdrop bg-black bg-opacity-30"><NuxtLink to="/admin/users">Close Modal</NuxtLink></div>`; Cancel at `:54` is `:to="`/events/${slug}`"`; Escape at `:46` calls `escapeDialog(path)`; Confirm navigates to `/events/${slug}`at`:27-29`.
- `src/pages/users/me/watch-list/remove-movie.vue:66-68` renders the same wrong `/admin/users` backdrop link; Cancel at `:52` is `/users/me/watch-list`; Escape at `:43` calls `escapeDialog(path)`; Confirm navigates to `/users/me/watch-list` at `:24-26`.
- `src/utils/escapeDialog.ts:1-6` computes `parentPath = path.substring(0, path.lastIndexOf("/"))` and navigates there. On `/events/[slug]/remove-movie` that is `/events/[slug]`; on `/users/me/watch-list/remove-movie` that is `/users/me/watch-list`.
- Entry links already open these modal routes with the row id: event page `src/pages/events/[slug].vue:152-158` uses `/events/${slug}/remove-movie?id=...`; watch-list page `src/pages/users/me/watch-list.vue:61-67` uses `/users/me/watch-list/remove-movie?id=...`.
- `src/server/middleware/auth.ts:5-26` covers `/api` and `/admin` paths, returns 403 without a session (`:14-19`), and requires `ADMIN` for `/admin` paths (`:21-27`).
- Admin user modals intentionally use `/admin/users`: `src/pages/admin/users/delete.vue:58`, `invite-user.vue:100`, `edit.vue:124`, `send-verification-email.vue:64`. A grep of all `Close Modal` links shows the other event, watch-list, profile, and add-movie modals already target their correct parents; `src/pages/events/add-event.vue:107` uses `/events/` and is left unchanged.
- Cypress login helper: `cypress/support/commands.ts:14-26` uses `Cypress.env("admin_user")` and `Cypress.env("admin_password")`; existing specs guard authenticated tests with a `requireAdmin` helper and `this.skip()` (`cypress/e2e/events.cy.ts:3-7`; `cypress/e2e/add-movie.cy.ts:8-12,48-52`). `cy.intercept` stub examples are at `cypress/e2e/events.cy.ts:31-33` and `cypress/e2e/add-movie.cy.ts:57-58`.
- Cypress config uses `baseUrl: "http://localhost:3000"` (`cypress.config.ts:4-10`); `pnpm e2e` runs `cypress run` (`package.json:9`). CI runs Pulumi deploys only, with no test, lint, or typecheck step (`docs/agents/release.md` Commands and Observability notes).
- No existing plan covers #312 (`docs/plans` has only home-event-hub, home-screen-install, and signed-out-public-shell plans). No open PR covers this change (`gh pr list --state open` was empty during discovery).
- Worktree base is `9d40945` (`v1.5.16-2-g9d40945`). The worktree is currently on detached HEAD at `9d40945`, and no local or remote named branch exists for #312; create or check out a named branch (for example `opencode/312-remove-movie-modal-close-links`) before committing. The five discovery and report files for 2026-12-23 are present as untracked files and belong with this ticket record; keep them out of code commits unless the stage asks for docs.
- This worktree has no `node_modules`, so the test baseline was not rerun during planning. The 2026-12-22 #307 plan recorded `pnpm build` exit 0 and `pnpm typecheck` exit 1 with 107 pre-existing errors at `5006cb3`; rerun after `pnpm install` during implementation and check that touched files add no errors beyond that baseline.

## Slices

### Slice 1: Point both Remove Movie backdrops at their parent pages with regression coverage

- **Value:** Editors and admins can close either Remove Movie dialog by tapping the backdrop or Close Modal and land back on the event or their watch list instead of `/admin/users` or an unauthorized admin route.
- **Scope:** Change only the two backdrop `to` targets in `src/pages/events/[slug]/remove-movie.vue:69` and `src/pages/users/me/watch-list/remove-movie.vue:67`; add `cypress/e2e/remove-movie-modal.cy.ts` with credential guard, API stubs, and assertions for both dialogs.
- **Behavior and failure paths:**
  - Event modal at `/events/stinkfest-26/remove-movie?id=viewing-1`: backdrop link text is `Close Modal`, `href` is `/events/stinkfest-26`; Cancel has the same `href`; no link inside the dialog points to `/admin`; clicking the backdrop lands on pathname `/events/stinkfest-26`.
  - Watch-list modal at `/users/me/watch-list/remove-movie?id=watch-1`: backdrop link text is `Close Modal`, `href` is `/users/me/watch-list`; Cancel has the same `href`; no link inside the dialog points to `/admin`; clicking the backdrop lands on pathname `/users/me/watch-list`.
  - Modal data fetch resolves with no record or an error: the modal box is absent (`v-if`) but the dialog and backdrop link still render with the correct `href`; no admin link appears. Both pages use top-level `await useFetch`, so the dialog does not render before the fetch settles; do not assume a pending-state render or change fetch behavior.
  - Confirm still calls the existing DELETE routes and navigates to the same parent paths; Escape still uses `escapeDialog(path)`; Cancel links unchanged. Verify via existing code inspection and manual QA, and if practical assert one Escape path in the new spec.
  - Without local `CYPRESS_admin_user`/`CYPRESS_admin_password`, the authenticated tests skip explicitly and the run records that limitation rather than claiming pass.
- **Acceptance criteria:** Both backdrop links have the correct target and text; clicking each returns to the correct parent page; neither dialog contains a link to `/admin/users`; Cancel still points to the correct parent; Confirm, Escape, styles, and focus behavior are unchanged; new spec passes with credentials or skips cleanly without; existing relevant specs pass; `pnpm build` succeeds and touched files add no typecheck errors beyond baseline.
- **Verification:** `pnpm install` if needed; `pnpm build`; `pnpm typecheck` compared with the recorded pre-existing error count and checked for touched-file errors; start the dev server (`pnpm dev`) and run `pnpm exec cypress run --spec cypress/e2e/remove-movie-modal.cy.ts` with admin credentials when available; run existing `cypress/e2e/events.cy.ts`, `cypress/e2e/add-movie.cy.ts`, and `cypress/e2e/public-shell.cy.ts` as regression checks; manual signed-in QA per the ticket's Manual QA checklist.
- **Docs updates:** Plan, spec, and report records for #312; no glossary or ADR edits; keep the copied untracked discovery/report files with the ticket record. No release-contract change is needed because there is no routed URL or deployment behavior change.
- **Depends on:** None.
- **Rollback or stop:** Revert the two template links and remove the new Cypress spec; no data migration or generated artifacts to undo. Stop and return to planning if the modal routes or fetch shapes differ from the cited files, if review reveals another wrong Close Modal target outside the two files, or if tests require middleware/auth changes to run.

## Risks and stop points

- **Credential-gated Cypress coverage:** New and existing authenticated specs need `CYPRESS_admin_user`/`CYPRESS_admin_password` or a valid session. Run with credentials if present; otherwise record skipped specs and complete manual signed-in QA; never print secrets in output.
- **Stubbed fetch dependencies:** Direct visits to modal routes trigger layout active-event fetches and page fetch calls, and top-level `await useFetch` means the dialog renders only after the modal GET settles. Stub the modal endpoint and any parent endpoints needed for navigation so tests do not depend on production data; keep assertions focused on link targets and route pathnames. Do not add pending-state render assertions or change fetch semantics.
- **Do not widen the source diff:** The ticket explicitly allows only the two backdrop `to` targets. If a test seems to need new `data-cy` markers, use `.modal-backdrop a` and role/text selectors rather than modifying page markup. If another broken modal appears, capture it as a follow-up instead of widening this slice; existing admin modals intentionally target `/admin/users`.
- **Middleware stays unchanged:** Do not relax `/admin` gating to accommodate the old link. Verify that the corrected page does not request `/admin/users`.
- **Unrelated documents and node_modules:** Keep the copied discovery/report files separate from code changes; install dependencies before baseline checks because this worktree has no `node_modules`. Work on a named branch (or keep detached HEAD only until implementation creates one) before committing.

## Open questions

None blocking. Non-gating verification items: run the new Cypress spec with admin credentials or complete the ticket's manual QA in a real browser, confirm Escape and Confirm remain unchanged, and record any skipped credentialed checks explicitly.
