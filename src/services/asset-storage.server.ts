import { Storage } from "@google-cloud/storage";
import { PassThroughClient } from "google-auth-library";
import { resolveLoopbackUrlOverride } from "~/utils/loopback-url.util";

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
