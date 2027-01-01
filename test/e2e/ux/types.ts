export type UxViewportId =
  | "320x568"
  | "360x640"
  | "375x812"
  | "375x667"
  | "768x1024"
  | "1024x768"
  | "1099x800"
  | "1280x800";

export type UxRole = "guest" | "viewer" | "editor" | "admin" | "unverified";

export const UX_INVARIANTS = [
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
] as const;

export type UxInvariantId = (typeof UX_INVARIANTS)[number];

export type UxSetupKind =
  | "open-public-menu"
  | "open-drawer"
  | "open-avatar-menu"
  | "search-results"
  | "reveal-card-actions"
  | "scroll-to-bottom"
  | "watch-list-hash";

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type UxExpectedDiagnostic = {
  kind: "console-error";
  message: string;
  path: string;
  status: number;
  justification: string;
};

export type UxManifestEntry = {
  id: string;
  title: string;
  path: string;
  role: UxRole;
  slice: 1 | 2;
  viewports?: readonly UxViewportId[];
  setup?: { kind: UxSetupKind; query?: string };
  expectedStatus?: number;
  expectedDiagnostics?: readonly UxExpectedDiagnostic[];
  requiredContent: readonly {
    selector: string;
    text?: string;
    exact?: boolean;
  }[];
  closeTo?: string;
};

export type UxViolation = {
  entryId: string;
  viewportId: UxViewportId;
  invariant: UxInvariantId;
  target: string;
  message: string;
};

export type UxReportViolation = UxViolation & {
  baselineId?: string;
  baselineIssue?: number;
};

export type UxBaselineRecord = {
  id: string;
  entry: string;
  viewports: readonly UxViewportId[];
  invariant: UxInvariantId;
  target: string;
  issue: number;
  issueUrl: string;
  reason: string;
};

export type UxTargetDescriptor = {
  tag: string;
  dataCy?: string;
  id?: string;
  href?: string;
  name?: string;
  ariaLabel?: string;
  text?: string;
  marker?: string;
  path: string;
  matchIndex: number;
  matchCount: number;
};

export type UxCheckResult = {
  entryId: string;
  viewportId: UxViewportId;
  violations: UxViolation[];
};

export type UxCheckPart = {
  checks: UxCheckResult[];
};

export type UxInvariantInput = {
  entryId: string;
  viewportId: UxViewportId;
  hasTouch: boolean;
  modal: boolean;
};

export type UxLayoutEvidence = {
  viewport: { width: number; height: number };
  documentScrollWidth: number;
  overflowContributors: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    declaredScroller: boolean;
  }>;
  modalBox: {
    target: UxTargetDescriptor;
    rect: Rect;
    descendants: Array<{ target: UxTargetDescriptor; rect: Rect }>;
  } | null;
  cards: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    inModal: boolean;
    descendants: Array<{ target: UxTargetDescriptor; rect: Rect }>;
  }>;
  lists: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    inModal: boolean;
    rows: Array<{
      target: UxTargetDescriptor;
      rect: Rect;
      descendants: Array<{ target: UxTargetDescriptor; rect: Rect }>;
    }>;
  }>;
  nestedScroll: Array<{
    target: UxTargetDescriptor;
    scrollWidth: number;
    clientWidth: number;
    declaredScroller: boolean;
    inModal: boolean;
  }>;
  fixedHeader: { target: UxTargetDescriptor; rect: Rect } | null;
  mainContent: { target: UxTargetDescriptor; rect: Rect } | null;
  fixedActions: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    points: Array<{
      x: number;
      y: number;
      underlyingTargets: UxTargetDescriptor[];
    }>;
  }>;
  interactive: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    fixed: boolean;
    declaredScroller: boolean;
    exemptTouch: boolean;
    inModal: boolean;
    inDrawer: boolean;
  }>;
  images: Array<{
    target: UxTargetDescriptor;
    rect: Rect;
    complete: boolean;
    naturalWidth: number;
  }>;
  drawer: {
    panel: { target: UxTargetDescriptor; rect: Rect };
    signOut: { target: UxTargetDescriptor; rect: Rect } | null;
  } | null;
};

export type UxReport = {
  schemaVersion: 1;
  suite: "ux-audit";
  startedAt: string;
  durationMs: number;
  viewports: readonly UxViewportId[];
  manifestEntries: number;
  checksRun: number;
  violations: UxReportViolation[];
  baselines: { matched: string[]; stale: string[] };
  summary: { passed: number; baselined: number; failed: number };
};
