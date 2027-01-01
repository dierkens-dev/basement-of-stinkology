import { describe, expect, it } from "vitest";
import {
  describeViewport,
  isTouchTargetSize,
  pointInRect,
  rectsIntersect,
  rectWithin,
  violationFingerprint,
} from "../e2e/ux/geometry";

describe("ux geometry helpers", () => {
  it("checks rectangle containment within tolerance", () => {
    const outer = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectWithin({ x: 0, y: 0, width: 100, height: 100 }, outer)).toBe(
      true,
    );
    expect(rectWithin({ x: -1, y: 0, width: 101, height: 100 }, outer)).toBe(
      true,
    );
    expect(rectWithin({ x: -2, y: 0, width: 100, height: 100 }, outer)).toBe(
      false,
    );
    expect(rectWithin({ x: 0, y: 0, width: 100, height: 102 }, outer)).toBe(
      false,
    );
    expect(rectWithin({ x: 0, y: -2, width: 100, height: 100 }, outer)).toBe(
      false,
    );
  });

  it("checks overlap and touching edges", () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectsIntersect(a, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(rectsIntersect(a, { x: 10, y: 0, width: 10, height: 10 })).toBe(
      true,
    );
    expect(rectsIntersect(a, { x: 11, y: 0, width: 10, height: 10 })).toBe(
      false,
    );
  });

  it("checks point containment at corners and center", () => {
    const rect = { x: 10, y: 20, width: 100, height: 50 };
    expect(pointInRect({ x: 60, y: 45 }, rect)).toBe(true);
    expect(pointInRect({ x: 10, y: 20 }, rect)).toBe(true);
    expect(pointInRect({ x: 110, y: 70 }, rect)).toBe(true);
    expect(pointInRect({ x: 9, y: 20 }, rect)).toBe(false);
    expect(pointInRect({ x: 111, y: 20 }, rect)).toBe(false);
  });

  it("enforces the 44px touch target minimum", () => {
    expect(isTouchTargetSize({ x: 0, y: 0, width: 43, height: 44 })).toBe(
      false,
    );
    expect(isTouchTargetSize({ x: 0, y: 0, width: 44, height: 43 })).toBe(
      false,
    );
    expect(isTouchTargetSize({ x: 0, y: 0, width: 44, height: 44 })).toBe(true);
    expect(isTouchTargetSize({ x: 0, y: 0, width: 24, height: 24 }, 24)).toBe(
      true,
    );
  });

  it("creates deterministic violation fingerprints and viewport info", () => {
    const violation = {
      entryId: "public-home",
      viewportId: "320x568" as const,
      invariant: "touch-target" as const,
      target: "[data-cy='x']",
      message: "too small",
    };
    expect(violationFingerprint(violation)).toBe(
      "public-home|320x568|touch-target|[data-cy='x']",
    );
    expect(
      violationFingerprint({ ...violation, target: "[data-cy='y']" }),
    ).not.toBe(violationFingerprint(violation));
    expect(describeViewport("375x812")).toEqual({
      id: "375x812",
      width: 375,
      height: 812,
    });
  });
});
