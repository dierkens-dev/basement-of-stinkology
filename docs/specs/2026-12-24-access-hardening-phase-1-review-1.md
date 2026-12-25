---
title: Harden API authorization and member PII for #309 phase 1 (review-fix revision 1)
status: superseded
date: 2026-12-24
Supersedes: docs/specs/2026-12-24-access-hardening-phase-1.md
Superseded by: docs/specs/2026-12-24-access-hardening-phase-1-review-2.md
---

# Harden API authorization and member PII for #309 phase 1 (review-fix revision 1)

## Source

- Ticket: [#309](https://github.com/dierkens-dev/basement-of-stinkology/issues/309) phase 1 (stage:review)
- Original spec (superseded by this revision after challenge pass): `docs/specs/2026-12-24-access-hardening-phase-1.md`
- Approved plan: `docs/plans/2026-12-24-access-hardening-phase-1.md` (status: active; D10 corrected to rely on existing @sidebase/nuxt-auth 1.5.0 visibility refresh)
- Review report: `docs/reports/review-change-309-access-hardening-phase-1-round-1.report.json` (blocked/escalate confidence 86; accepted fix findings SEC-1, A1, SEC-2, T2, T3, A2, A3; A4 advisory; A5 rejected)
- Implementation report: `docs/reports/implement-ticket-309-access-hardening-phase-1.report.json`
- Worktree: main checkout `/Users/chris/Code/Personal/basement-of-stinkology`, worktree `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`, branch `feat/309-access-hardening-phase-1`
- Review-fix scope: all accepted `fix` findings stay within approved plan behavior and scope; no new product decision. A4 remains advisory and is not required for this fix loop.

## Change summary

Mechanically apply the accepted review fixes on top of the original spec:

1. **SEC-1:** stop treating decoded `#` as a fragment in authorization path normalization and admin-gate all `/api/users/**` lookup paths except the exact self path `/api/users/me` and its `/api/users/me/*` subtree, including empty/double-slash/trailing-slash variants; add `%23`/decoded-`#`/double-slash policy and middleware tests.
2. **A1:** make `useActiveEvent` react to the session verification state as well as user id, clear stale error before refresh, and add a layout active-event refresh Cypress test for unverified-to-verified recovery.
3. **SEC-2 + A2:** extract shared movie-viewing mutation helpers that validate the id, enforce locked/missing state with atomic conditional Prisma operations (`updateManyAndReturn`/`deleteMany`), map missing/locked results to 404/403, and remove duplicated guards from PATCH/DELETE handlers; update unit tests for the new atomic shape and concurrent/missing/locked behavior.
4. **A3:** add a shared verified-role predicate in `src/services/prisma.client.ts` and use it from both UI `isAdmin`/`isEditor` and server authorization policy.
5. **T2 + T3:** render the profile card verification icon from reactive `isVerified` (not fetched `user.emailVerified`), add data-cy markers, and add mounted transition Cypress tests for `/users/me/profile` and `/users/me/profile/edit`/upload route as specified below.
6. **T1 verification:** run the five credential-dependent Cypress specs (`auth`, `add-movie`, `events`, `home`, `remove-movie-modal`) with admin credentials and complete the signed-in manual QA checklist where possible; record any still-unverified item explicitly and keep the signed-in authorization/PII audit as a release validation requirement.

## Code touchpoints

### 1. SEC-1 + A3: `src/server/utils/authorization.server.ts`

- Change `normalizeAuthorizationPath` to stop splitting on `#`:

  ```ts
  export function normalizeAuthorizationPath(path: string): string {
    const withoutQuery = path.split("?")[0] ?? "";
    const normalized = withoutQuery.replace(/\/+$/, "");
    return normalized || "/";
  }
  ```

  Decoded `#` is path data (Nitro decodes `%23` before middleware) and must remain in the path used for classification. Query string stripping and trailing-slash normalization stay otherwise as before.

- Replace the exact `/api/users/[id]` regex admin check with a broad admin user-lookup classification after the admin-path check:

  ```ts
  const isSelfUsersPath =
    pathname === "/api/users/me" || pathname.startsWith("/api/users/me/");
  const isAdminUserLookup =
    method === "GET" &&
    (pathname === "/api/users" ||
      (pathname.startsWith("/api/users/") && !isSelfUsersPath));
  if (isAdminUserLookup) {
    return allowIf(isVerifiedRole(user, "ADMIN"));
  }
  ```

  This makes `GET /api/users/#foo`, `/api/users/me#foo`, `/api/users//`, `/api/users//foo`, and `/api/users/foo` admin-only, while `/api/users/me` and `/api/users/me/*` (for example `/api/users/me/watch-list`) retain self/viewer behavior.

- Replace inline role comparisons with `isVerifiedRole` from `~/services/prisma.client`:
  - admin path: `isVerifiedRole(user, "ADMIN")`
  - admin user lookup: `isVerifiedRole(user, "ADMIN")`
  - GET data: `isVerifiedRole(user, "VIEWER")`
  - POST avatar: `isVerifiedRole(user, "VIEWER")`
  - PATCH `/api/users/me`: `isVerifiedRole(user, "VIEWER")`
  - POST other/editor mutations/PATCH other/DELETE/other methods: `isVerifiedRole(user, "EDITOR")`

### 2. A3: `src/services/prisma.client.ts`

- Export a shared predicate:

  ```ts
  export type VerifiedRoleUser = {
    role: Role;
    emailVerified: boolean;
  };

  export function isVerifiedRole(
    user: VerifiedRoleUser | null | undefined,
    role: Role,
  ): boolean {
    return Boolean(
      user && user.emailVerified && RoleLevel[user.role] >= RoleLevel[role],
    );
  }
  ```

  Widen `isRoleLevel(user: Pick<User, "role">, role: Role)` if needed to keep its existing behavior while accepting role-only objects; make `isAdmin(user)` return `isVerifiedRole(user, "ADMIN")` and `isEditor(user)` return `isVerifiedRole(user, "EDITOR")`; leave `isViewer` unchanged for existing callers.

### 3. A1: `src/composables/useActiveEvent.ts`

- Replace `requestedUserId` state with a session key that includes verification:

  ```ts
  const requestedSessionKey = useState<string | null>(
    "active-event-requested-session",
    () => null,
  );

  function sessionKey() {
    const id = user.value?.id ?? null;
    return id ? `${id}:${Boolean(user.value?.emailVerified)}` : null;
  }
  ```

- Inside the `useAsyncData` handler:
  - `const key = sessionKey(); requestedSessionKey.value = key;`
  - if `!key` (no user id), set `error.value = null` and return `{ data: null }`.
  - set `error.value = null` before the request; keep existing `requestFetch("/api/events/active", { retry: false })` and catch assignment.
- Watch `() => sessionKey()` instead of `() => user.value?.id`:
  - `const targetKey = newKey;`
  - await in-flight `_asyncDataPromises["active-event"]` if present;
  - if `sessionKey() !== targetKey` return;
  - if `requestedSessionKey.value === targetKey` return;
  - `await asyncData.refresh();`
- Existing session-switch/sign-out request-count behavior stays unchanged; unverified-to-verified same-id transition now refreshes active-event data and clears stale error on success.

### 4. SEC-2 + A2: new `src/server/utils/movie-viewing.server.ts` and thin handlers

Create helper:

```ts
import type { H3Event } from "h3";
import { z } from "zod";
import type { MovieViewingUpdateManyMutationInput } from "~/generated/prisma/models/MovieViewing";
import { prisma } from "~/services/prisma.server";

const movieViewingIdSchema = z.string().uuid();

export function parseMovieViewingId(event: H3Event): string {
  const id = getRouterParam(event, "id");
  if (!id || !movieViewingIdSchema.safeParse(id).success) {
    throw createError({ statusCode: 400, statusMessage: "Bad Request" });
  }
  return id;
}

async function throwMissingOrLockedMovieViewing(id: string): Promise<never> {
  const viewing = await prisma.movieViewing.findFirst({
    where: { id },
    select: { id: true, event: { select: { isLocked: true } } },
  });
  if (!viewing) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
  throw createError({ statusCode: 403, statusMessage: "Forbidden" });
}

export async function updateMutableMovieViewing(
  event: H3Event,
  data: MovieViewingUpdateManyMutationInput,
) {
  const id = parseMovieViewingId(event);
  const updated = await prisma.movieViewing.updateManyAndReturn({
    where: { id, event: { isLocked: false } },
    data,
  });
  const first = updated[0];
  if (!first) {
    return throwMissingOrLockedMovieViewing(id);
  }
  return first;
}

export async function deleteMutableMovieViewing(event: H3Event) {
  const id = parseMovieViewingId(event);
  const viewing = await prisma.movieViewing.findFirst({ where: { id } });
  if (!viewing) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
  const deleted = await prisma.movieViewing.deleteMany({
    where: { id, event: { isLocked: false } },
  });
  if (deleted.count === 0) {
    return throwMissingOrLockedMovieViewing(id);
  }
  return viewing;
}
```

- `src/server/api/movie-viewings/[id].patch.ts`: keep `defineValidatedEventHandler(eventMoviePatchBodySchema, ...)`, call `updateMutableMovieViewing(event, body as MovieViewingUpdateManyMutationInput)` (or narrow body to the validated schema/Prisma input so typecheck passes without `unknown`), remove local id schema/findFirst/throw blocks.
- `src/server/api/movie-viewings/[id].delete.ts`: keep `defineEventHandler`, call `deleteMutableMovieViewing(event)`; remove local id schema/findFirst/throw blocks.
- Atomic conditional where (`event: { isLocked: false }`) prevents lock races; concurrent delete yields count 0 then 404 from state lookup; no unconditional P2025 update/delete path remains.

### 5. T2 + T3: profile reactivity and tests

- `src/pages/users/me/profile.vue`: change card verification icon conditions at `:68-74` to use `isVerified` (`v-if="isVerified"` check, `v-else` warning) and add `data-cy="profile-verified-icon"` / `data-cy="profile-unverified-icon"` markers.
- Keep `isVerified` computed from `useAuth()` and links/note markers from original spec.
- `cypress/e2e/member-page-fixtures.ts`: align same-user transition fixtures so verification changes only `emailVerified`: set `verifiedEditorSession` to `{ id: "unverified-1", email: "unverified@example.com", emailVerified: true, role: "EDITOR", name: "Verified Editor" }` (same id/email as `unverifiedEditorSession`) and set `unverifiedViewerSession` to `{ id: "viewer-1", email: "viewer@example.com", emailVerified: false, role: "VIEWER", name: "Viewer" }` (same id/email as `viewerSession`). T6/T7/T8/T18/T20 then prove same-id `emailVerified` transitions, not id-change refreshes.
- `cypress/e2e/profile-access.cy.ts`:
  - Keep existing static unverified/verified cases.
  - Add **mounted profile transition**: start unverified viewer session via `/install` + visibility refresh; intercept `/api/users/me` with unverified profile; push `/users/me/profile`; assert unverified note/unverified icon present and edit/upload links absent. Switch `/api/auth/session*` stub to `viewerSession`, `triggerVisibilityRefresh()`, wait `@session`; without navigation assert edit/upload links appear, verify note disappears, `profile-unverified-icon` disappears, and `profile-verified-icon` appears (even though fetched `/api/users/me` still has `emailVerified: false`, proving reactive session icon).
  - Add **mounted guarded-route transition**: start unverified viewer session, push `/users/me/profile/edit`; assert verify message visible and no `input[name="name"]`; switch to `viewerSession`, trigger visibility refresh, wait session; assert input `name` appears and verify message disappears without navigation. Add the same transition to `/users/me/profile/upload-avatar` if straightforward (assert file input appears/message disappears).
- `src/pages/users/me/profile/edit.vue` and `upload-avatar.vue` keep reactive `isVerified` guards from original spec.

### 6. Tests and verification

- Update/add unit tests:
  - `test/unit/authorization.spec.ts`: update normalize test; add `%23`/decoded `#`/double-slash/self-subtree/admin boundary cases; all existing matrix cases remain.
  - `test/unit/auth-middleware.spec.ts`: add wiring cases for `/api/users/#foo` (verified viewer denied 400; verified admin allowed and context set), `/api/users/me#foo` (unverified denied), `/api/users//` (viewer denied), `/api/users/me` and `/api/users/me/` (self allowed), `/api/users/me/watch-list` (verified viewer allowed), plus existing cases.
  - `test/unit/movie-viewings.spec.ts`: mock `updateManyAndReturn`, `deleteMany`, `findFirst`; assert PATCH/DELETE call conditional where `{ id, event: { isLocked: false } }`; malformed 400; missing 404; locked/concurrent 403; update returns first row; delete returns fetched viewing; `deleteMany.count=0` with missing viewing 404 and with locked viewing 403; no unconditional `update`/`delete` calls asserted.
  - `test/unit/role-helpers.spec.ts` (new): verify `isVerifiedRole`, `isAdmin`, `isEditor` true/false for role levels and emailVerified null/false/true, including unverified admin/editor false.
  - Existing admin/projection/helper tests continue passing.
- Update `cypress/e2e/events-states.cy.ts`:
  - Add **layout active-event recovery** test: intercept `GET /api/events/active*` with first response 400 and second `activeEventFixture`; visit `/install` with unverified editor session + visibility refresh (using existing `visitInstallWithSession`), wait first `@activeEvent`; assert no Watch Lists editor menu; switch session stub to `verifiedEditorSession`, trigger visibility refresh, wait `@session`; assert `@activeEvent.all` length 2, open Watch Lists summary, assert dropdown contains `"Stinkfest 25"`; this proves `useActiveEvent` refreshes on verified transition and clears error.
  - Keep existing T20 Add Event/event-controls reveal tests.
- Update `cypress/e2e/what-to-watch.cy.ts` unchanged from original spec (T17/T18) and `profile-access.cy.ts` new transition tests.
- Verification commands: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`; Prettier check/write touched files. Built-server Cypress:
  - Token/uncredentialed spec run (same list as implementation) expected all pass including new tests.
  - Credential-dependent specs run with a temporary verified ADMIN in Firebase tenant + Prisma (create, run, delete in trap; never print secrets): `auth.cy.ts`, `add-movie.cy.ts`, `events.cy.ts`, `home.cy.ts`, `remove-movie-modal.cy.ts`; run full Cypress suite if possible and record skipped specs.
  - Exercise movie-viewing PATCH/DELETE through real built server + dev DB middleware (for example temp editor session PATCH/DELETE on a disposable test viewing/event or Cypress flow) and record results; clean up temp data.
  - Signed-in manual QA checklist from ticket #309: admin users list/invite/edit/delete/send-verification; unverified banner/profile/resend/recovery; viewer profile; editor locked/malformed/missing viewings; What to Watch contributor fallback. Complete what can be automated/local; record human-only items.

## Data and interface shapes

- Authorization helper `normalizeAuthorizationPath` keeps `#` and returns query-free path with trailing slashes removed; `/api/users` and non-self `/api/users/**` GET admin-only; `/api/users/me` and `/api/users/me/**` retain self/viewer behavior.
- `isVerifiedRole(user, role)` boolean; `isAdmin`/`isEditor` delegate; `isRoleLevel`/`isViewer` unchanged.
- `useActiveEvent` state key `"active-event-requested-session"` stores `null` or `${userId}:${verified}`; session key changes on id or emailVerified change; no new HTTP contract.
- Movie-viewing helper returns updated viewing row for PATCH and deleted viewing row for DELETE; errors unchanged 400/403/404; conditional Prisma where `{ id, event: { isLocked: false } }`.
- Profile markers: `profile-verified-icon`, `profile-unverified-icon` added; existing `profile-edit-link`, `profile-upload-avatar-link`, `profile-verify-email-note`, `profile-edit-verify-message`, `profile-avatar-verify-message` unchanged.

## Test cases

New/updated tests fail before fixes for SEC-1, A1, SEC-2/A2, T2/T3, and A3 where applicable; existing regression tests remain green.

1. **T1 authorization normalization/security (`test/unit/authorization.spec.ts`):** `normalizeAuthorizationPath("/api/users/me/?x=1#h")` returns `"/api/users/me"`; `normalizeAuthorizationPath("/api/users/#foo")` returns `"/api/users/#foo"`; `GET /api/users/#foo`, `/api/users/me#foo`, `/api/users//`, `/api/users//foo`, `/api/users/abc` allowed only verified `ADMIN` (verified viewer/editor and unverified admin denied 400); `GET /api/users/me` and `/api/users/me/` allowed any signed-in; `GET /api/users/me/watch-list` verified viewer allowed/unverified denied.
2. **T2 middleware path wiring (`test/unit/auth-middleware.spec.ts`):** with verified viewer session, middleware rejects `/api/users/#foo`, `/api/users/me#foo`, `/api/users//` with 400 and leaves context unset; with verified admin session allows `/api/users/#foo` and sets context; unverified viewer `/api/users/me` and `/api/users/me/` allowed with context; verified viewer `/api/users/me/watch-list` allowed with context.
3. **T3 role helper (`test/unit/role-helpers.spec.ts`):** `isVerifiedRole` true for verified viewer/editor/admin at/above threshold, false for unverified admin/editor and null/undefined; `isAdmin`/`isEditor` behave accordingly; `isRoleLevel`/`isViewer` unchanged.
4. **T4 movie-viewing PATCH atomic guards (`test/unit/movie-viewings.spec.ts`):** malformed id 400 without Prisma; `updateManyAndReturn` called with `where: { id, event: { isLocked: false } }, data: body`; empty update + `findFirst` null -> 404; empty update + `findFirst` locked -> 403; non-empty update returns first row; no call to `prisma.movieViewing.update`.
5. **T5 movie-viewing DELETE atomic guards:** malformed id 400; `findFirst` null -> 404; `deleteMany` called with conditional where; `deleteMany.count=0` + `findFirst` null (concurrent delete) -> 404; `deleteMany.count=0` + `findFirst` locked -> 403; success returns fetched viewing; no call to `prisma.movieViewing.delete`.
6. **T6 layout active-event recovery (`cypress/e2e/events-states.cy.ts`):** token-gated test with first active-event response 400 and second `activeEventFixture`; unverified editor `/install` session/visibility refresh -> first request/error; switch to `verifiedEditorSession` (same id `unverified-1` as `unverifiedEditorSession`, only `emailVerified` flips), trigger visibility refresh, wait session -> second `@activeEvent`, @activeEvent.all length 2, Watch Lists dropdown contains `"Stinkfest 25"`; no reload/navigation.
7. **T7 profile mounted transition (`cypress/e2e/profile-access.cy.ts`):** token-gated test on `/users/me/profile` with unverified viewer fixture (id `viewer-1`) + `/api/users/me` still `emailVerified:false`; switch session stub to `viewerSession` (same id `viewer-1`, `emailVerified:true`), trigger visibility refresh, wait session; assert edit/upload links appear, verify note disappears, unverified icon disappears, verified icon appears without navigation.
8. **T8 guarded-route mounted transition (`cypress/e2e/profile-access.cy.ts`):** token-gated test on `/users/me/profile/edit` (and `/users/me/profile/upload-avatar` if added) starting unverified viewer (`viewer-1`, `emailVerified:false`); switch session stub to `viewerSession` (same id, `emailVerified:true`), trigger visibility refresh, wait session; assert form input(s) appear and verify message disappears without navigation.
9. **T9 existing regression suites:** `pnpm test` all unit files pass including existing email/resend tests; Cypress token/uncredentialed specs (active-event-response, events-states, home-preview, install, log-movie, profile-access, public-shell, watch-list-response, what-to-watch) pass; credential-dependent specs run with temp admin token if credentials available or explicitly recorded unrun; manual QA checklist recorded.

## Verification commands

Run from `/Users/chris/.local/share/opencode/worktree/5180d9/311-member-page-states`; never print secrets. Record baseline before edits.

1. `pnpm test` (expect all unit files green; new/updated tests pass; existing 48 tests plus new role helper tests); `pnpm typecheck` exit 0; `pnpm lint` exit 0; `pnpm build` exit 0.
2. Prettier check/write touched files.
3. Built-server Cypress on free port (e.g. 3011) with `AUTH_ORIGIN=http://localhost:3011/api/auth`, sourced local `.env`, temporary verified EDITOR session token: run token/uncredentialed spec list and expect all pass including new transition/layout tests. Then, if temporary Firebase tenant ADMIN + Prisma ADMIN credentials can be created (delete in cleanup trap), run credential-dependent specs `auth.cy.ts`, `add-movie.cy.ts`, `events.cy.ts`, `home.cy.ts`, `remove-movie-modal.cy.ts`; record results. Exercise real middleware/DB movie-viewing PATCH/DELETE and clean up disposable data. Record any unrun specs/manual QA explicitly.
4. Complete/record signed-in manual QA from ticket #309; signed-in production/staging authorization and PII audit remains required before release under the recorded human scope exception.

## Docs and generated updates

- Create this review-fix spec revision; after challenge pass set original spec frontmatter status `superseded` and link revision on #309; update spec/implement/review reports and ticket comments; no glossary/ADR/schema/migration/generated client/infrastructure updates. Commit locally only after fixes implemented; do not push/PR.

## Rollback and stop points

- Rollback per fix: revert touched files/tests; no schema/data migration. Reverting SEC-1/A1/SEC-2 reopens review findings; revert only with owner awareness.
- Stop and route back to planning/human if: `useActiveEvent` key change causes duplicate active-event requests or breaks existing session-switch/sign-out tests in public-shell; conditional Prisma `updateManyAndReturn`/relation filter not supported by installed Prisma 7.10.1; `/api/users/me/**` admin classification blocks a legitimate self route; profile transition cannot update reactively without new product behavior; or any accepted finding requires behavior/scope change beyond approved plan/spec.

## Open gaps

None. A4 remains advisory (select/type drift guard) and is not changed in this fix loop; inherited discovery audits remain open under the recorded human scope exception, with signed-in authorization/PII audit required before release.
