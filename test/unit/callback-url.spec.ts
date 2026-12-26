import { describe, expect, it } from "vitest";
import { safeLocalCallbackUrl } from "~/utils/callback-url.util";

describe("safeLocalCallbackUrl", () => {
  it("keeps local paths", () => {
    expect(safeLocalCallbackUrl("/movies")).toBe("/movies");
    expect(safeLocalCallbackUrl("/")).toBe("/");
    expect(safeLocalCallbackUrl("/events?view=upcoming#top")).toBe(
      "/events?view=upcoming#top",
    );
    expect(safeLocalCallbackUrl(" /movies ")).toBe("/movies");
  });

  it("rejects protocol-relative, absolute, relative, and backslash URLs", () => {
    expect(safeLocalCallbackUrl("//evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("https://evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("movies")).toBeUndefined();
    expect(safeLocalCallbackUrl("/\\evil.example")).toBeUndefined();
  });

  it("rejects control characters in callback URLs", () => {
    expect(safeLocalCallbackUrl("/\t/evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("/\n/evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("/\r/evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("/\u0000/evil.example")).toBeUndefined();
  });

  it("converts same-origin absolute URLs to local paths", () => {
    expect(
      safeLocalCallbackUrl(
        "http://localhost:3101/events?view=upcoming#top",
        "http://localhost:3101",
      ),
    ).toBe("/events?view=upcoming#top");
    expect(
      safeLocalCallbackUrl(
        "https://basementofstinkology.app/movies",
        "https://basementofstinkology.app",
      ),
    ).toBe("/movies");
    expect(
      safeLocalCallbackUrl(
        "https://evil.example/movies",
        "https://basementofstinkology.app",
      ),
    ).toBeUndefined();
    expect(
      safeLocalCallbackUrl(
        "http://localhost:3100/movies",
        "http://localhost:3101",
      ),
    ).toBeUndefined();
  });

  it("rejects same-origin absolute URLs that resolve to protocol-relative paths", () => {
    expect(
      safeLocalCallbackUrl(
        "https://basementofstinkology.app//evil.example",
        "https://basementofstinkology.app",
      ),
    ).toBeUndefined();
    expect(
      safeLocalCallbackUrl(
        "https://basementofstinkology.app///evil.example",
        "https://basementofstinkology.app",
      ),
    ).toBeUndefined();
  });

  it("rejects non-string values", () => {
    expect(safeLocalCallbackUrl(undefined)).toBeUndefined();
    expect(safeLocalCallbackUrl(null)).toBeUndefined();
    expect(safeLocalCallbackUrl(["/movies"])).toBeUndefined();
  });
});
