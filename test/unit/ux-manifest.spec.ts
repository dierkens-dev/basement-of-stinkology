import { describe, expect, it } from "vitest";
import {
  UX_MANIFEST,
  UX_VIEWPORTS,
  entriesForViewport,
  entryCount,
  expectedCheckCount,
} from "../e2e/ux/manifest";
import { UX_VIEWPORT_IDS } from "../e2e/ux/viewports";

describe("ux manifest", () => {
  it("has 60 unique ids, valid roles/viewports, and valid modal shapes", () => {
    expect(entryCount).toBe(60);
    expect(UX_VIEWPORTS).toEqual(UX_VIEWPORT_IDS);
    expect(expectedCheckCount).toBe(469);
    expect(new Set(UX_MANIFEST.map((entry) => entry.id)).size).toBe(60);
    const roles = new Set(["guest", "viewer", "editor", "admin", "unverified"]);
    for (const entry of UX_MANIFEST) {
      expect(roles.has(entry.role), entry.id).toBe(true);
      expect(entry.requiredContent.length, entry.id).toBeGreaterThan(0);
      expect(entry.slice === 1 || entry.slice === 2, entry.id).toBe(true);
      for (const viewport of entry.viewports ?? []) {
        expect(UX_VIEWPORT_IDS, entry.id).toContain(viewport);
      }
      if (entry.closeTo) {
        expect(
          entry.requiredContent.some(
            (c) =>
              c.selector.includes(".card") ||
              c.selector.includes(".modal-box") ||
              c.selector.includes("data-cy") ||
              c.selector.includes("h2") ||
              c.selector.includes("h3") ||
              c.selector.includes("h1"),
          ),
          entry.id,
        ).toBe(true);
      } else {
        expect(entry.closeTo, entry.id).toBeUndefined();
      }
    }
    const entries = UX_MANIFEST.filter((entry) => entry.closeTo);
    expect(entries.length).toBe(22);
    // All modal query paths use fixed fixture ids.
    const paths = entries.map((entry) => entry.path).join("\n");
    for (const id of [
      "88888888-8888-4888-8888-888888888881",
      "77777777-7777-4777-8777-777777777771",
      "33333333-3333-4333-8333-333333333333",
      "44444444-4444-4444-8444-444444444444",
      "22222222-2222-4222-8222-222222222222",
    ]) {
      expect(paths).toContain(id);
    }
  });

  it("declares the expected 404 entry and diagnostics", () => {
    const missing = UX_MANIFEST.find(
      (entry) => entry.id === "public-missing-404",
    );
    expect(missing?.expectedStatus).toBe(404);
    expect(missing?.expectedDiagnostics).toHaveLength(1);
    const diagnostic = missing!.expectedDiagnostics![0]!;
    expect(diagnostic.kind).toBe("console-error");
    expect(diagnostic.path).toBe("/ux-missing-route");
    expect(diagnostic.status).toBe(404);
    expect(diagnostic.justification.trim().length).toBeGreaterThan(0);
    for (const entry of UX_MANIFEST) {
      for (const expected of entry.expectedDiagnostics ?? []) {
        expect(expected.justification.trim(), entry.id).not.toBe("");
        expect(expected.path, entry.id).toBe(
          new URL(entry.path, "http://local").pathname,
        );
        expect(entry.expectedStatus, entry.id).toBe(404);
      }
    }
  });

  it("aligns unverified home expectations with existing authorization error state", () => {
    const home = UX_MANIFEST.find((entry) => entry.id === "home-unverified");
    expect(home?.requiredContent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ selector: ".alert-warning" }),
        expect.objectContaining({ selector: '[data-cy="home-error"]' }),
      ]),
    );
    expect(
      home?.requiredContent.some((c) => c.selector === '[data-cy="home-hub"]'),
    ).toBe(false);
  });

  it("covers viewports, slices, and interaction kinds", () => {
    expect(entriesForViewport("320x568")).toHaveLength(59);
    expect(entriesForViewport("1280x800")).toHaveLength(58);
    expect(
      entriesForViewport("320x568").filter(
        (e) => e.setup?.kind === "open-public-menu",
      ),
    ).toHaveLength(1);
    expect(
      UX_MANIFEST.some(
        (e) => e.id === "avatar-menu-open" && e.viewports?.length === 1,
      ),
    ).toBe(true);
    const setupKinds = new Set(
      UX_MANIFEST.flatMap((entry) => (entry.setup ? [entry.setup.kind] : [])),
    );
    expect(setupKinds).toEqual(
      new Set([
        "open-public-menu",
        "open-drawer",
        "open-avatar-menu",
        "search-results",
        "reveal-card-actions",
        "scroll-to-bottom",
        "watch-list-hash",
      ]),
    );
    expect(
      UX_MANIFEST.every((entry) => entry.slice === 1 || entry.slice === 2),
    ).toBe(true);
  });
});
