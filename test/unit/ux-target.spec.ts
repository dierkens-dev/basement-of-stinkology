import { describe, expect, it } from "vitest";
import {
  MARKER_ATTRIBUTES,
  MARKER_VALUE_SELECTORS,
  describeTarget,
  escapeAttributeValue,
  normalizeTargetText,
} from "../e2e/ux/target";
import type { UxTargetDescriptor } from "../e2e/ux/types";

function descriptor(
  overrides: Partial<UxTargetDescriptor>,
): UxTargetDescriptor {
  return {
    tag: "a",
    path: "div > a",
    matchIndex: 0,
    matchCount: 1,
    ...overrides,
  };
}

describe("ux target descriptors", () => {
  it("orders marker attributes deterministically", () => {
    expect(MARKER_ATTRIBUTES).toEqual([
      "data-ux-card",
      "data-ux-hover-only",
      "data-ux-fixed-actions",
      "data-ux-fixed-header",
      "data-ux-main-content",
      "data-ux-scroll",
    ]);
  });

  it("maps valued marker attributes to their selector fragment", () => {
    expect(MARKER_VALUE_SELECTORS).toEqual({
      "data-ux-scroll": { horizontal: 'data-ux-scroll="horizontal"' },
    });
    expect(
      describeTarget(
        descriptor({
          marker: MARKER_VALUE_SELECTORS["data-ux-scroll"]?.horizontal,
        }),
      ),
    ).toBe('[data-ux-scroll="horizontal"]');
  });

  it("chooses target selectors by precedence", () => {
    expect(
      describeTarget(
        descriptor({
          dataCy: "movie-new-badge",
          id: "ignored",
          href: "/ignored",
          marker: "data-ux-card",
          text: "ignored",
        }),
      ),
    ).toBe('[data-cy="movie-new-badge"]');
    expect(describeTarget(descriptor({ id: "ignored", href: "/x" }))).toBe(
      '[id="ignored"]',
    );
    expect(describeTarget(descriptor({ href: "/events/stinkfest-25" }))).toBe(
      'a[href="/events/stinkfest-25"]',
    );
    expect(describeTarget(descriptor({ marker: "data-ux-card" }))).toBe(
      "[data-ux-card]",
    );
    expect(
      describeTarget(
        descriptor({ tag: "button", name: "submit", text: "Save" }),
      ),
    ).toBe('button[name="submit"]');
    expect(
      describeTarget(descriptor({ tag: "button", ariaLabel: "Close modal" })),
    ).toBe('button[aria-label="Close modal"]');
    expect(
      describeTarget(descriptor({ tag: "button", text: "  Save   changes  " })),
    ).toBe('button[text="Save changes"]');
    expect(
      describeTarget(
        descriptor({ tag: "div", path: "main > div:nth-of-type(2)" }),
      ),
    ).toBe("main > div:nth-of-type(2)");
  });

  it("escapes attribute values without truncating long hrefs", () => {
    const href =
      "/events/stinkfest-25/edit-movie?id=88888888-8888-4888-8888-888888888881";
    expect(href.length).toBeGreaterThan(40);
    expect(escapeAttributeValue('a"b\\c')).toBe('a\\"b\\\\c');
    expect(describeTarget(descriptor({ href }))).toBe(`a[href="${href}"]`);
    expect(normalizeTargetText("  a\n\tb   c  ")).toBe("a b c");
    expect(normalizeTargetText("x".repeat(60))).toHaveLength(40);
    expect(
      describeTarget(descriptor({ tag: "button", text: "x".repeat(60) })),
    ).toBe(`button[text="${"x".repeat(40)}"]`);
  });

  it("adds nth suffixes only for duplicate descriptors", () => {
    expect(
      describeTarget(
        descriptor({ dataCy: "dup", matchCount: 2, matchIndex: 0 }),
      ),
    ).toBe('[data-cy="dup"]:nth(0)');
    expect(
      describeTarget(
        descriptor({ dataCy: "dup", matchCount: 2, matchIndex: 1 }),
      ),
    ).toBe('[data-cy="dup"]:nth(1)');
    expect(
      describeTarget(descriptor({ dataCy: "event-stats-stinkfest-25" })),
    ).toBe('[data-cy="event-stats-stinkfest-25"]');
  });
});
