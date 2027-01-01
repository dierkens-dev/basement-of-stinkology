import type { BrowserIssue, TrackedPage } from "../support/test";
import type { UxManifestEntry, UxViewportId, UxViolation } from "./types";

export type ExpectedDiagnosticContext = {
  viewportId: UxViewportId;
  pagePath: string;
  documentStatus: number;
  failedSubresourceUrls: string[];
};

export type NewIssue = {
  tracked: TrackedPage;
  issue: BrowserIssue;
  index: number;
};

export function snapshotIssueCounts(
  trackedPages: TrackedPage[],
): Map<TrackedPage, number> {
  return new Map(
    trackedPages.map((tracked) => [tracked, tracked.issues.length]),
  );
}

export function collectNewIssues(
  trackedPages: TrackedPage[],
  snapshot: Map<TrackedPage, number>,
): NewIssue[] {
  return trackedPages.flatMap((tracked) => {
    const start = snapshot.get(tracked) ?? 0;
    return tracked.issues.slice(start).map((issue, offset) => ({
      tracked,
      issue,
      index: start + offset,
    }));
  });
}

function pathnameOf(path: string): string {
  return new URL(path, "http://ux.local").pathname;
}

function issuePathname(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.pathname;
  } catch {
    return null;
  }
}

export function consumeExpectedDiagnostics(
  entry: UxManifestEntry,
  newIssues: NewIssue[],
  context: ExpectedDiagnosticContext,
): { expected: number; violations: UxViolation[] } {
  let expected = 0;
  const violations: UxViolation[] = [];
  const entryPathname = pathnameOf(entry.path);

  for (const { tracked, issue } of newIssues) {
    const matched = (entry.expectedDiagnostics ?? []).some((diagnostic) => {
      if (
        diagnostic.kind !== "console-error" ||
        issue.kind !== "console-error" ||
        diagnostic.message !== issue.text
      ) {
        return false;
      }
      if (!diagnostic.justification.trim()) return false;
      if (diagnostic.path !== entryPathname) return false;
      if (diagnostic.path !== context.pagePath) return false;
      if (
        diagnostic.status !== entry.expectedStatus ||
        diagnostic.status !== context.documentStatus
      ) {
        return false;
      }
      if (context.failedSubresourceUrls.length > 0) return false;
      return issuePathname(issue.url) === diagnostic.path;
    });

    if (matched) {
      expected += 1;
      const index = tracked.issues.indexOf(issue);
      if (index >= 0) tracked.issues.splice(index, 1);
      continue;
    }

    violations.push({
      entryId: entry.id,
      viewportId: context.viewportId,
      invariant: "diagnostics",
      target: issue.kind,
      message: issue.formatted,
    });
  }

  return { expected, violations };
}
