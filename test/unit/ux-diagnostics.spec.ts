import { describe, expect, it } from "vitest";
import type { BrowserIssue, TrackedPage } from "../e2e/support/test";
import {
  collectNewIssues,
  consumeExpectedDiagnostics,
  snapshotIssueCounts,
} from "../e2e/ux/diagnostics";
import type { UxManifestEntry } from "../e2e/ux/types";

const expectedMessage =
  "Failed to load resource: the server responded with a status of 404 (Not Found)";

const entry: UxManifestEntry = {
  id: "public-missing-404",
  title: "Public missing 404",
  path: "/ux-missing-route",
  role: "guest",
  slice: 1,
  expectedStatus: 404,
  expectedDiagnostics: [
    {
      kind: "console-error",
      message: expectedMessage,
      path: "/ux-missing-route",
      status: 404,
      justification: "Expected document 404 for the missing path.",
    },
  ],
  requiredContent: [{ selector: "h1" }],
};

function issue(overrides: Partial<BrowserIssue> = {}): BrowserIssue {
  const base: BrowserIssue = {
    kind: "console-error",
    text: expectedMessage,
    url: "http://127.0.0.1:4100/ux-missing-route",
    formatted: `console.error: ${expectedMessage} (http://127.0.0.1:4100/ux-missing-route)`,
    ...overrides,
  };
  return base;
}

function tracked(issues: BrowserIssue[]): TrackedPage {
  return {
    page: { url: () => "http://127.0.0.1:4100/ux-missing-route" },
    issues,
  } as unknown as TrackedPage;
}

function context(
  overrides: Partial<{
    viewportId: "320x568";
    pagePath: string;
    documentStatus: number;
    failedSubresourceUrls: string[];
  }> = {},
) {
  return {
    viewportId: "320x568" as const,
    pagePath: "/ux-missing-route",
    documentStatus: 404,
    failedSubresourceUrls: [],
    ...overrides,
  };
}

function consume(
  current: TrackedPage,
  entryOverride: Partial<UxManifestEntry> = {},
  contextOverride = {},
) {
  const newIssues = collectNewIssues([current], new Map());
  return consumeExpectedDiagnostics(
    { ...entry, ...entryOverride },
    newIssues,
    context(contextOverride),
  );
}

describe("ux diagnostics", () => {
  it("consumes only the exact entry-scoped 404 document diagnostic", () => {
    const item = issue();
    const current = tracked([item]);
    const result = consume(current);
    expect(result.expected).toBe(1);
    expect(result.violations).toEqual([]);
    expect(current.issues).toEqual([]);
  });

  it("keeps the same message unexpected for another entry, path, status, or subresource URL", () => {
    const cases: Array<{
      entryOverride?: Partial<UxManifestEntry>;
      contextOverride?: Parameters<typeof context>[0];
      currentIssue?: BrowserIssue;
    }> = [
      {
        entryOverride: { id: "public-sign-in", path: "/sign-in" },
        contextOverride: { pagePath: "/sign-in", documentStatus: 200 },
      },
      {
        contextOverride: { pagePath: "/other" },
      },
      {
        contextOverride: { documentStatus: 200 },
      },
      {
        currentIssue: issue({
          url: "http://127.0.0.1:4100/missing-asset.png",
        }),
      },
      {
        contextOverride: { failedSubresourceUrls: ["/missing-asset.png"] },
      },
      {
        entryOverride: { expectedDiagnostics: [] },
      },
      {
        entryOverride: {
          expectedDiagnostics: [
            { ...entry.expectedDiagnostics![0]!, justification: "  " },
          ],
        },
      },
    ];
    for (const testCase of cases) {
      const current = tracked([testCase.currentIssue ?? issue()]);
      const result = consume(
        current,
        testCase.entryOverride,
        testCase.contextOverride,
      );
      expect(result.expected, JSON.stringify(testCase)).toBe(0);
      expect(result.violations, JSON.stringify(testCase)).toHaveLength(1);
      expect(result.violations[0]).toMatchObject({
        entryId: testCase.entryOverride?.id ?? entry.id,
        viewportId: "320x568",
        invariant: "diagnostics",
        target: "console-error",
      });
      expect(current.issues).toHaveLength(1);
    }
  });

  it("does not consume wrong kind or missing/unparseable issue URLs", () => {
    const cases: Array<{ issue: BrowserIssue; target: string }> = [
      {
        issue: issue({
          kind: "page-error",
          text: expectedMessage,
        }),
        target: "page-error",
      },
      { issue: issue({ url: "" }), target: "console-error" },
      { issue: issue({ url: "not a valid url" }), target: "console-error" },
    ];
    for (const testCase of cases) {
      const current = tracked([testCase.issue]);
      const result = consume(current);
      expect(result.expected, JSON.stringify(testCase.issue)).toBe(0);
      expect(result.violations).toHaveLength(1);
      expect(result.violations[0]).toMatchObject({
        entryId: entry.id,
        viewportId: "320x568",
        invariant: "diagnostics",
        target: testCase.target,
      });
      expect(current.issues).toHaveLength(1);
    }
  });

  it("does not suppress other unexpected console issues", () => {
    const unrelated = issue({
      text: "Unexpected console error",
      formatted: "console.error: Unexpected console error",
    });
    const current = tracked([issue(), unrelated]);
    const result = consume(current);
    expect(result.expected).toBe(1);
    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]?.message).toBe(
      "console.error: Unexpected console error",
    );
    expect(current.issues).toEqual([unrelated]);
  });

  it("snapshots and collects only newly added issues", () => {
    const existing = issue({ text: "existing", formatted: "existing" });
    const current = tracked([existing]);
    const snapshot = snapshotIssueCounts([current]);
    expect(snapshot.get(current)).toBe(1);
    const added = issue({ text: "added", formatted: "added" });
    current.issues.push(added);
    const newIssues = collectNewIssues([current], snapshot);
    expect(newIssues).toHaveLength(1);
    expect(newIssues[0]).toMatchObject({
      tracked: current,
      issue: added,
      index: 1,
    });
  });
});
