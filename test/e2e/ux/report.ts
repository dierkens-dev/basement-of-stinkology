import type { TestInfo } from "@playwright/test";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { classifyViolations } from "./baselines";
import { entryCount } from "./manifest";
import type {
  UxBaselineRecord,
  UxCheckPart,
  UxCheckResult,
  UxReport,
} from "./types";
import { UX_VIEWPORT_IDS } from "./viewports";

export const UX_PARTS_DIR = path.resolve(".e2e/ux-parts");

function sanitize(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 160);
}

export function writeJsonAtomic(filePath: string, value: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temp = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${randomUUID()}.tmp`,
  );
  fs.writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  fs.renameSync(temp, filePath);
}

export function writeUxChecks(testInfo: TestInfo, checks: UxCheckResult[]) {
  const fileName = `${sanitize(testInfo.testId || testInfo.titlePath.join("_"))}.json`;
  writeJsonAtomic(path.join(UX_PARTS_DIR, fileName), { checks });
}

export function buildUxReport(
  parts: readonly UxCheckPart[],
  baselines: readonly UxBaselineRecord[],
  startedAt: string,
  durationMs: number,
): UxReport {
  const checks = parts.flatMap((part) => part.checks);
  const seen = new Set<string>();
  for (const check of checks) {
    const key = `${check.entryId}|${check.viewportId}`;
    if (seen.has(key)) {
      throw new Error(
        `Duplicate UX check for ${check.entryId} at ${check.viewportId}`,
      );
    }
    seen.add(key);
  }

  const violations = checks.flatMap((check) => check.violations);
  const classified = classifyViolations(violations, baselines);
  const matchedById = new Map(
    classified.matches.map((match) => [
      `${match.violation.entryId}|${match.violation.viewportId}|${match.violation.invariant}|${match.violation.target}|${match.violation.message}`,
      match.baseline,
    ]),
  );

  let passed = 0;
  let baselined = 0;
  let failed = 0;
  for (const check of checks) {
    if (check.violations.length === 0) {
      passed += 1;
      continue;
    }
    const unbaselined = check.violations.filter(
      (violation) =>
        !classified.matches.some((match) => match.violation === violation),
    );
    if (unbaselined.length === 0) baselined += 1;
    else failed += 1;
  }

  return {
    schemaVersion: 1,
    suite: "ux-audit",
    startedAt,
    durationMs,
    viewports: UX_VIEWPORT_IDS,
    manifestEntries: entryCount,
    checksRun: checks.length,
    violations: violations.map((violation) => {
      const baseline = matchedById.get(
        `${violation.entryId}|${violation.viewportId}|${violation.invariant}|${violation.target}|${violation.message}`,
      );
      return baseline
        ? {
            ...violation,
            baselineId: baseline.id,
            baselineIssue: baseline.issue,
          }
        : violation;
    }),
    baselines: {
      matched: classified.matchedBaselineIds,
      stale: classified.staleBaselineIds,
    },
    summary: { passed, baselined, failed },
  };
}
