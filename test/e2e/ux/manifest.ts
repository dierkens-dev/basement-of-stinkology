import type {
  UxExpectedDiagnostic,
  UxInvariantId,
  UxManifestEntry,
  UxRole,
  UxSetupKind,
  UxViewportId,
} from "./types";
import { UX_VIEWPORT_IDS } from "./viewports";

const ALL_VIEWPORTS = UX_VIEWPORT_IDS;
const MOBILE_VIEWPORTS = UX_VIEWPORT_IDS.filter(
  (id) => Number(id.split("x")[0]) < 1024,
);
const DRAWER_VIEWPORTS = UX_VIEWPORT_IDS.filter(
  (id) => Number(id.split("x")[0]) < 1280,
);

function titleFromId(id: string): string {
  const words = id.split("-");
  return words
    .map((word, index) =>
      index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word,
    )
    .join(" ");
}

type EntryOptions = {
  slice: 1 | 2;
  viewports?: readonly UxViewportId[];
  setup?: { kind: UxSetupKind; query?: string };
  expectedStatus?: number;
  expectedDiagnostics?: readonly UxExpectedDiagnostic[];
  closeTo?: string;
};

function entry(
  id: string,
  role: UxRole,
  path: string,
  requiredContent: UxManifestEntry["requiredContent"],
  options: EntryOptions,
): UxManifestEntry {
  return {
    id,
    title: titleFromId(id),
    path,
    role,
    ...options,
    requiredContent,
  };
}

function modal(
  id: string,
  role: UxRole,
  path: string,
  closeTo: string,
  requiredContent: UxManifestEntry["requiredContent"],
  options: Omit<EntryOptions, "slice" | "closeTo"> = {},
): UxManifestEntry {
  return entry(
    id,
    role,
    path,
    [{ selector: ".modal-box" }, ...requiredContent],
    { slice: 1, ...options, closeTo },
  );
}

export const UX_MANIFEST: readonly UxManifestEntry[] = [
  entry(
    "public-home",
    "guest",
    "/",
    [{ selector: '[data-cy="public-landing"]' }],
    { slice: 1 },
  ),
  entry("public-faq", "guest", "/faq", [{ selector: '[data-cy="faq-page"]' }], {
    slice: 1,
  }),
  entry(
    "public-privacy",
    "guest",
    "/privacy",
    [{ selector: "h1", text: "Privacy notice" }],
    { slice: 1 },
  ),
  entry("public-install", "guest", "/install", [{ selector: "h1" }], {
    slice: 1,
  }),
  entry(
    "public-changelog",
    "guest",
    "/changelog",
    [{ selector: '[data-cy="changelog-page"]' }],
    { slice: 1 },
  ),
  entry(
    "public-sign-in",
    "guest",
    "/sign-in",
    [{ selector: ".card" }, { selector: "h1", text: "Sign In" }],
    { slice: 1 },
  ),
  entry(
    "public-sign-in-error",
    "guest",
    "/sign-in?error=CredentialsSignin",
    [{ selector: ".card" }, { selector: "h1", text: "Sign In" }],
    { slice: 1 },
  ),
  entry(
    "public-sign-up",
    "guest",
    "/sign-up",
    [{ selector: ".card" }, { selector: ".card", text: "Invite Only" }],
    { slice: 1 },
  ),
  entry(
    "public-password-reset",
    "guest",
    "/password-reset",
    [{ selector: ".card" }, { selector: ".card", text: "Reset Password" }],
    { slice: 1 },
  ),
  entry(
    "public-sign-in-with-email",
    "guest",
    "/sign-in-with-email",
    [{ selector: ".card" }, { selector: ".card", text: "Sign In with Email" }],
    { slice: 1 },
  ),
  entry(
    "public-password-update",
    "guest",
    "/password-update?oobCode=test",
    [{ selector: ".card" }, { selector: ".card", text: "Update Password" }],
    { slice: 1 },
  ),
  entry(
    "public-email-verified",
    "guest",
    "/email-verified",
    [{ selector: ".alert-success", text: "verified" }],
    { slice: 1 },
  ),
  entry(
    "public-missing-404",
    "guest",
    "/ux-missing-route",
    [
      { selector: '[data-cy="public-header"]' },
      { selector: "h1", text: "404" },
    ],
    {
      slice: 1,
      expectedStatus: 404,
      expectedDiagnostics: [
        {
          kind: "console-error",
          message:
            "Failed to load resource: the server responded with a status of 404 (Page not found: /ux-missing-route)",
          path: "/ux-missing-route",
          status: 404,
          justification:
            "Expected document 404 for the signed-out missing-path manifest entry.",
        },
      ],
    },
  ),
  entry(
    "public-mobile-menu",
    "guest",
    "/",
    [
      { selector: '[data-cy="public-mobile-menu"][open]' },
      { selector: '[data-cy="public-nav-faq-mobile"]' },
    ],
    {
      slice: 2,
      viewports: MOBILE_VIEWPORTS,
      setup: { kind: "open-public-menu" },
    },
  ),
  entry(
    "home-viewer",
    "viewer",
    "/",
    [
      { selector: '[data-cy="home-hub"]' },
      { selector: '[data-cy="home-readonly-note"]' },
    ],
    { slice: 1 },
  ),
  entry("home-editor", "editor", "/", [{ selector: '[data-cy="home-hub"]' }], {
    slice: 1,
  }),
  entry(
    "home-unverified",
    "unverified",
    "/",
    [
      { selector: ".alert-warning", text: "Verify your email" },
      { selector: '[data-cy="home-error"]' },
    ],
    { slice: 1 },
  ),
  entry(
    "events-viewer",
    "viewer",
    "/events",
    [{ selector: '[data-cy="events-list"]' }],
    { slice: 1 },
  ),
  entry(
    "events-editor",
    "editor",
    "/events",
    [
      { selector: '[data-cy="events-list"]' },
      { selector: '[data-cy="events-playlist"]' },
    ],
    { slice: 1 },
  ),
  entry(
    "events-editor-bottom",
    "editor",
    "/events",
    [{ selector: '[data-cy="events-playlist"]' }],
    { slice: 2, setup: { kind: "scroll-to-bottom" } },
  ),
  entry(
    "event-active-viewer",
    "viewer",
    "/events/stinkfest-25",
    [{ selector: "h1", text: "Stinkfest 25" }],
    { slice: 1 },
  ),
  entry(
    "event-active-editor",
    "editor",
    "/events/stinkfest-25",
    [{ selector: "h1", text: "Stinkfest 25" }],
    { slice: 1 },
  ),
  entry(
    "event-active-editor-reveal",
    "editor",
    "/events/stinkfest-25",
    [
      { selector: "h1", text: "Stinkfest 25" },
      {
        selector:
          '[data-ux-hover-only] a[href*="/events/stinkfest-25/edit-movie"]',
      },
    ],
    { slice: 2, setup: { kind: "reveal-card-actions" } },
  ),
  entry(
    "event-active-admin",
    "admin",
    "/events/stinkfest-25",
    [{ selector: "h1", text: "Stinkfest 25" }],
    { slice: 1 },
  ),
  entry(
    "event-locked-viewer",
    "viewer",
    "/events/stinkfest-24",
    [{ selector: "h1", text: "Stinkfest 24" }],
    { slice: 1 },
  ),
  entry(
    "event-locked-admin",
    "admin",
    "/events/stinkfest-24",
    [{ selector: "h1", text: "Stinkfest 24" }],
    { slice: 1 },
  ),
  entry(
    "event-archived-admin",
    "admin",
    "/events/stinkfest-23",
    [{ selector: "h1", text: "Stinkfest 23" }],
    { slice: 1 },
  ),
  entry(
    "what-to-watch-viewer",
    "viewer",
    "/movies/what-to-watch",
    [
      { selector: "h1", text: "What to watch" },
      { selector: '[data-cy="what-to-watch-readonly-note"]' },
    ],
    { slice: 1 },
  ),
  entry(
    "what-to-watch-editor",
    "editor",
    "/movies/what-to-watch",
    [{ selector: "h1", text: "What to watch" }],
    { slice: 1 },
  ),
  entry(
    "watch-list-viewer",
    "viewer",
    "/users/me/watch-list",
    [{ selector: "h1", text: "Watch List" }],
    { slice: 1 },
  ),
  entry(
    "watch-list-viewer-hash",
    "viewer",
    "/users/me/watch-list#66666666-6666-4666-8666-666666666662",
    [
      { selector: "h1", text: "Watch List" },
      { selector: '[data-cy="movie-new-badge"]' },
    ],
    { slice: 2, setup: { kind: "watch-list-hash" } },
  ),
  entry(
    "watch-list-editor",
    "editor",
    "/users/me/watch-list",
    [{ selector: "h1", text: "Watch List" }],
    { slice: 1 },
  ),
  entry(
    "default-watch-list-viewer",
    "viewer",
    "/users/me/default-watch-list",
    [{ selector: "h1", text: "Default Watch List" }],
    { slice: 1 },
  ),
  entry(
    "profile-viewer",
    "viewer",
    "/users/me/profile",
    [
      { selector: '[data-cy="profile-edit-link"]' },
      { selector: '[data-cy="profile-upload-avatar-link"]' },
    ],
    { slice: 1 },
  ),
  entry(
    "profile-unverified",
    "unverified",
    "/users/me/profile",
    [{ selector: '[data-cy="profile-verify-email-note"]' }],
    { slice: 1 },
  ),
  entry(
    "signed-in-drawer-open",
    "editor",
    "/events",
    [{ selector: ".drawer-side" }, { selector: '[data-cy="sign-out-mobile"]' }],
    {
      slice: 2,
      viewports: DRAWER_VIEWPORTS,
      setup: { kind: "open-drawer" },
    },
  ),
  entry(
    "avatar-menu-open",
    "admin",
    "/",
    [
      { selector: '[data-cy="avatar-menu"]' },
      { selector: '[data-cy="avatar-menu"] a[href="/admin/users"]' },
    ],
    {
      slice: 2,
      viewports: ["1280x800"],
      setup: { kind: "open-avatar-menu" },
    },
  ),
  entry(
    "admin-users-admin",
    "admin",
    "/admin/users",
    [{ selector: "table", text: "admin@example.test" }],
    { slice: 1 },
  ),
  modal("add-event", "editor", "/events/add-event", "/events", [
    { selector: ".modal-box h2", text: "Add Event" },
  ]),
  modal(
    "lock-event",
    "admin",
    "/events/stinkfest-25/lock-event",
    "/events/stinkfest-25",
    [{ selector: ".modal-box h2", text: "Lock Event" }],
  ),
  modal(
    "unlock-event",
    "admin",
    "/events/stinkfest-24/unlock-event",
    "/events/stinkfest-24",
    [{ selector: ".modal-box h2", text: "Unlock Event" }],
  ),
  modal(
    "set-event-active",
    "admin",
    "/events/stinkfest-23/set-event-active",
    "/events/stinkfest-23",
    [{ selector: ".modal-box h2", text: "Set Event Active" }],
  ),
  modal(
    "upload-backdrop",
    "editor",
    "/events/stinkfest-25/upload-backdrop",
    "/events/stinkfest-25",
    [{ selector: ".modal-box h2", text: "Upload Backdrop" }],
  ),
  modal(
    "log-movie-idle",
    "editor",
    "/events/stinkfest-25/log-movie",
    "/events/stinkfest-25",
    [{ selector: '[data-cy="log-movie-idle"]' }],
  ),
  modal(
    "log-movie-results",
    "editor",
    "/events/stinkfest-25/log-movie",
    "/events/stinkfest-25",
    [{ selector: '[data-cy="log-movie-result"]', text: "Fake Search Movie" }],
    { slice: 2, setup: { kind: "search-results", query: "matrix" } },
  ),
  modal(
    "edit-movie",
    "editor",
    "/events/stinkfest-25/edit-movie?id=88888888-8888-4888-8888-888888888881",
    "/events/stinkfest-25",
    [{ selector: ".modal-box h2", text: "Edit The Matrix View" }],
  ),
  modal(
    "remove-movie-editor",
    "editor",
    "/events/stinkfest-25/remove-movie?id=88888888-8888-4888-8888-888888888881",
    "/events/stinkfest-25",
    [
      { selector: ".modal-box h2", text: "Remove Movie" },
      { selector: ".modal-box", text: "The Matrix" },
    ],
  ),
  modal(
    "add-watchlist-movie-idle",
    "editor",
    "/users/me/watch-list/add-movie",
    "/users/me/watch-list",
    [{ selector: '[data-cy="add-movie-idle"]' }],
  ),
  modal(
    "add-watchlist-movie-results",
    "editor",
    "/users/me/watch-list/add-movie",
    "/users/me/watch-list",
    [{ selector: '[data-cy="add-movie-result"]', text: "Fake Search Movie" }],
    { slice: 2, setup: { kind: "search-results", query: "matrix" } },
  ),
  modal(
    "remove-watchlist-movie-viewer",
    "viewer",
    "/users/me/watch-list/remove-movie?id=77777777-7777-4777-8777-777777777771",
    "/users/me/watch-list",
    [
      { selector: ".modal-box h2", text: "Remove Movie" },
      { selector: ".modal-box", text: "Heat" },
    ],
  ),
  modal(
    "add-what-to-watch-movie-idle",
    "editor",
    "/movies/what-to-watch/add-movie",
    "/movies/what-to-watch",
    [{ selector: '[data-cy="add-movie-idle"]' }],
  ),
  modal(
    "add-what-to-watch-movie-results",
    "editor",
    "/movies/what-to-watch/add-movie",
    "/movies/what-to-watch",
    [{ selector: '[data-cy="add-movie-result"]', text: "Fake Search Movie" }],
    { slice: 2, setup: { kind: "search-results", query: "matrix" } },
  ),
  modal(
    "profile-edit-viewer",
    "viewer",
    "/users/me/profile/edit",
    "/users/me/profile",
    [{ selector: ".modal-box h2", text: "Edit viewer@example.test" }],
  ),
  modal(
    "profile-edit-unverified",
    "unverified",
    "/users/me/profile/edit",
    "/users/me/profile",
    [
      {
        selector: '[data-cy="profile-edit-verify-message"]',
        text: "Verify your email",
      },
    ],
  ),
  modal(
    "profile-upload-avatar-viewer",
    "viewer",
    "/users/me/profile/upload-avatar",
    "/users/me/profile",
    [{ selector: ".modal-box h2", text: "Upload Avatar" }],
  ),
  modal(
    "profile-upload-avatar-unverified",
    "unverified",
    "/users/me/profile/upload-avatar",
    "/users/me/profile",
    [
      {
        selector: '[data-cy="profile-avatar-verify-message"]',
        text: "Verify your email",
      },
    ],
  ),
  modal(
    "admin-invite-user",
    "admin",
    "/admin/users/invite-user",
    "/admin/users",
    [{ selector: ".modal-box h2", text: "Invite User" }],
  ),
  modal(
    "admin-edit-user",
    "admin",
    "/admin/users/edit?id=33333333-3333-4333-8333-333333333333",
    "/admin/users",
    [{ selector: ".modal-box h2", text: "Edit viewer@example.test" }],
  ),
  modal(
    "admin-send-verification",
    "admin",
    "/admin/users/send-verification-email?id=44444444-4444-4444-8444-444444444444",
    "/admin/users",
    [
      { selector: ".modal-box h2", text: "Send Verification Email" },
      { selector: ".modal-box", text: "unverified@example.test" },
    ],
  ),
  modal(
    "admin-delete-user",
    "admin",
    "/admin/users/delete?id=22222222-2222-4222-8222-222222222222",
    "/admin/users",
    [
      { selector: ".modal-box h2", text: "Delete User" },
      { selector: ".modal-box", text: "editor@example.test" },
    ],
  ),
];

export const entryCount = UX_MANIFEST.length;

export const expectedCheckCount = UX_MANIFEST.reduce(
  (total, item) => total + (item.viewports?.length ?? ALL_VIEWPORTS.length),
  0,
);

export function entriesForViewport(
  viewportId: UxViewportId,
): readonly UxManifestEntry[] {
  return UX_MANIFEST.filter(
    (item) => !item.viewports || item.viewports.includes(viewportId),
  );
}

const VALID_ROLES: ReadonlySet<string> = new Set<UxRole>([
  "guest",
  "viewer",
  "editor",
  "admin",
  "unverified",
]);
const VALID_INVARIANTS: ReadonlySet<string> = new Set<UxInvariantId>([
  "route-load",
  "page-overflow",
  "container-bounds",
  "viewport-bounds",
  "header-clearance",
  "fixed-action-clearance",
  "nested-horizontal-scroll",
  "touch-target",
  "images-assets",
  "diagnostics",
  "dialog-focus-escape",
  "role-visibility",
]);

function pathnameOf(path: string): string {
  return new URL(path, "http://ux.local").pathname;
}

function validateManifest() {
  const ids = new Set<string>();
  for (const item of UX_MANIFEST) {
    if (!item.id || ids.has(item.id)) {
      throw new Error(`Duplicate or empty UX manifest id: ${item.id}`);
    }
    ids.add(item.id);
    if (!VALID_ROLES.has(item.role)) {
      throw new Error(`Invalid role for ${item.id}: ${item.role}`);
    }
    if (item.requiredContent.length === 0) {
      throw new Error(`Missing required content for ${item.id}`);
    }
    if (item.slice !== 1 && item.slice !== 2) {
      throw new Error(`Invalid slice for ${item.id}`);
    }
    if (item.closeTo && !item.closeTo.startsWith("/")) {
      throw new Error(`Invalid closeTo for ${item.id}`);
    }
    for (const viewport of item.viewports ?? []) {
      if (!ALL_VIEWPORTS.includes(viewport)) {
        throw new Error(`Invalid viewport ${viewport} for ${item.id}`);
      }
    }
    for (const diagnostic of item.expectedDiagnostics ?? []) {
      if (!diagnostic.justification.trim()) {
        throw new Error(`Missing diagnostic justification for ${item.id}`);
      }
      if (
        diagnostic.path !== pathnameOf(item.path) ||
        item.expectedStatus !== 404
      ) {
        throw new Error(
          `Invalid expected diagnostic path/status for ${item.id}`,
        );
      }
      if (!VALID_INVARIANTS.has("route-load")) {
        throw new Error("Invariant registry missing");
      }
    }
  }
}

validateManifest();
