import { describe, expect, it } from "vitest";
import { resolveTmdbBaseUrl } from "~/server/lib/tmdb.server";

describe("resolveTmdbBaseUrl", () => {
  it("returns undefined when no override is set", () => {
    expect(resolveTmdbBaseUrl({})).toBeUndefined();
  });

  it("returns a loopback override without trailing slashes", () => {
    expect(
      resolveTmdbBaseUrl({ BOS_TMDB_BASE_URL: "http://127.0.0.1:18080/3/" }),
    ).toBe("http://127.0.0.1:18080/3");
  });

  it("rejects non-loopback overrides", () => {
    expect(() =>
      resolveTmdbBaseUrl({ BOS_TMDB_BASE_URL: "https://example.com" }),
    ).toThrow("BOS_TMDB_BASE_URL must be an http(s) loopback URL");
  });
});
