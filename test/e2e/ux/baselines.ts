import {
  UX_INVARIANTS,
  type UxBaselineRecord,
  type UxViolation,
} from "./types";
import { UX_VIEWPORT_IDS } from "./viewports";

// Known audit debt only. Each record points to its linked fix ticket.
export const UX_BASELINES: readonly UxBaselineRecord[] = [
  {
    id: "ux-371-admin-users-admin-touch-target-b0518964",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-c6fb9ea6",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-f6891e4a",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-f1c7c9b3",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-2ec32d1b",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-2af3f8e1",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-898ae4ae",
    entry: "admin-users-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-607b9be5",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="home-preview-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-68c585b2",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-fe77847c",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-b841ec9c",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="refresh-movie-json"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-fecf5f0b",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="sign-out"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-9bc05a3d",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/admin/users"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-9ee592b4",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-c0b8499a",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-5b1096fb",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-232d161d",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-9cd4c879",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/profile"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-fd63e60d",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-avatar-menu-open-touch-target-e8157c72",
    entry: "avatar-menu-open",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-default-watch-list-viewer-touch-target-c7734b0c",
    entry: "default-watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-default-watch-list-viewer-touch-target-4ebfd4ee",
    entry: "default-watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-default-watch-list-viewer-touch-target-2d0d30d5",
    entry: "default-watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-default-watch-list-viewer-touch-target-7afbfad1",
    entry: "default-watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-370-event-active-admin-fixed-action-clearance-3b9e8273",
    entry: "event-active-admin",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-25/lock-event"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-370-event-active-admin-fixed-action-clearance-85819922",
    entry: "event-active-admin",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-25/upload-backdrop"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-f71ddf84",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-63709599",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-63b4ab20",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-d8adc7cd",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-ebd16289",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-04581df5",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-admin-touch-target-2f124aa2",
    entry: "event-active-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-370-event-active-editor-fixed-action-clearance-dbb8c0c4",
    entry: "event-active-editor",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-25/upload-backdrop"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-dda4c66c",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-b27625da",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-3f917a4e",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-9709bfc9",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-733d3d33",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-8d5474b7",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-touch-target-46875a9f",
    entry: "event-active-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-370-event-active-editor-reveal-fixed-action-clearance-afd342bf",
    entry: "event-active-editor-reveal",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-25/upload-backdrop"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-4e2a0b03",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-1581e84a",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-372-event-active-editor-reveal-touch-target-bf57bb2e",
    entry: "event-active-editor-reveal",
    viewports: ["320x568", "360x640", "375x812", "375x667", "768x1024"],
    invariant: "touch-target",
    target: "[data-ux-hover-only]",
    issue: 372,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/372",
    reason:
      "Hidden hover-only card control debt tracked by #372 until touch layouts expose card actions.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-e3f203b6",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-372-event-active-editor-reveal-touch-target-b3f3403e",
    entry: "event-active-editor-reveal",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      'a[href="/events/stinkfest-25/edit-movie?id=88888888-8888-4888-8888-888888888881"]',
    issue: 372,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/372",
    reason:
      "Movie-card action touch target debt tracked by #372 until card edit/remove controls reach 44x44.",
  },
  {
    id: "ux-372-event-active-editor-reveal-touch-target-e3c78e5b",
    entry: "event-active-editor-reveal",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      'a[href="/events/stinkfest-25/remove-movie?id=88888888-8888-4888-8888-888888888881"]',
    issue: 372,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/372",
    reason:
      "Movie-card action touch target debt tracked by #372 until card edit/remove controls reach 44x44.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-b773ba6a",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-72bb3ce0",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-06cfe7ba",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-editor-reveal-touch-target-d1af16a6",
    entry: "event-active-editor-reveal",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-viewer-touch-target-351ce872",
    entry: "event-active-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-viewer-touch-target-a41f44a0",
    entry: "event-active-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-viewer-touch-target-e9a74a43",
    entry: "event-active-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-active-viewer-touch-target-abd0ce05",
    entry: "event-active-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-370-event-archived-admin-fixed-action-clearance-7d1e95f5",
    entry: "event-archived-admin",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-23/lock-event"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-370-event-archived-admin-fixed-action-clearance-3677576a",
    entry: "event-archived-admin",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-23/set-event-active"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-370-event-archived-admin-fixed-action-clearance-e17fc17a",
    entry: "event-archived-admin",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "fixed-action-clearance",
    target: 'a[href="/events/stinkfest-23/upload-backdrop"]',
    issue: 370,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/370",
    reason:
      "Fixed action clearance debt tracked by #370 until fixed action buttons reserve content clearance.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-0d819d27",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-3869d433",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-f17a6f1a",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-d2271143",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-e79f1481",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-5bb78077",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-archived-admin-touch-target-c5239b75",
    entry: "event-archived-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-0f9d5a49",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-dad71994",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-da273880",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-73cf6f73",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-b4ac026e",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-c2f26d3e",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-admin-touch-target-65d86cb9",
    entry: "event-locked-admin",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-viewer-touch-target-c250e34d",
    entry: "event-locked-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-viewer-touch-target-7855da6b",
    entry: "event-locked-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-viewer-touch-target-6112aa6a",
    entry: "event-locked-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-event-locked-viewer-touch-target-f6484ccb",
    entry: "event-locked-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-373-events-editor-nested-horizontal-scroll-6acf9e2e",
    entry: "events-editor",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-23"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-editor-nested-horizontal-scroll-57fc93e8",
    entry: "events-editor",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-24"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-editor-nested-horizontal-scroll-5f5af0eb",
    entry: "events-editor",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-25"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-371-events-editor-touch-target-0b7ba469",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-126255eb",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-43840de2",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-6c063f9b",
    entry: "events-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-23"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-1716ce09",
    entry: "events-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-24"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-ba4722d3",
    entry: "events-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-beebb66b",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-ddb36a55",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-c95b06fa",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-touch-target-81937ecc",
    entry: "events-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-373-events-editor-bottom-nested-horizontal-scroll-3fd6a152",
    entry: "events-editor-bottom",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-23"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-editor-bottom-nested-horizontal-scroll-9ce8764c",
    entry: "events-editor-bottom",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-24"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-editor-bottom-nested-horizontal-scroll-32e1a73b",
    entry: "events-editor-bottom",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-25"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-8332e34d",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-ec9232b3",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-ec6477e3",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-903f75bf",
    entry: "events-editor-bottom",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-23"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-e6c2bce5",
    entry: "events-editor-bottom",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-24"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-88ac4e26",
    entry: "events-editor-bottom",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-4861e6c7",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-82676bbe",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-569d0236",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-editor-bottom-touch-target-147b537b",
    entry: "events-editor-bottom",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-373-events-viewer-nested-horizontal-scroll-7540bbcd",
    entry: "events-viewer",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-23"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-viewer-nested-horizontal-scroll-8d5b1c86",
    entry: "events-viewer",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-24"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-events-viewer-nested-horizontal-scroll-26f5e908",
    entry: "events-viewer",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-25"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-371-events-viewer-touch-target-abf3dfb7",
    entry: "events-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-64c66747",
    entry: "events-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-0a58bf2b",
    entry: "events-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-3a369855",
    entry: "events-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-23"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-fcdc65e7",
    entry: "events-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-24"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-9ba885e0",
    entry: "events-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-events-viewer-touch-target-424e4842",
    entry: "events-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-d9e91b2d",
    entry: "home-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="home-preview-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-4a1cfb50",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-393d6b22",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-2f4ceece",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-a692bf54",
    entry: "home-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-c284a009",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-16e58e83",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-f747ccfe",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-editor-touch-target-6a157cb7",
    entry: "home-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-9ab5ea22",
    entry: "home-unverified",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="home-error-retry"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-b624def2",
    entry: "home-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-9e4a1b2e",
    entry: "home-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-89f16809",
    entry: "home-unverified",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="resend-verification"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-7a2508f2",
    entry: "home-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-unverified-touch-target-ad9502dd",
    entry: "home-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-35691d70",
    entry: "home-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="home-preview-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-d9c332a4",
    entry: "home-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-3c33098f",
    entry: "home-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-891bf110",
    entry: "home-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-6a93dc08",
    entry: "home-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-home-viewer-touch-target-3b2a2678",
    entry: "home-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-0daaa4c0",
    entry: "profile-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-f7d55791",
    entry: "profile-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-d8bdb950",
    entry: "profile-unverified",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="resend-verification"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-5d71a468",
    entry: "profile-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-420bee25",
    entry: "profile-unverified",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-unverified-touch-target-9a692729",
    entry: "profile-unverified",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="mailto:unverified@example.test"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-upload-avatar-viewer-touch-target-b5902037",
    entry: "profile-upload-avatar-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="avatar-upload-input"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-f8706d7d",
    entry: "profile-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-989fb328",
    entry: "profile-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-6d71f7ca",
    entry: "profile-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="profile-upload-avatar-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-2ac7de65",
    entry: "profile-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-1daeaf05",
    entry: "profile-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-profile-viewer-touch-target-0bf27b5c",
    entry: "profile-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="mailto:viewer@example.test"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-changelog-touch-target-b280f020",
    entry: "public-changelog",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-changelog-touch-target-3dd0e7cc",
    entry: "public-changelog",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-changelog-touch-target-4775155d",
    entry: "public-changelog",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-changelog-touch-target-00660f7a",
    entry: "public-changelog",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-email-verified-touch-target-2511f2cf",
    entry: "public-email-verified",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-email-verified-touch-target-efe8f3db",
    entry: "public-email-verified",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-email-verified-touch-target-c218b1c4",
    entry: "public-email-verified",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-email-verified-touch-target-0965f272",
    entry: "public-email-verified",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-email-verified-touch-target-fe24b9ed",
    entry: "public-email-verified",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-529e3455",
    entry: "public-faq",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-a6abef1e",
    entry: "public-faq",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-873853ae",
    entry: "public-faq",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-a8431694",
    entry: "public-faq",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-cde29ea9",
    entry: "public-faq",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="#about"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-a7625d1d",
    entry: "public-faq",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="#access"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-a436896c",
    entry: "public-faq",
    viewports: ["768x1024", "1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: 'a[href="#events"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-45f58526",
    entry: "public-faq",
    viewports: [
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="#install"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-ec7e2a7e",
    entry: "public-faq",
    viewports: ["768x1024", "1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: 'a[href="#privacy"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-35c196dd",
    entry: "public-faq",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="#roles"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-faq-touch-target-cc225625",
    entry: "public-faq",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="#sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-home-touch-target-cea30fac",
    entry: "public-home",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-home-touch-target-12ea3a21",
    entry: "public-home",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-home-touch-target-9ed7066c",
    entry: "public-home",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-home-touch-target-76ab75bb",
    entry: "public-home",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-install-touch-target-32b9dc2a",
    entry: "public-install",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-install-touch-target-42a866e4",
    entry: "public-install",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-install-touch-target-1e56e6b9",
    entry: "public-install",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-install-touch-target-19a03dee",
    entry: "public-install",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-missing-404-touch-target-36b3be53",
    entry: "public-missing-404",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-missing-404-touch-target-4d8f4ab1",
    entry: "public-missing-404",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-missing-404-touch-target-8692bbce",
    entry: "public-missing-404",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-missing-404-touch-target-55d5cfad",
    entry: "public-missing-404",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-mobile-menu-touch-target-932b3f81",
    entry: "public-mobile-menu",
    viewports: ["320x568", "360x640", "375x812", "375x667", "768x1024"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-mobile-menu-touch-target-e037076c",
    entry: "public-mobile-menu",
    viewports: ["320x568", "360x640", "375x812", "375x667", "768x1024"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-mobile-menu-touch-target-844eb0a3",
    entry: "public-mobile-menu",
    viewports: ["320x568", "360x640", "375x812", "375x667", "768x1024"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-mobile-menu-touch-target-6484671a",
    entry: "public-mobile-menu",
    viewports: ["320x568", "360x640", "375x812", "375x667", "768x1024"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-sign-in-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-reset-touch-target-af86d187",
    entry: "public-password-reset",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-reset-touch-target-a6c056ad",
    entry: "public-password-reset",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-reset-touch-target-c35fdace",
    entry: "public-password-reset",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-reset-touch-target-efb4db10",
    entry: "public-password-reset",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-reset-touch-target-47460f3e",
    entry: "public-password-reset",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-update-touch-target-eb7057b0",
    entry: "public-password-update",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-update-touch-target-26d21f1a",
    entry: "public-password-update",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-update-touch-target-6e99cd05",
    entry: "public-password-update",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-password-update-touch-target-55fbb4b2",
    entry: "public-password-update",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-privacy-touch-target-296b0b8a",
    entry: "public-privacy",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-privacy-touch-target-8975bfe3",
    entry: "public-privacy",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-privacy-touch-target-cf4ba555",
    entry: "public-privacy",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-privacy-touch-target-a4e96a4f",
    entry: "public-privacy",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-00c7cfad",
    entry: "public-sign-in",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-3949f228",
    entry: "public-sign-in",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-444e37a2",
    entry: "public-sign-in",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-be0f5e06",
    entry: "public-sign-in",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-6e3ad3b8",
    entry: "public-sign-in",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="sign-in-install-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-f386a94a",
    entry: "public-sign-in",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/password-reset"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-touch-target-188f18f7",
    entry: "public-sign-in",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/sign-in-with-email"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-2998ad1f",
    entry: "public-sign-in-error",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-e472b502",
    entry: "public-sign-in-error",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-9b8c55d7",
    entry: "public-sign-in-error",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-ea9c7a18",
    entry: "public-sign-in-error",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-5cbd722b",
    entry: "public-sign-in-error",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="sign-in-install-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-98f50e6f",
    entry: "public-sign-in-error",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/password-reset"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-error-touch-target-038be861",
    entry: "public-sign-in-error",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/sign-in-with-email"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-f0fa0bb9",
    entry: "public-sign-in-with-email",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-63b1a956",
    entry: "public-sign-in-with-email",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-fbf09b5c",
    entry: "public-sign-in-with-email",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-91bee5d4",
    entry: "public-sign-in-with-email",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-01ade62f",
    entry: "public-sign-in-with-email",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/password-reset"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-in-with-email-touch-target-c4e77377",
    entry: "public-sign-in-with-email",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-up-touch-target-9ae43479",
    entry: "public-sign-up",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-up-touch-target-3e54d4e4",
    entry: "public-sign-up",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-up-touch-target-be6b765e",
    entry: "public-sign-up",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-nav-privacy-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-public-sign-up-touch-target-40bfbb82",
    entry: "public-sign-up",
    viewports: ["1024x768", "1099x800", "1280x800"],
    invariant: "touch-target",
    target: '[data-cy="public-sign-in"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-373-signed-in-drawer-open-nested-horizontal-scroll-80b609ed",
    entry: "signed-in-drawer-open",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-23"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-signed-in-drawer-open-nested-horizontal-scroll-79035a3b",
    entry: "signed-in-drawer-open",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-24"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-373-signed-in-drawer-open-nested-horizontal-scroll-6ca67a0f",
    entry: "signed-in-drawer-open",
    viewports: ["320x568"],
    invariant: "nested-horizontal-scroll",
    target: '[data-cy="event-stats-stinkfest-25"]',
    issue: 373,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/373",
    reason:
      "Nested horizontal scroll debt tracked by #373 until event stats fit their card width.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-d1adac8d",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-eb7280ad",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="nav-install-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-1376bf09",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="sign-out-mobile"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-6ab513bf",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(1)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-4ee19ee4",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-23"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-acd8b490",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-24"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-c04ab247",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/events/stinkfest-25"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-d0e09927",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(1)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-11bd44a2",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(1)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-4c4ff249",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/users/me/profile"]:nth(1)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-signed-in-drawer-open-touch-target-986d3850",
    entry: "signed-in-drawer-open",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
    ],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(1)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-upload-backdrop-touch-target-875c10f8",
    entry: "upload-backdrop",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="backdrop-upload-input"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-c58f6774",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-b5b80fc4",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-8f2f774a",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-d762e766",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-bdc9333a",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-a9d6c0d8",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-editor-touch-target-4778e43d",
    entry: "watch-list-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-touch-target-90adf180",
    entry: "watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-touch-target-eb0f33fc",
    entry: "watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-touch-target-8b22406e",
    entry: "watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-touch-target-a45d0125",
    entry: "watch-list-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-359-watch-list-viewer-hash-container-bounds-c346847d",
    entry: "watch-list-viewer-hash",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "container-bounds",
    target: '[data-cy="movie-new-badge"]',
    issue: 359,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/359",
    reason:
      "Watch-list new badge overflow debt tracked by #359 until the badge stays inside the card and viewport.",
  },
  {
    id: "ux-359-watch-list-viewer-hash-page-overflow-0677d229",
    entry: "watch-list-viewer-hash",
    viewports: ["320x568", "360x640", "375x812", "375x667"],
    invariant: "page-overflow",
    target: '[data-cy="movie-new-badge"]',
    issue: 359,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/359",
    reason:
      "Watch-list new badge overflow debt tracked by #359 until the badge stays inside the card and viewport.",
  },
  {
    id: "ux-371-watch-list-viewer-hash-touch-target-e12a44f5",
    entry: "watch-list-viewer-hash",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-hash-touch-target-c2d58645",
    entry: "watch-list-viewer-hash",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-hash-touch-target-47722e55",
    entry: "watch-list-viewer-hash",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-watch-list-viewer-hash-touch-target-21b78418",
    entry: "watch-list-viewer-hash",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-557e5291",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-fe58543a",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-5d2dac5d",
    entry: "what-to-watch-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="what-to-watch-add"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-32c2c0b7",
    entry: "what-to-watch-editor",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="what-to-watch-show-watched"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-8f31ffca",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-84945c61",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-6c92a606",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/default-watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-9475dbc8",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/users/me/watch-list"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-editor-touch-target-77ae8f6c",
    entry: "what-to-watch-editor",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'summary[text="Watch Lists"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-viewer-touch-target-1ca4a7f9",
    entry: "what-to-watch-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-faq-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-viewer-touch-target-360ae432",
    entry: "what-to-watch-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: '[data-cy="nav-install-desktop"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-viewer-touch-target-23e35d29",
    entry: "what-to-watch-viewer",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="what-to-watch-show-watched"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-viewer-touch-target-70ccb45f",
    entry: "what-to-watch-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/events"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-what-to-watch-viewer-touch-target-0b56ff24",
    entry: "what-to-watch-viewer",
    viewports: ["1280x800"],
    invariant: "touch-target",
    target: 'a[href="/movies/what-to-watch"]:nth(0)',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-d3d1d20f",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-22222222-2222-4222-8222-222222222222"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-7d589f9b",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-33333333-3333-4333-8333-333333333333"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-1bfc9efc",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-44444444-4444-4444-8444-444444444444"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-d8928a94",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-55555555-5555-4555-8555-555555555555"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-2719cacd",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-11111111-1111-4111-8111-111111111111"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-1773a9f3",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-22222222-2222-4222-8222-222222222222"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-914fbf9f",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-33333333-3333-4333-8333-333333333333"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-5d5a70c1",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-44444444-4444-4444-8444-444444444444"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-d8e8717e",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-55555555-5555-4555-8555-555555555555"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-5464b058",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-send-verification-44444444-4444-4444-8444-444444444444"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-8c479e40",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-send-verification-55555555-5555-4555-8555-555555555555"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-686a5ba4",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-11111111-1111-4111-8111-111111111111"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-unverified-editor-edit",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target: '[data-cy="admin-user-edit-44444444-4444-4444-8444-444444444445"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-unverified-editor-delete",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-delete-44444444-4444-4444-8444-444444444445"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
  {
    id: "ux-371-admin-users-admin-touch-target-unverified-editor-send-verification",
    entry: "admin-users-admin",
    viewports: [
      "320x568",
      "360x640",
      "375x812",
      "375x667",
      "768x1024",
      "1024x768",
      "1099x800",
      "1280x800",
    ],
    invariant: "touch-target",
    target:
      '[data-cy="admin-user-send-verification-44444444-4444-4444-8444-444444444445"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason:
      "Standalone control touch target debt tracked by #371 until the control reaches 44x44.",
  },
];

const VALID_INVARIANTS: ReadonlySet<string> = new Set(UX_INVARIANTS);

export function validateBaselines(records: readonly UxBaselineRecord[]): void {
  const ids = new Set<string>();
  for (const record of records) {
    if (!record.id.trim()) throw new Error("Baseline id is required");
    if (ids.has(record.id)) {
      throw new Error(`Duplicate baseline id: ${record.id}`);
    }
    ids.add(record.id);
    if (!record.entry.trim())
      throw new Error(`Baseline ${record.id} entry is required`);
    if (!record.reason.trim())
      throw new Error(`Baseline ${record.id} reason is required`);
    if (!Number.isInteger(record.issue) || record.issue <= 0) {
      throw new Error(`Baseline ${record.id} issue must be a positive integer`);
    }
    if (
      record.issueUrl !==
      `https://github.com/dierkens-dev/basement-of-stinkology/issues/${record.issue}`
    ) {
      throw new Error(`Baseline ${record.id} issueUrl does not match issue`);
    }
    if (record.viewports.length === 0) {
      throw new Error(`Baseline ${record.id} needs at least one viewport`);
    }
    for (const viewport of record.viewports) {
      if (!UX_VIEWPORT_IDS.includes(viewport)) {
        throw new Error(
          `Baseline ${record.id} has unknown viewport ${viewport}`,
        );
      }
    }
    if (!VALID_INVARIANTS.has(record.invariant)) {
      throw new Error(
        `Baseline ${record.id} has unknown invariant ${record.invariant}`,
      );
    }
    if (!record.target.trim())
      throw new Error(`Baseline ${record.id} target is required`);
  }
}

export function matchBaseline(
  violation: UxViolation,
  baselines: readonly UxBaselineRecord[],
): UxBaselineRecord | undefined {
  return baselines.find(
    (baseline) =>
      baseline.entry === violation.entryId &&
      baseline.viewports.includes(violation.viewportId) &&
      baseline.invariant === violation.invariant &&
      baseline.target === violation.target,
  );
}

export function classifyViolations(
  violations: readonly UxViolation[],
  baselines: readonly UxBaselineRecord[],
): {
  matches: Array<{ violation: UxViolation; baseline: UxBaselineRecord }>;
  unbaselined: UxViolation[];
  matchedBaselineIds: string[];
  staleBaselineIds: string[];
} {
  const matches: Array<{ violation: UxViolation; baseline: UxBaselineRecord }> =
    [];
  const unbaselined: UxViolation[] = [];
  for (const violation of violations) {
    const baseline = matchBaseline(violation, baselines);
    if (baseline) matches.push({ violation, baseline });
    else unbaselined.push(violation);
  }
  const matchedIds = new Set(matches.map((match) => match.baseline.id));
  return {
    matches,
    unbaselined,
    matchedBaselineIds: [...matchedIds].sort(),
    staleBaselineIds: baselines
      .map((baseline) => baseline.id)
      .filter((id) => !matchedIds.has(id))
      .sort(),
  };
}

export function staleBaselineIds(
  violations: readonly UxViolation[],
  baselines: readonly UxBaselineRecord[],
): string[] {
  return classifyViolations(violations, baselines).staleBaselineIds;
}

validateBaselines(UX_BASELINES);
