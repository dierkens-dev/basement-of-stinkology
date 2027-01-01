import type { UxViewportId } from "./types";

export type UxViewportDefinition = {
  id: UxViewportId;
  width: number;
  height: number;
};

export const UX_VIEWPORT_DEFINITIONS: readonly UxViewportDefinition[] = [
  { id: "320x568", width: 320, height: 568 },
  { id: "360x640", width: 360, height: 640 },
  { id: "375x812", width: 375, height: 812 },
  { id: "375x667", width: 375, height: 667 },
  { id: "768x1024", width: 768, height: 1024 },
  { id: "1024x768", width: 1024, height: 768 },
  { id: "1099x800", width: 1099, height: 800 },
  { id: "1280x800", width: 1280, height: 800 },
] as const;

export const UX_VIEWPORT_IDS = UX_VIEWPORT_DEFINITIONS.map(
  (viewport) => viewport.id,
) as readonly UxViewportId[];

export function viewportById(id: UxViewportId): UxViewportDefinition {
  const viewport = UX_VIEWPORT_DEFINITIONS.find(
    (definition) => definition.id === id,
  );
  if (!viewport) {
    throw new Error(`Unknown UX viewport: ${id}`);
  }
  return viewport;
}

export function isTouchViewport(id: UxViewportId): boolean {
  return viewportById(id).width <= 768;
}
