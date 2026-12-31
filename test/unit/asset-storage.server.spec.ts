import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAssetStorage,
  resolveStorageEmulatorEndpoint,
} from "~/services/asset-storage.server";

const StorageSpy = vi.hoisted(() => vi.fn());

vi.mock("@google-cloud/storage", () => ({
  Storage: StorageSpy,
}));

describe("asset-storage.server", () => {
  afterEach(() => {
    StorageSpy.mockReset();
  });

  it("returns the default GCS client when emulator env is unset", () => {
    expect(resolveStorageEmulatorEndpoint({})).toBeUndefined();
    createAssetStorage({});
    expect(StorageSpy).toHaveBeenCalledWith();
  });

  it("returns a loopback apiEndpoint client when emulator env is set", () => {
    expect(
      resolveStorageEmulatorEndpoint({
        STORAGE_EMULATOR_HOST: "http://127.0.0.1:4443/",
      }),
    ).toBe("http://127.0.0.1:4443");
    createAssetStorage({ STORAGE_EMULATOR_HOST: "http://127.0.0.1:4443" });
    expect(StorageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        apiEndpoint: "http://127.0.0.1:4443",
        projectId: "basement-of-stinkology",
        authClient: expect.any(Object),
      }),
    );
    const authClient = StorageSpy.mock.calls[0][0].authClient as {
      constructor: { name: string };
    };
    expect(authClient.constructor.name).toBe("PassThroughClient");
  });

  it("rejects non-loopback emulator env before constructing a client", () => {
    expect(() =>
      createAssetStorage({
        STORAGE_EMULATOR_HOST: "https://storage.example.com",
      }),
    ).toThrow("STORAGE_EMULATOR_HOST must be an http(s) loopback URL");
    expect(StorageSpy).not.toHaveBeenCalled();
  });
});
