import { describe, expect, it } from "vitest";
import { resolveFirebaseAuthEmulatorHost } from "~/utils/loopback-url.util";

describe("resolveFirebaseAuthEmulatorHost", () => {
  it("returns undefined when emulator env is unset or empty", () => {
    expect(resolveFirebaseAuthEmulatorHost({})).toBeUndefined();
    expect(
      resolveFirebaseAuthEmulatorHost({ FIREBASE_AUTH_EMULATOR_HOST: "" }),
    ).toBeUndefined();
  });

  it("parses a loopback emulator host:port", () => {
    expect(
      resolveFirebaseAuthEmulatorHost({
        FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
      }),
    ).toEqual({
      host: "127.0.0.1",
      port: 9099,
      url: "http://127.0.0.1:9099",
    });
  });

  it("rejects a non-loopback emulator host", () => {
    expect(() =>
      resolveFirebaseAuthEmulatorHost({
        FIREBASE_AUTH_EMULATOR_HOST: "10.0.0.5:9099",
      }),
    ).toThrow("FIREBASE_AUTH_EMULATOR_HOST must be a loopback host:port");
  });
});
