import type { Rect, UxViewportId, UxViolation } from "./types";
import { viewportById } from "./viewports";

export type { Rect };

export function rectWithin(inner: Rect, outer: Rect, tolerance = 1): boolean {
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance
  );
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function pointInRect(
  point: { x: number; y: number },
  rect: Rect,
): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

export function isTouchTargetSize(rect: Rect, minimum = 44): boolean {
  return rect.width >= minimum && rect.height >= minimum;
}

export function violationFingerprint(violation: UxViolation): string {
  return `${violation.entryId}|${violation.viewportId}|${violation.invariant}|${violation.target}`;
}

export function describeViewport(viewportId: UxViewportId): {
  id: UxViewportId;
  width: number;
  height: number;
} {
  return viewportById(viewportId);
}
