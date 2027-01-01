import type { UxTargetDescriptor } from "./types";

export const MARKER_ATTRIBUTES = [
  "data-ux-card",
  "data-ux-hover-only",
  "data-ux-fixed-actions",
  "data-ux-fixed-header",
  "data-ux-main-content",
  "data-ux-scroll",
] as const;

export function escapeAttributeValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export const TARGET_TEXT_LIMIT = 40;

export function normalizeTargetText(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, TARGET_TEXT_LIMIT);
}

export function markerSelectorFromAttributes(
  attributes: Record<string, string | undefined>,
): string | undefined {
  for (const attribute of MARKER_ATTRIBUTES) {
    const value = attributes[attribute];
    if (value === undefined) continue;
    if (attribute === "data-ux-scroll" && value === "horizontal") {
      return `${attribute}="horizontal"`;
    }
    return attribute;
  }
  return undefined;
}

export function describeTarget(descriptor: UxTargetDescriptor): string {
  let base: string;
  if (descriptor.dataCy) {
    base = `[data-cy="${escapeAttributeValue(descriptor.dataCy)}"]`;
  } else if (descriptor.id) {
    base = `[id="${escapeAttributeValue(descriptor.id)}"]`;
  } else if (descriptor.tag === "a" && descriptor.href) {
    base = `a[href="${escapeAttributeValue(descriptor.href)}"]`;
  } else if (descriptor.marker) {
    base = `[${descriptor.marker}]`;
  } else if (
    ["button", "input", "select", "textarea", "summary"].includes(
      descriptor.tag,
    ) &&
    (descriptor.name || descriptor.ariaLabel || descriptor.text)
  ) {
    if (descriptor.name) {
      base = `${descriptor.tag}[name="${escapeAttributeValue(descriptor.name)}"]`;
    } else if (descriptor.ariaLabel) {
      base = `${descriptor.tag}[aria-label="${escapeAttributeValue(descriptor.ariaLabel)}"]`;
    } else {
      base = `${descriptor.tag}[text="${escapeAttributeValue(normalizeTargetText(descriptor.text ?? ""))}"]`;
    }
  } else {
    base = descriptor.path;
  }
  return descriptor.matchCount > 1
    ? `${base}:nth(${descriptor.matchIndex})`
    : base;
}
