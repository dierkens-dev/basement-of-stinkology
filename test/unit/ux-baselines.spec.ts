import { describe, expect, it } from "vitest";
import {
  classifyViolations,
  matchBaseline,
  staleBaselineIds,
  validateBaselines,
} from "../e2e/ux/baselines";
import { buildUxReport } from "../e2e/ux/report";
import type { UxBaselineRecord, UxViolation } from "../e2e/ux/types";

const violation: UxViolation = {
  entryId: "public-sign-in",
  viewportId: "320x568",
  invariant: "touch-target",
  target: '[data-cy="sign-in-install-link"]',
  message: "touch target 120x42 is below 44x44",
};

function baseline(overrides: Partial<UxBaselineRecord> = {}): UxBaselineRecord {
  return {
    id: "ux-touch-sign-in",
    entry: "public-sign-in",
    viewports: ["320x568", "375x812"],
    invariant: "touch-target",
    target: '[data-cy="sign-in-install-link"]',
    issue: 371,
    issueUrl:
      "https://github.com/dierkens-dev/basement-of-stinkology/issues/371",
    reason: "Known audit touch target.",
    ...overrides,
  };
}

describe("ux baselines", () => {
  it("matches exact entry, viewport, invariant, and target only", () => {
    const record = baseline();
    expect(matchBaseline(violation, [record])).toEqual(record);
    expect(
      matchBaseline({ ...violation, entryId: "public-home" }, [record]),
    ).toBeUndefined();
    expect(
      matchBaseline({ ...violation, viewportId: "1280x800" }, [record]),
    ).toBeUndefined();
    expect(
      matchBaseline({ ...violation, invariant: "page-overflow" }, [record]),
    ).toBeUndefined();
    expect(
      matchBaseline({ ...violation, target: '[data-cy="other"]' }, [record]),
    ).toBeUndefined();
  });

  it("does not treat wildcard characters as patterns", () => {
    const record = baseline({ target: "*" });
    expect(matchBaseline({ ...violation, target: "*" }, [record])).toEqual(
      record,
    );
    expect(
      matchBaseline({ ...violation, target: "anything" }, [record]),
    ).toBeUndefined();
  });

  it("classifies matches, unbaselined, matched ids, and stale ids", () => {
    const record = baseline();
    const stale = baseline({ id: "stale", target: '[data-cy="gone"]' });
    const result = classifyViolations(
      [violation, { ...violation, target: '[data-cy="unknown"]' }],
      [record, stale],
    );
    expect(result.matches).toHaveLength(1);
    expect(result.matches[0]?.baseline.id).toBe("ux-touch-sign-in");
    expect(result.unbaselined).toHaveLength(1);
    expect(result.unbaselined[0]?.target).toBe('[data-cy="unknown"]');
    expect(result.matchedBaselineIds).toEqual(["ux-touch-sign-in"]);
    expect(result.staleBaselineIds).toEqual(["stale"]);
    expect(staleBaselineIds([violation], [record, stale])).toEqual(["stale"]);
  });

  it("keeps hover-only marker and link target baselines distinct", () => {
    const markerViolation: UxViolation = {
      ...violation,
      entryId: "event-active-editor-reveal",
      invariant: "touch-target",
      target: "[data-ux-hover-only]",
      message: "hover-only control hidden on touch layout",
    };
    const linkViolation: UxViolation = {
      ...markerViolation,
      target:
        'a[href="/events/stinkfest-25/edit-movie?id=88888888-8888-4888-8888-888888888881"]',
      message: "touch target 32x32 is below 44x44",
    };
    const markerRecord = baseline({
      id: "card-hover-marker",
      entry: "event-active-editor-reveal",
      invariant: "touch-target",
      target: "[data-ux-hover-only]",
    });
    const linkRecord = baseline({
      id: "card-link",
      entry: "event-active-editor-reveal",
      invariant: "touch-target",
      target: linkViolation.target,
    });
    const result = classifyViolations(
      [linkViolation],
      [markerRecord, linkRecord],
    );
    expect(result.matches.map((m) => m.baseline.id)).toEqual(["card-link"]);
    expect(result.staleBaselineIds).toEqual(["card-hover-marker"]);
    expect(matchBaseline(markerViolation, [linkRecord])).toBeUndefined();
  });

  it("validates baseline record shape", () => {
    expect(() => validateBaselines([baseline()])).not.toThrow();
    expect(() =>
      validateBaselines([baseline({ id: "dup" }), baseline({ id: "dup" })]),
    ).toThrow(/duplicate/i);
    expect(() => validateBaselines([baseline({ reason: "  " })])).toThrow();
    expect(() => validateBaselines([baseline({ issue: 0 })])).toThrow();
    expect(() =>
      validateBaselines([baseline({ issueUrl: "https://example.com/1" })]),
    ).toThrow();
    expect(() => validateBaselines([baseline({ viewports: [] })])).toThrow();
    expect(() =>
      validateBaselines([
        baseline({
          viewports: ["999x999" as UxBaselineRecord["viewports"][number]],
        }),
      ]),
    ).toThrow();
    expect(() =>
      validateBaselines([
        baseline({
          invariant: "not-an-invariant" as UxBaselineRecord["invariant"],
        }),
      ]),
    ).toThrow(/unknown invariant/i);
  });

  it("builds report summary, sorted ids, and rejects duplicate checks", () => {
    const record = baseline();
    const report = buildUxReport(
      [
        {
          checks: [
            {
              entryId: "public-sign-in",
              viewportId: "320x568",
              violations: [violation],
            },
            {
              entryId: "public-home",
              viewportId: "320x568",
              violations: [],
            },
          ],
        },
        {
          checks: [
            {
              entryId: "public-faq",
              viewportId: "320x568",
              violations: [],
            },
          ],
        },
      ],
      [record, baseline({ id: "stale", target: '[data-cy="none"]' })],
      "2027-01-01T00:00:00.000Z",
      50,
    );
    expect(report.checksRun).toBe(3);
    expect(report.summary).toEqual({ passed: 2, baselined: 1, failed: 0 });
    expect(report.baselines).toEqual({
      matched: ["ux-touch-sign-in"],
      stale: ["stale"],
    });
    expect(report.violations[0]).toMatchObject({
      baselineId: "ux-touch-sign-in",
      baselineIssue: 371,
    });
    expect(() =>
      buildUxReport(
        [
          {
            checks: [
              {
                entryId: "public-home",
                viewportId: "320x568",
                violations: [],
              },
            ],
          },
          {
            checks: [
              {
                entryId: "public-home",
                viewportId: "320x568",
                violations: [],
              },
            ],
          },
        ],
        [],
        "now",
        1,
      ),
    ).toThrow(/duplicate/i);
  });
});
