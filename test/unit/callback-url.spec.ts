import { describe, expect, it } from "vitest";
import { safeLocalCallbackUrl } from "~/utils/callback-url.util";

describe("safeLocalCallbackUrl", () => {
  it("keeps local paths", () => {
    expect(safeLocalCallbackUrl("/movies")).toBe("/movies");
    expect(safeLocalCallbackUrl("/")).toBe("/");
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(safeLocalCallbackUrl("//evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("https://evil.example")).toBeUndefined();
    expect(safeLocalCallbackUrl("movies")).toBeUndefined();
  });

  it("rejects non-string values", () => {
    expect(safeLocalCallbackUrl(undefined)).toBeUndefined();
    expect(safeLocalCallbackUrl(null)).toBeUndefined();
    expect(safeLocalCallbackUrl(["/movies"])).toBeUndefined();
  });
});
