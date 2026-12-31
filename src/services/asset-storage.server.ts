import { Storage } from "@google-cloud/storage";
import { resolveLoopbackUrlOverride } from "~/utils/loopback-url.util";

class PassThroughClient {
  async request(opts: { adapter?: (options: unknown) => Promise<unknown> }) {
    if (typeof opts.adapter !== "function") {
      throw new Error("PassThroughClient requires a request adapter");
    }
    return opts.adapter(opts);
  }

  async sign() {
    throw new Error("PassThroughClient does not sign requests");
  }

  async getCredentials() {
    return { client_email: "e2e-storage@example.test" };
  }
}

export function resolveStorageEmulatorEndpoint(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  return resolveLoopbackUrlOverride("STORAGE_EMULATOR_HOST", env)
    ?.toString()
    .replace(/\/+$/, "");
}

export function createAssetStorage(env: NodeJS.ProcessEnv = process.env) {
  const endpoint = resolveStorageEmulatorEndpoint(env);

  if (!endpoint) {
    return new Storage();
  }

  return new Storage({
    apiEndpoint: endpoint,
    projectId: "basement-of-stinkology",
    authClient: new PassThroughClient() as never,
  });
}
