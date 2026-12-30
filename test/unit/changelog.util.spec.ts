import { describe, expect, it } from "vitest";
import {
  formatChangelogDate,
  parseChangelog,
  splitInlineCode,
} from "~/utils/changelog.util";

describe("parseChangelog", () => {
  it("parses version sections, dates, and bullets in source order", () => {
    const markdown = `# Release Notes

Intro text that should be ignored.

## v1.5.25 - 2026-12-30

- Navigation fits every screen.
- Drawer items are reachable.

## v1.5.24 - 2026-12-27

- New Help & FAQ page at \`/faq\`.
`;

    expect(parseChangelog(markdown)).toEqual([
      {
        version: "v1.5.25",
        date: "2026-12-30",
        changes: [
          "Navigation fits every screen.",
          "Drawer items are reachable.",
        ],
      },
      {
        version: "v1.5.24",
        date: "2026-12-27",
        changes: ["New Help & FAQ page at `/faq`."],
      },
    ]);
  });

  it("supports a missing date and skips empty or unrelated sections", () => {
    const markdown = `# Release Notes

## v1.5.25

## v1.5.24

- Sign in with Google.

## Other notes

- Not a release.
`;

    expect(parseChangelog(markdown)).toEqual([
      {
        version: "v1.5.24",
        date: "",
        changes: ["Sign in with Google."],
      },
    ]);
  });

  it("returns no releases for empty or unrelated markdown", () => {
    expect(parseChangelog("")).toEqual([]);
    expect(parseChangelog("# Release Notes\n\nNothing yet.")).toEqual([]);
  });
});

describe("formatChangelogDate", () => {
  it("formats ISO dates in UTC", () => {
    expect(formatChangelogDate("2026-12-30")).toBe("December 30, 2026");
  });

  it("handles empty and invalid dates", () => {
    expect(formatChangelogDate("")).toBe("");
    expect(formatChangelogDate("not-a-date")).toBe("not-a-date");
  });
});

describe("splitInlineCode", () => {
  it("returns plain text as one non-code part", () => {
    expect(splitInlineCode("Plain text")).toEqual([
      { text: "Plain text", code: false },
    ]);
  });

  it("splits code spans from surrounding text", () => {
    expect(splitInlineCode("Use `/faq` and `changelog` pages.")).toEqual([
      { text: "Use ", code: false },
      { text: "/faq", code: true },
      { text: " and ", code: false },
      { text: "changelog", code: true },
      { text: " pages.", code: false },
    ]);
  });

  it("keeps unmatched backticks as plain text and handles empty input", () => {
    expect(splitInlineCode("An `unmatched span")).toEqual([
      { text: "An `unmatched span", code: false },
    ]);
    expect(splitInlineCode("")).toEqual([{ text: "", code: false }]);
  });
});
