---
title: Harden API authorization and member PII for #309 phase 1
status: superseded
date: 2026-12-24
Superseded by: docs/specs/2026-12-24-access-hardening-phase-1-review-1.md
---

# Harden API authorization and member PII for #309 phase 1

## Source

- Ticket: [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309) phase 1 (stage:spec)
- Plan: `docs/plans/2026-12-24-access-hardening-phase-1.md` (status: active, approved 2026-12-24; D10 corrected after spec check round 2 because `@sidebase/nuxt-auth` 1.5.0 already refreshes signed-in sessions on visibility change)
- Plan challenge: `docs/reports/challenge-artifact-plan-2026-12-24-access-hardening-phase-1-round-3.report.json` (pass/proceed, confidence 85; five inherited discovery audits remain under the recorded human scope exception)
- Glossary and ADRs: `GLOSSARY.md` retains only Installed mode; no glossary or ADR changes (plan D8)
- Worktree: main checkout `/Users/chris/Code/Personal/basement-of-stinkology`, ticket worktree `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`, branch `feat/309-access-hardening-phase-1`

## Change summary

Translate the approved three-slice plan into mechanical changes:

1. Centralize API authorization in `src/server/utils/authorization.server.ts`, call it from `src/server/middleware/auth.ts`, enforce verified-email checks and exceptions, update the unverified banner copy, refresh unverified sessions on visibility change, make auth role checks reactive on affected pages, and hide/guard unverified profile edit and avatar controls. Add pure policy tests, middleware wiring tests with an `#auth` stub, admin handler tests, and Cypress coverage.
2. Make `PATCH` and `DELETE /api/movie-viewings/[id]` validate UUID ids, return 404 for missing viewings, return 403 for locked events, and otherwise keep existing update/delete behavior. Add handler tests.
3. Replace the full `user: true` watch-list contributor select with `id`, `avatar`, `nickname`, and `name`; remove `email` from `WatchListUser`; update What to Watch tooltips/initials; project `GET /api/users/[id]` to `id`, `email`, `name`, and `role`; add projection/admin tests and Cypress checks.

No sign-up/access-path behavior, Prisma schema, migration, generated client, infrastructure, or unrelated UI changes.

## Code touchpoints

### 1. New pure authorization policy: `src/server/utils/authorization.server.ts`

Create this file exporting:

```ts
import { RoleLevel, type Role } from "~/services/prisma.client";

export type AuthorizationUser = {
  role: Role;
  emailVerified: boolean;
};

export type AuthorizationDecision =
  | { allowed: true }
  | {
      allowed: false;
      statusCode: 400 | 403;
      statusMessage: "Unauthenticated" | "Unauthorized";
    };

export function normalizeAuthorizationPath(path: string): string;
export function authorizeApiRequest(input: {
  path: string;
  method: string;
  user: AuthorizationUser | null;
}): AuthorizationDecision;
```

`normalizeAuthorizationPath(path)` strips the query string (`?` onward) and hash (`#` onward), removes trailing `/` characters, and returns `"/"` if the result is empty.

`authorizeApiRequest` implements exactly, in this order:

1. `const pathname = normalizeAuthorizationPath(input.path);`
2. If `!pathname.startsWith("/api") && !pathname.startsWith("/admin")`, return `{ allowed: true }`.
3. If `pathname.startsWith("/api/auth")`, return `{ allowed: true }`.
4. If `input.user` is `null`, return deny `{ statusCode: 403, statusMessage: "Unauthenticated" }`.
5. `const method = input.method.toUpperCase();`
6. If `pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/api/admin" || pathname.startsWith("/api/admin/")`, allow only when `user.role === "ADMIN" && user.emailVerified`; otherwise deny `{ statusCode: 400, statusMessage: "Unauthorized" }`.
7. If `method === "GET"` and `/^\/api\/users\/(?!me(?:\/|$))[^/]+$/.test(pathname)`, allow only verified `ADMIN` (same admin condition); otherwise deny 400.
8. `const isMe = pathname === "/api/users/me";`
9. If `method === "GET"`:
   - if `isMe`, return `{ allowed: true }` for any signed-in user (verified or not);
   - otherwise allow only `RoleLevel[user.role] >= RoleLevel.VIEWER && user.emailVerified`; deny 400 otherwise.
10. If `method === "POST"`:
    - if `pathname === "/api/users/me/resend-verification"`, return `{ allowed: true }` for any signed-in user;
    - if `pathname === "/api/users/me/avatar"`, allow only `RoleLevel[user.role] >= RoleLevel.VIEWER && user.emailVerified`; deny 400 otherwise;
    - otherwise allow only `RoleLevel[user.role] >= RoleLevel.EDITOR && user.emailVerified`; deny 400 otherwise.
11. If `method === "PATCH" && isMe`, allow only `RoleLevel[user.role] >= RoleLevel.VIEWER && user.emailVerified`; deny 400 otherwise.
12. For every other method/path (other PATCH, all DELETE, PUT, etc.), allow only `RoleLevel[user.role] >= RoleLevel.EDITOR && user.emailVerified`; deny 400 otherwise.

The helper imports only `RoleLevel`/`Role`; no Nuxt `#auth`, `h3`, Prisma client, or globals.

### 2. Middleware wiring: `src/server/middleware/auth.ts`

- Replace the current inline admin/POST/GET logic (`src/server/middleware/auth.ts:21-56`) with:
  1. Keep early returns for non-`/api`, non-`/admin` paths and `/api/auth` paths (`:5-12`).
  2. `const session = await getServerSession(event);`
  3. `const decision = authorizeApiRequest({ path: event.path, method: event.method, user: session?.user ?? null });`
  4. If `!decision.allowed`, throw `createError({ statusCode: decision.statusCode, statusMessage: decision.statusMessage })`.
  5. Set `event.context.user = session.user` (use `if (session) event.context.user = session.user;` or equivalent type-safe assignment; protected paths cannot be allowed without a session).
- Import `authorizeApiRequest` from `~/server/utils/authorization.server`; remove the now-unused `RoleLevel` import and old branches. Early return for `/api/auth` remains before `getServerSession`, so auth routes do not call session lookup.

### 3. Browser visibility refresh: no plugin change

`@sidebase/nuxt-auth` 1.5.0's generated `DefaultRefreshHandler` sets `sessionRefresh.enableOnWindowFocus: true` and calls `auth.refresh()` (`getSession`) on `visibilitychange` whenever `data.value` is truthy, including signed-in unverified sessions (`node_modules/@sidebase/nuxt-auth/dist/runtime/utils/refreshHandler.js:50-53`; `module.mjs:35-38`). `src/plugins/auth-visibility-refresh.client.ts:1-9` already handles the no-session case (`!data.value`). Do not modify that plugin and do not add a second visibility listener; a second listener would create duplicate concurrent `/api/auth/session` requests for unverified sessions. Do not add global `refreshNuxtData` or page-data auto-refetch; mounted page data recovers through existing Retry/navigation.

### 4. Unverified banner copy: `src/layouts/default.vue`

Replace the text at `:185-187` with exactly:

`Verify your email to use the site. Check your email for a verification link.`

Keep the existing `data-cy="resend-verification"` button and behavior.

### 5. Reactive auth user role checks

Change the non-reactive snapshots to reactive computed auth users:

- `src/pages/events/index.vue:9-10`: replace `const user = authData.value?.user;` with `const user = computed(() => authData.value?.user);`.
- `src/pages/events/[slug].vue:58-59`: same computed replacement.
- `src/pages/movies/what-to-watch.vue:15-16`: replace `const currentUser = auth.data.value?.user;` with `const currentUser = computed(() => auth.data.value?.user);`.

Templates continue to pass `user`/`currentUser` to `isEditor`/`isAdmin`; Nuxt/Vue template auto-unwrapping supplies the user value. No other logic in these pages changes.

### 6. Unverified profile guards

- `src/pages/users/me/profile.vue`:
  - Add `const { data: authData } = useAuth();` and `const isVerified = computed(() => Boolean(authData.value?.user?.emailVerified));`.
  - Add `data-cy="profile-edit-link"` to the Edit Profile `NuxtLink` (`:14-19`) and `v-if="isVerified"` so it is hidden for unverified sessions.
  - Add `data-cy="profile-upload-avatar-link"` to the Upload Avatar `NuxtLink` (`:38-43`) and `v-if="isVerified"` so it is hidden for unverified sessions.
  - Add a note when `user && !isVerified` with `data-cy="profile-verify-email-note"` and exact text: `Verify your email to edit your profile or upload an avatar.`
- `src/pages/users/me/profile/edit.vue`:
  - Add reactive `isVerified` from `useAuth()` as above.
  - In the modal body, when `!isVerified`, render `<div class="modal-box prose" data-cy="profile-edit-verify-message">Verify your email to edit your profile or upload an avatar.</div>` and do not render the form. When verified, keep the existing `user` form/loading branches (`:81-116`).
- `src/pages/users/me/profile/upload-avatar.vue`:
  - Add reactive `isVerified` from `useAuth()` as above.
  - In the modal body, when `!isVerified`, render `<div class="modal-box prose" data-cy="profile-avatar-verify-message">Verify your email to edit your profile or upload an avatar.</div>` and do not render the form; when verified, keep the existing form (`:75-99`).
  - No submit handler change is required because the form is not rendered when unverified; keep existing close links.

### 7. Movie-viewing mutation guards

Update both `src/server/api/movie-viewings/[id].patch.ts` and `src/server/api/movie-viewings/[id].delete.ts`:

- Validate the route id with `z.string().uuid()` (import `z` from `zod` in each file). If `getRouterParam(event, "id")` is missing or fails UUID validation, throw `createError({ statusCode: 400, statusMessage: "Bad Request" })` before any Prisma call.
- Query `prisma.movieViewing.findFirst({ where: { id }, select: { id: true, event: { select: { isLocked: true } } } })`. If null, throw `createError({ statusCode: 404, statusMessage: "Not Found" })`.
- If `viewing.event.isLocked`, throw `createError({ statusCode: 403, statusMessage: "Forbidden" })` before update/delete.
- On success, perform the existing `prisma.movieViewing.update({ where: { id }, data: body })` for PATCH or `prisma.movieViewing.delete({ where: { id } })` for DELETE, preserving current response bodies. `PATCH` keeps `defineValidatedEventHandler`/`eventMoviePatchBodySchema`; `DELETE` keeps `defineEventHandler`.
- Do not add an ownership column or change any other route's missing-record behavior.

### 8. Watch-list PII projection

- `src/features/watch-lists/watch-list-response.ts`:
  - Export:
    ```ts
    export const watchListUserSelect = {
      id: true,
      avatar: true,
      nickname: true,
      name: true,
    } as const;
    ```
  - Remove `email` from `WatchListUser` (`:21-27`); keep `id`, `avatar?`, `nickname?`, `name?` nullability.
  - Keep `WatchListMovieRow`, `WithUsers`, `loadWatchListMovies`, `buildWatchListResponse`, grouping, sorting, and return shapes unchanged.
- `src/server/api/watch-lists/movies.get.ts`:
  - Import `watchListUserSelect` from `../../../features/watch-lists/watch-list-response` and replace `user: true` at `:33` with `user: { select: watchListUserSelect }`.
- `src/pages/movies/what-to-watch.vue`:
  - Import `type WatchListUser` along with `type WatchListMoviesResponse`.
  - Add `function userLabel(user: WatchListUser) { return user.nickname || user.name || "Member"; }`.
  - Replace `:title="user.email"` (`:263`) and `:data-tip="user.nickname || user.name || user.email"` (`:265`) with `:title="userLabel(user)"` and `:data-tip="userLabel(user)"`.
  - Replace `{{ user.email[0] }}` (`:281`) with `{{ userLabel(user).charAt(0) }}`.

### 9. Admin user lookup projection

- `src/server/api/users/[id].get.ts`: change `prisma.user.findFirst({ where: { id } })` to:
  ```ts
  return prisma.user.findFirst({
    where: { id },
    select: { id: true, email: true, name: true, role: true },
  });
  ```
  Keep `getRouterParam`/`defineEventHandler`; admin scoping comes from the middleware policy.

### 10. Test harness and tests

- `vitest.config.ts`: add alias `"#auth": path.resolve(__dirname, "test/unit/stubs/auth.ts")` to `resolve.alias`.
- New `test/unit/stubs/auth.ts`: export `getServerSession = vi.fn()` (import `vi` from `vitest`) for middleware tests.
- `test/unit/auth-middleware.spec.ts`: stub Nuxt server globals per test like `test/unit/resend-verification.spec.ts:50-56` (`defineEventHandler` pass-through, `createError` factory returning Error with `statusCode`/`statusMessage`), reset modules/globals/stub per test, configure the `#auth` `getServerSession` stub, and use events shaped `{ path, method, context: {} }`; `~/server/utils/authorization.server` and `~/services/prisma.client` resolve through the existing `~` alias.
- `cypress/e2e/member-page-fixtures.ts`: add `verifiedEditorSession` (`id: "editor-1"`, role `EDITOR`, `emailVerified: true`) and `unverifiedViewerSession` (`id: "viewer-unverified"`, role `VIEWER`, `emailVerified: false`) fixtures, reusing existing `viewerSession`, `unverifiedEditorSession`, `activeEventFixture`, `eventDetailFixture`, `archiveEventsFixture`, `emptyMoviesFixture`, and `watchListFixture`.
- New/updated test files listed in Test cases below, including `test/unit/watch-list-projection.spec.ts` with both constant/builder and `movies.get.ts` handler select coverage.

## Data and interface shapes

- `AuthorizationUser`: `{ role: "VIEWER" | "EDITOR" | "ADMIN"; emailVerified: boolean }`.
- `AuthorizationDecision`: allowed or denied with `statusCode` `403` (`"Unauthenticated"`) or `400` (`"Unauthorized"`). No thrown errors from the helper.
- Middleware continues setting `event.context.user` to the session user on allowed protected requests; denied requests and `/api/auth`/public early returns do not set it.
- `watchListUserSelect`: exact keys `id`, `avatar`, `nickname`, `name`; values `true`. Watch-list API `user` objects contain only those keys.
- `WatchListUser`: `{ id: string; avatar?: string | null; nickname?: string | null; name?: string | null }`; no `email`.
- `GET /api/users/[id]` response shape: `{ id, email, name, role } | null`; admin-only via middleware.
- `GET /api/users/me` response unchanged (full self row).
- `PATCH /api/movie-viewings/[id]` success response unchanged (Prisma updated viewing); `DELETE /api/movie-viewings/[id]` success response unchanged (Prisma deleted viewing). Errors: `400 Bad Request` malformed UUID, `404 Not Found` missing viewing, `403 Forbidden` locked event; middleware adds `400 Unauthorized` for unauthorized role/verification.
- Profile control/note shapes: existing `NuxtLink` elements gain `data-cy` markers and `v-if="isVerified"`; new note uses `data-cy="profile-verify-email-note"`; direct route messages use `data-cy="profile-edit-verify-message"` and `data-cy="profile-avatar-verify-message"`.

## Test cases

Unit tests use Vitest. T1-T7, T9-T10, and T13-T20 fail before implementation because the helper, middleware wiring, profile guards, projections, new markers, banner copy, and reactive role UI do not exist or current behavior returns different results. T8 is regression coverage for the existing middleware early-return behavior (it needs the new `#auth` harness to run); T11-T12 are regression coverage for existing admin handler behavior (they may pass before implementation and protect the gate/invite/modal flows and rollback paths). T18/T20 rely on the existing `@sidebase/nuxt-auth` visibility refresh for signed-in sessions; their red-before-green assertions are the new banner copy, reactive role links/controls after refresh, and Retry/recovery sequence, not the refresh mechanism itself.

1. **`test/unit/authorization.spec.ts` T1 public/exempt paths:** `authorizeApiRequest` with `user: null` returns `{ allowed: true }` for `/health`, `/api/auth/session`, and `/api/auth/providers`; `normalizeAuthorizationPath("/api/users/me/?x=1#h")` returns `"/api/users/me"` and `normalizeAuthorizationPath("/")` returns `"/"`.
2. **T2 unauthenticated protected paths:** `user: null` on `/api/events/active`, `/api/watch-lists/movies`, `/api/users/me`, `/admin/users`, and `/api/movie-viewings/abc` (GET/POST/PATCH/DELETE) returns `{ allowed: false, statusCode: 403, statusMessage: "Unauthenticated" }`.
3. **T3 admin paths:** for each of `/api/admin/users`, `/api/admin/users/x`, `/admin`, `/admin/users`, verified `ADMIN` allowed; verified `EDITOR` and verified `VIEWER` denied 400; unverified `ADMIN` denied 400; all methods tested with `GET` and `DELETE`/`POST` representative checks.
4. **T4 admin user lookup and self profile:** `GET /api/users/abc` allowed for verified `ADMIN` only (verified `EDITOR`/`VIEWER` and unverified `ADMIN` denied 400). `GET /api/users/me` allowed for verified/unverified `VIEWER`, `EDITOR`, and `ADMIN`. `GET /api/users/me/watch-list` is not treated as `[id]`: allowed for verified `VIEWER`, denied 400 for unverified `VIEWER`. `GET /api/users/abc?x=1/` still admin-scoped; `/api/users/me/` resolves to self exception.
5. **T5 GET verification:** `GET /api/events/active`, `/api/events`, `/api/watch-lists/movies`, `/api/movies/search`, `/api/users/me/watch-list` allowed for verified `VIEWER` and above; denied 400 for unverified `VIEWER`, `EDITOR`, and `ADMIN`.
6. **T6 POST rules:** `POST /api/users/me/resend-verification` allowed for unverified `VIEWER`; `POST /api/users/me/avatar` allowed for verified `VIEWER`, denied 400 for unverified `VIEWER`; `POST /api/users/me/watch-list` allowed for verified `EDITOR`/`ADMIN`, denied 400 for verified `VIEWER` and unverified `EDITOR`.
7. **T7 PATCH/DELETE/other methods:** `PATCH /api/users/me` allowed for verified `VIEWER`, denied 400 for unverified `VIEWER`; `PATCH /api/movie-viewings/abc` and `DELETE /api/movie-viewings/abc` allowed for verified `EDITOR`/`ADMIN`, denied 400 for verified `VIEWER` and unverified `EDITOR`; `PUT /api/events/abc` allowed only for verified `EDITOR`/`ADMIN`; query/trailing slash paths resolve identically.
8. **`test/unit/auth-middleware.spec.ts` T8 early skips:** stub global `defineEventHandler` pass-through and `createError` Error factory (mirroring `test/unit/resend-verification.spec.ts:50-56`), reset modules/globals per test, import middleware with the `#auth` alias; on `{ path: "/privacy", method: "GET", context: {} }` and `{ path: "/api/auth/providers", method: "GET", context: {} }` it resolves without calling `getServerSession` and without throwing.
9. **T9 middleware denials and context:** protected request with `getServerSession` resolving `null` rejects with error `{ statusCode: 403, statusMessage: "Unauthenticated" }` and leaves `event.context.user` undefined; unverified viewer GET `/api/watch-lists/movies` rejects `{ statusCode: 400, statusMessage: "Unauthorized" }` and leaves context unset; viewer PATCH `/api/movie-viewings/x` rejects 400; events include `context: {}`.
10. **T10 middleware allowed exceptions set context:** middleware with unverified viewer session allows `GET /api/users/me?x=1` and `POST /api/users/me/resend-verification`, setting `event.context.user` to the session user; verified viewer session allows `PATCH /api/users/me/` and `POST /api/users/me/avatar`, setting context; verified editor PATCH/DELETE `/api/movie-viewings/x` allows and sets context; verified admin `GET /api/users/abc?x=1/` and `/admin/users` allows and sets context; `/api/users/me/watch-list` with verified viewer allowed and context set; unverified admin on `/admin/users` rejects 400; events include `context: {}`.
11. **`test/unit/admin-users.spec.ts` T11 invite endpoint:** mock `~/services/prisma.server`, `~/utils/email.util`, `~/features/auth`, and globals (`defineEventHandler`, `defineValidatedEventHandler`, `readBody`, `createError`, `getRequestHost`, `getRouterParam`). Event fixture `{ context: { user: { id: "admin-1" } } }`; `getRouterParam` returns the id for T12 route tests. Success: `POST /api/admin/users` lowercases/trims email, calls `prisma.user.create` with normalized email, calls `sendEmailInvitation(email, host)`, returns created user. Generic send error: calls `prisma.user.deleteMany({ where: { id: user.id } })` and throws 502 with formErrors `["Couldn't send the invitation email. Try again."]`. Firebase Admin error: rolls back and throws 400 with `formErrors` from mocked `getErrorMessage`.
12. **T12 admin mutation/send handlers:** mock `~/services/firebase-admin.server` (`adminAuth.getUserByEmail` resolving `{ uid: "uid-1" }` and `adminAuth.deleteUser` spy) before importing handlers, plus the T11 mocks including global `getRouterParam`. Event fixture `{ context: { user: { id: "admin-1" } } }`; for the self-delete/send cases `getRouterParam` returns `"admin-1"`; for other-user cases returns `"user-2"`. `PATCH /api/admin/users/[id]` calls `prisma.user.update` with id/body; `DELETE /api/admin/users/[id]` rejects self-delete 400 without transaction, and for another user runs transaction deleting watch-list rows and user, calls `adminAuth.getUserByEmail(email)`, then asserts `adminAuth.deleteUser` called with `"uid-1"`; `POST /api/admin/users/[id]/send-verification-email` rejects self 400 and otherwise calls `sendEmailVerification(email, host)`.
13. **`test/unit/admin-user-get.spec.ts` T13 admin lookup projection:** mock `~/services/prisma.server` and globals `defineEventHandler`, `getRouterParam`; assert `GET /api/users/[id]` calls `prisma.user.findFirst` with `{ where: { id }, select: { id: true, email: true, name: true, role: true } }` and returns the result; assert selected keys do not include `emailVerified`, `avatar`, `nickname`, or other fields. Middleware T3/T4 covers verified-admin scoping.
14. **`test/unit/movie-viewings.spec.ts` T14 PATCH guards:** mock `~/services/prisma.server` and globals `defineEventHandler`, `defineValidatedEventHandler`, `getRouterParam`, `readBody`, `createError`. Malformed id `not-a-uuid` rejects 400 and does not call Prisma; valid UUID with `findFirst` null rejects 404; locked event rejects 403 and does not call update; unlocked event calls `update({ where: { id }, data: body })` and returns result.
15. **T15 DELETE guards:** same malformed 400, missing 404, locked 403 without delete; unlocked calls `delete({ where: { id } })` and returns result.
16. **`test/unit/watch-list-projection.spec.ts` T16 select keys, builder, and handler:** assert `Object.keys(watchListUserSelect).sort()` equals `["avatar", "id", "name", "nickname"]` and each value is `true`; `buildWatchListResponse(true, rows)` preserves input users and sorting/counts without adding email. Also mock `~/services/prisma.server` and global `defineEventHandler`, import `src/server/api/watch-lists/movies.get.ts`, invoke its handler with `prisma.activeEvent.findFirst` returning `{ eventId: "e1" }` and `prisma.userWatchListMovie.findMany` returning `[]`; assert `findMany` was called with `select.user` equal to `{ select: watchListUserSelect }` (and not `user: true` or a full user select), and assert the handler returns `{ results: {}, hasActiveEvent: true }`. Existing `cypress/e2e/watch-list-response.cy.ts` continues to pass.
17. **`cypress/e2e/what-to-watch.cy.ts` T17 contributor fallback:** add a token-gated test with a watch-list fixture whose users are `{ id: "u1", avatar: null, nickname: null, name: null }`, `{ id: "u2", avatar: null, nickname: "Nick", name: null }`, `{ id: "u3", avatar: null, nickname: null, name: "Alice" }`, and `{ id: "u4", avatar: "https://example.com/avatar.png", nickname: "Ava", name: null }`; assert tooltip `title`/`data-tip` values are `"Member"`, `"Nick"`, `"Alice"`, `"Ava"`, fallback initials are `M`, `N`, `A`, the avatar `img[src="https://example.com/avatar.png"]` is visible, and rendered card markup contains no `@` email text.
18. **`cypress/e2e/what-to-watch.cy.ts` T18 visibility refresh and Retry:** add a token-gated test using the existing `/install` client-navigation bootstrap: `cy.viewport(1280, 800)`, `cy.setSessionTokenCookie()`, `cy.visit("/install")`, wait for `[data-cy="install-device-desktop"][data-matched="true"]` to exist, intercept `GET **/api/auth/session*` with `unverifiedEditorSession`, call `triggerVisibilityRefresh()`, wait for `@session`, intercept `GET /api/events/active*` with `activeEventFixture`, intercept first `GET /api/watch-lists/movies` with 400, then click `a[href="/movies/what-to-watch"]:visible` to navigate client-side. Assert banner text `Verify your email to use the site. Check your email for a verification link.`, error state `[data-cy="what-to-watch-error"]`, and no floating add link (`a[href="/movies/what-to-watch/add-movie"]:visible`) or card button (`[data-cy="what-to-watch-add"]`); switch the `/api/auth/session` stub to `verifiedEditorSession`, call `triggerVisibilityRefresh()`, wait for `@session`; assert banner disappears, error state remains, and the existing floating link `a[href="/movies/what-to-watch/add-movie"]:visible` appears (reactive role UI, since the card button is only rendered after success); click `[data-cy="what-to-watch-retry"]`, stub returns `whatToWatchSuccessFixture`, assert `[data-cy="what-to-watch-card"]` visible, `[data-cy="what-to-watch-add"]` visible on the card, and error absent.
19. **`cypress/e2e/profile-access.cy.ts` T19 unverified profile controls:** token-gated spec following the repo client-navigation pattern (`events-states.cy.ts:39-59`). Do not `cy.visit` protected routes. Set `cy.viewport(1280, 800)`, `cy.setSessionTokenCookie()`, `cy.visit("/install")`, and wait for mount/hydration before triggering visibility refresh: `cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should("exist")` (matching `what-to-watch.cy.ts:211-218,239-246`). Intercept `GET **/api/auth/session*` with `unverifiedViewerSession`, call `triggerVisibilityRefresh()`, wait for `@session`; intercept `GET /api/users/me` with `{ id, email, emailVerified: false, role: "VIEWER", name: "Viewer", nickname: null, avatar: null }` before navigation. Define a local `pushClientRoute(path)` helper using `#__nuxt` `__vue_app__.config.globalProperties.$router.push(path)` like `events-states.cy.ts:39-59` and assert `cy.location("pathname")`. Push `/users/me/profile`; assert `[data-cy="profile-edit-link"]` and `[data-cy="profile-upload-avatar-link"]` do not exist and `[data-cy="profile-verify-email-note"]` is visible with exact copy. Push `/users/me/profile/edit`; assert `[data-cy="profile-edit-verify-message"]` visible and `input[name="name"]` absent. Push `/users/me/profile/upload-avatar`; assert `[data-cy="profile-avatar-verify-message"]` visible and `input[type="file"]` absent. Repeat with `viewerSession` and verified `/api/users/me` fixture using the same `/install` mount wait, session stub/visibility refresh, and client-side route pushes; assert profile links render, pushed edit route shows `input[name="name"]`, and pushed upload route shows `input[type="file"]`.
20. **`cypress/e2e/events-states.cy.ts` T20 events role controls reveal:** add token-gated assertions using the `/install` mount wait, session stub/visibility refresh, and `pushClientRoute` helper already in this spec. For `/events`: start with `unverifiedEditorSession`, intercept `GET /api/events/active*` with `activeEventFixture` and `GET /api/events` with `archiveEventsFixture`; push `/events`; assert `a[href="/events/add-event"]:visible` does not exist; switch session stub to `verifiedEditorSession`, call `triggerVisibilityRefresh()`, wait for `@session`; assert `a[href="/events/add-event"]:visible` becomes visible without navigation (reactive `events/index.vue` user). For `/events/stinkfest-25`: start with `unverifiedEditorSession`, intercept `GET /api/events/stinkfest-25` with `eventDetailFixture`, `GET /api/events/stinkfest-25/movies` with `emptyMoviesFixture`, and `GET /api/events/stinkfest-25/watch-list` with `watchListFixture`; push `/events/stinkfest-25`; assert `a[href="/events/stinkfest-25/log-movie"]:visible` does not exist; switch to `verifiedEditorSession`, trigger visibility refresh, wait for `@session`; assert `a[href="/events/stinkfest-25/log-movie"]:visible` appears without navigation (reactive `events/[slug].vue` user).
21. **Existing regression suites:** `pnpm test` continues to pass existing email/resend tests; targeted Cypress `public-shell.cy.ts`, `install.cy.ts`, `what-to-watch.cy.ts`, `profile-access.cy.ts`, `events.cy.ts`, `events-states.cy.ts`, `remove-movie-modal.cy.ts`, `home.cy.ts`, `home-preview.cy.ts`, `add-movie.cy.ts`, `watch-list-response.cy.ts` pass (credential/token-gated specs that lack env are recorded as unrun, not pass).

## Verification commands

Run from `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`; never print secrets. Record pre-change baseline before editing and compare after.

1. Unit, typecheck, lint, and build:

   ```bash
   pnpm test
   pnpm typecheck
   pnpm lint
   pnpm build
   ```

   Expected: `pnpm test` exits 0 with existing 21 tests plus all new unit tests passing; `pnpm typecheck` exits 0 with 0 errors; `pnpm lint` exits 0; `pnpm build` exits 0.

2. Built-server/token-gated Cypress checks. Build, source local `.env`, start `.output/server/index.mjs` on a free port (for example `3001`) with `AUTH_ORIGIN=http://localhost:3001 PORT=3001 NODE_ENV=production`, and set `CYPRESS_BOS_TEST_SESSION_TOKEN` from a verified editor/admin session; do not print secrets. If a credential/token is unavailable, record the affected specs as unrun and complete manual QA instead of claiming pass.

   ```bash
   pnpm exec cypress run --config baseUrl=http://localhost:3001 --spec cypress/e2e/what-to-watch.cy.ts,cypress/e2e/profile-access.cy.ts,cypress/e2e/watch-list-response.cy.ts,cypress/e2e/public-shell.cy.ts
   ```

   Expected: all new and existing tests in those specs pass (or explicitly record skipped tests when env is absent). Then run the full suite with credentials/token:

   ```bash
   pnpm exec cypress run --config baseUrl=http://localhost:3001
   ```

   Expected: all 107 pre-existing tests plus new tests pass; record any skipped credentialed spec explicitly.

3. Manual signed-in QA (record on #309):
   - Verified admin: `/admin/users` list, invite user, edit role/name, delete another user, send verification email; non-admin/unverified admin receives denial.
   - Unverified member: banner copy, `/api/users/me` profile loads, resend verification works, profile edit/avatar controls hidden, direct edit/upload routes show verify message; after verifying in another tab and returning, banner clears and Retry/navigation recovers data.
   - Verified viewer: profile edit and avatar upload work; event/watch-list mutation controls remain hidden and API calls return 400.
   - Verified editor/admin: event movie edit/remove works on unlocked event, returns 403 on locked event, missing viewing returns 404, malformed id returns 400; what-to-watch contributor avatars/tooltips work without email.

## Docs and generated updates

- Update #309 with spec link, challenge verdict/confidence, decision overview, approval record, and report link as `write-spec` runs.
- Write `docs/specs/2026-12-24-access-hardening-phase-1.md` and report `docs/reports/write-spec-2026-12-24-access-hardening-phase-1.report.json`; challenge reports in `docs/reports/`.
- No glossary, ADR, Prisma schema, migration, generated client, infrastructure, release-contract, or unrelated docs updates. Keep discovery/plan/report records on the ticket worktree branch.

## Rollback and stop points

- **Rollback:** revert each slice's source/test files; no schema, migration, or data rollback. Reverting Slice 1 reopens the authorization/PII gaps, so revert only with owner awareness.
- **Stop and return to planning if:** a required policy path cannot be expressed by the helper without a new product decision; `/api/users/me`, `/api/users/me/*`, `/api/users/[id]`, or `/api/admin/**` behavior conflicts with the approved matrix; admin invite/modal flows require changing approved behavior or response fields; locked-event 403 blocks an approved workflow; PII removal breaks a consumer needing email; or implementation discovers a plan contradiction or missing behavior. Do not widen scope into phase 2, schema changes, status-code normalization, legacy watch-list page error states, or admin-only POST event-control changes.

## Open gaps

None. Inherited discovery audits remain open under the recorded 2026-12-24 human scope exception (signed-in production/staging authorization and PII audit, production account/role inventory and phase 2 access policy, IAM runtime roles, independent Letterboxd fetch, Pulumi state migration dry-run/backup); the signed-in authorization/PII check remains a phase 1 release validation item.
