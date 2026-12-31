import { chromium } from "@playwright/test";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { GenericContainer, Wait } from "testcontainers";
import { createEmulatorTenant, seedAuthUsers } from "./support/auth-emulator";
import { seedDatabase } from "./support/db";
import type { E2ERuntime } from "./support/runtime";

const E2E_DIR = path.resolve(".e2e");
const LOGS_DIR = path.join(E2E_DIR, "logs");
const AUTH_DIR = path.join(E2E_DIR, "auth");
const HOME_DIR = path.join(E2E_DIR, "home");
const RUNTIME_FILE = path.join(E2E_DIR, "runtime.json");
const FIREBASE_CONFIG = path.join(E2E_DIR, "firebase.json");
const BUCKET_NAME = "bos-e2e-assets";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort() {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => {
        if (!port) reject(new Error("Could not allocate loopback port"));
        else resolve(port);
      });
    });
  });
}

async function waitForHttp(
  url: string,
  acceptStatus: (status: number) => boolean = (status) => status < 500,
  timeoutMs = 60000,
) {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(5000),
      });
      if (acceptStatus(response.status)) return;
      lastError = new Error(`status ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(250);
  }
  throw new Error(
    `Timed out waiting for ${url}: ${lastError instanceof Error ? lastError.message : "no response"}`,
  );
}

function preflight() {
  const checks: Array<[string, string, string[]]> = [
    ["Docker", "docker", ["info"]],
    ["firebase-tools", "pnpm", ["exec", "firebase", "--version"]],
  ];
  for (const [name, command, args] of checks) {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(
        `${name} is required for pnpm test:e2e. Remediation: start Docker or run pnpm install so \`${command} ${args.join(" ")}\` succeeds.`,
      );
    }
  }
  if (!fs.existsSync(chromium.executablePath())) {
    throw new Error(
      "Playwright Chromium is missing. Remediation: run `pnpm exec playwright install chromium`.",
    );
  }
}

function cleanEnvForServer() {
  const excluded = new Set([
    "FIREBASE_AUTH_EMULATOR_HOST",
    "STORAGE_EMULATOR_HOST",
    "GOOGLE_APPLICATION_CREDENTIALS",
    "GCE_METADATA_HOST",
  ]);
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        !key.startsWith("BOS_") &&
        !key.startsWith("CLOUDSDK_") &&
        !key.startsWith("GOOGLE_CLOUD_") &&
        !excluded.has(key),
    ),
  );
}

export default async function globalSetup() {
  preflight();
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.mkdirSync(HOME_DIR, { recursive: true });

  const containers: Array<{ stop: () => Promise<unknown> }> = [];
  const children: Array<{ child: ChildProcess; fd: number }> = [];
  const tempFiles = [RUNTIME_FILE, FIREBASE_CONFIG];
  let cleanedUp = false;

  const cleanup = async () => {
    if (cleanedUp) return;
    cleanedUp = true;
    for (const { child, fd } of children.reverse()) {
      try {
        let exited = false;
        const exitPromise = once(child, "exit").then(() => {
          exited = true;
        });
        if (child.exitCode === null && child.signalCode === null) {
          try {
            if (child.pid) process.kill(-child.pid, "SIGTERM");
            else child.kill("SIGTERM");
          } catch {
            child.kill("SIGTERM");
          }
          await Promise.race([exitPromise, delay(5000)]);
          if (!exited && child.exitCode === null && child.signalCode === null) {
            try {
              if (child.pid) process.kill(-child.pid, "SIGKILL");
              else child.kill("SIGKILL");
            } catch {
              child.kill("SIGKILL");
            }
            await Promise.race([exitPromise, delay(2000)]);
          }
        }
      } catch {
        // best effort cleanup
      }
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    for (const container of containers.reverse()) {
      try {
        await container.stop();
      } catch {
        // best effort cleanup
      }
    }
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    fs.rmSync(HOME_DIR, { recursive: true, force: true });
    for (const file of tempFiles) {
      fs.rmSync(file, { force: true });
    }
  };

  try {
    if (process.env.E2E_SKIP_BUILD !== "1") {
      const build = spawnSync("pnpm", ["build"], {
        stdio: "inherit",
        env: process.env,
      });
      if (build.status !== 0) {
        throw new Error("pnpm build failed before E2E setup");
      }
    }
    if (!fs.existsSync(path.resolve(".output/server/index.mjs"))) {
      throw new Error(
        ".output/server/index.mjs is missing; run pnpm build or unset E2E_SKIP_BUILD",
      );
    }

    const postgres = await new PostgreSqlContainer("postgres:17-alpine")
      .withDatabase("bos_e2e")
      .withUsername("bos_e2e")
      .withPassword("bos_e2e")
      .start();
    containers.push(postgres);
    const databaseUrl = postgres.getConnectionUri();

    const migrate = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...cleanEnvForServer(), BOS_DATABASE_URL: databaseUrl },
    });
    if (migrate.status !== 0) {
      throw new Error(
        `prisma migrate deploy failed: ${migrate.stdout}\n${migrate.stderr}`,
      );
    }

    const authPort = await freePort();
    fs.writeFileSync(
      FIREBASE_CONFIG,
      JSON.stringify({
        emulators: { auth: { host: "127.0.0.1", port: authPort } },
      }),
    );
    const firebaseFd = fs.openSync(path.join(LOGS_DIR, "firebase.log"), "a");
    const firebase = spawn(
      "pnpm",
      [
        "exec",
        "firebase",
        "emulators:start",
        "--only",
        "auth",
        "--project",
        "basement-of-stinkology",
        "--config",
        FIREBASE_CONFIG,
      ],
      {
        cwd: process.cwd(),
        detached: true,
        stdio: ["ignore", firebaseFd, firebaseFd],
        env: {
          ...process.env,
          FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${authPort}`,
        },
      },
    );
    children.push({ child: firebase, fd: firebaseFd });
    await waitForHttp(`http://127.0.0.1:${authPort}/`);

    const wiremock = await new GenericContainer("wiremock/wiremock:3.13.3")
      .withExposedPorts(8080)
      .withBindMounts([
        {
          source: path.resolve("test/e2e/wiremock/mappings"),
          target: "/home/wiremock/mappings",
          mode: "ro",
        },
      ])
      .withWaitStrategy(
        Wait.forHttp("/__admin/mappings", 8080)
          .forStatusCode(200)
          .withStartupTimeout(60000),
      )
      .start();
    containers.push(wiremock);
    const wiremockUrl = `http://${wiremock.getHost()}:${wiremock.getMappedPort(8080)}`;
    await waitForHttp(`${wiremockUrl}/__admin/mappings`);

    const gcs = await new GenericContainer("fsouza/fake-gcs-server:1.56.1")
      .withCommand([
        "-scheme",
        "http",
        "-port",
        "4443",
        "-backend",
        "memory",
        "-public-host",
        "127.0.0.1",
      ])
      .withExposedPorts(4443)
      .withWaitStrategy(
        Wait.forHttp("/storage/v1/b", 4443)
          .forStatusCodeMatching((status) => status < 500)
          .withStartupTimeout(60000),
      )
      .start();
    containers.push(gcs);
    const gcsUrl = `http://${gcs.getHost()}:${gcs.getMappedPort(4443)}`;
    await waitForHttp(`${gcsUrl}/storage/v1/b`);
    const createBucket = await fetch(
      `${gcsUrl}/storage/v1/b?project=basement-of-stinkology`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: BUCKET_NAME }),
      },
    );
    if (!createBucket.ok && createBucket.status !== 409) {
      throw new Error(
        `Could not create fake GCS bucket: ${createBucket.status} ${await createBucket.text()}`,
      );
    }

    const authEmulatorHost = `127.0.0.1:${authPort}`;
    const tenantId = await createEmulatorTenant(authEmulatorHost);
    const serverPort = await freePort();
    const baseURL = `http://127.0.0.1:${serverPort}`;
    const runtime: E2ERuntime = {
      baseURL,
      databaseUrl,
      authEmulatorHost,
      tenantId,
      authDir: AUTH_DIR,
      wiremockUrl,
      gcsUrl,
      bucketName: BUCKET_NAME,
    };
    fs.writeFileSync(RUNTIME_FILE, JSON.stringify(runtime, null, 2));
    process.env.E2E_RUNTIME_FILE = RUNTIME_FILE;

    await seedAuthUsers();

    const serverEnv: NodeJS.ProcessEnv = {
      ...cleanEnvForServer(),
      HOME: HOME_DIR,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(serverPort),
      AUTH_ORIGIN: `${baseURL}/api/auth`,
      BOS_DATABASE_URL: databaseUrl,
      BOS_SESSION_STORAGE_SECRET: randomBytes(32).toString("hex"),
      BOS_TENANT_ID: tenantId,
      BOS_FIREBASE_API_KEY: "test-api-key",
      BOS_FIREBASE_AUTH_DOMAIN: authEmulatorHost,
      FIREBASE_AUTH_EMULATOR_HOST: authEmulatorHost,
      BOS_THE_MOVIE_DB_API_TOKEN: "test-tmdb-token",
      BOS_TMDB_BASE_URL: `${wiremockUrl}/3`,
      BOS_MAILJET_API_KEY: "test-mailjet-key",
      BOS_MAILJET_API_SECRET: "test-mailjet-secret",
      BOS_MAILJET_API_URL: `${wiremockUrl}/v3.1/send`,
      BOS_ASSET_BUCKET_NAME: BUCKET_NAME,
      STORAGE_EMULATOR_HOST: gcsUrl,
    };
    const serverFd = fs.openSync(path.join(LOGS_DIR, "server.log"), "a");
    const server = spawn("node", [".output/server/index.mjs"], {
      cwd: process.cwd(),
      detached: true,
      stdio: ["ignore", serverFd, serverFd],
      env: serverEnv,
    });
    children.push({ child: server, fd: serverFd });
    await waitForHttp(
      `${baseURL}/api/auth/providers`,
      (status) => status === 200,
    );

    await seedDatabase();
  } catch (error) {
    await cleanup();
    throw error;
  }

  return cleanup;
}
