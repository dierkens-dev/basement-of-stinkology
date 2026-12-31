import { describe, expect, it } from "vitest";
import {
  isLoopbackHostname,
  resolveLoopbackHostPortOverride,
  resolveLoopbackUrlOverride,
} from "~/utils/loopback-url.util";

describe("loopback-url.util", () => {
  it("accepts localhost, 127.0.0.1, and bracket-wrapped or bare ::1", () => {
    expect(isLoopbackHostname("localhost")).toBe(true);
    expect(isLoopbackHostname("LOCALHOST")).toBe(true);
    expect(isLoopbackHostname("127.0.0.1")).toBe(true);
    expect(isLoopbackHostname("[::1]")).toBe(true);
    expect(isLoopbackHostname("::1")).toBe(true);
    expect(isLoopbackHostname("example.com")).toBe(false);
    expect(isLoopbackHostname("10.0.0.1")).toBe(false);
  });

  it("returns undefined for unset or empty URL overrides", () => {
    expect(resolveLoopbackUrlOverride("TEST_URL", {})).toBeUndefined();
    expect(
      resolveLoopbackUrlOverride("TEST_URL", { TEST_URL: "" }),
    ).toBeUndefined();
  });

  it("parses loopback URL overrides and rejects non-loopback or malformed values", () => {
    expect(
      resolveLoopbackUrlOverride("TEST_URL", {
        TEST_URL: "http://127.0.0.1:9099/path",
      })?.toString(),
    ).toBe("http://127.0.0.1:9099/path");
    expect(() =>
      resolveLoopbackUrlOverride("TEST_URL", {
        TEST_URL: "https://example.com",
      }),
    ).toThrow("TEST_URL must be an http(s) loopback URL");
    expect(() =>
      resolveLoopbackUrlOverride("TEST_URL", { TEST_URL: "not a url" }),
    ).toThrow("TEST_URL must be an http(s) loopback URL");
  });

  it("parses loopback host:port overrides and rejects invalid values", () => {
    expect(resolveLoopbackHostPortOverride("TEST_HOST", {})).toBeUndefined();
    expect(
      resolveLoopbackHostPortOverride("TEST_HOST", {
        TEST_HOST: "127.0.0.1:9099",
      }),
    ).toEqual({ host: "127.0.0.1", port: 9099 });
    expect(
      resolveLoopbackHostPortOverride("TEST_HOST", { TEST_HOST: "[::1]:9099" }),
    ).toEqual({ host: "::1", port: 9099 });
    for (const value of [
      "127.0.0.1",
      "example.com:9099",
      "127.0.0.1:0",
      "127.0.0.1:70000",
    ]) {
      expect(() =>
        resolveLoopbackHostPortOverride("TEST_HOST", { TEST_HOST: value }),
      ).toThrow("TEST_HOST must be a loopback host:port");
    }
  });
});
