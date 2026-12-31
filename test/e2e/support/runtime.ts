import fs from "node:fs";
import path from "node:path";

export type E2ERuntime = {
  baseURL: string;
  databaseUrl: string;
  authEmulatorHost: string;
  tenantId: string;
  authDir: string;
  wiremockUrl: string;
  gcsUrl: string;
  bucketName: string;
};

export function runtimeFile() {
  return process.env.E2E_RUNTIME_FILE ?? path.resolve(".e2e/runtime.json");
}

export function loadRuntime(): E2ERuntime {
  const file = runtimeFile();
  if (!fs.existsSync(file)) {
    throw new Error(
      `E2E runtime file is missing at ${file}; run through pnpm test:e2e`,
    );
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as E2ERuntime;
}

export function authStorageStatePath(userKey: string) {
  return path.join(loadRuntime().authDir, `${userKey}.json`);
}
