export function isLoopbackHostname(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();

  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
}

export function resolveLoopbackUrlOverride(
  envName: string,
  env: NodeJS.ProcessEnv = process.env,
): URL | undefined {
  const value = env[envName];

  if (!value) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${envName} must be an http(s) loopback URL`);
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    !isLoopbackHostname(parsed.hostname)
  ) {
    throw new Error(`${envName} must be an http(s) loopback URL`);
  }

  return parsed;
}

export function resolveLoopbackHostPortOverride(
  envName: string,
  env: NodeJS.ProcessEnv = process.env,
): { host: string; port: number } | undefined {
  const value = env[envName];

  if (!value) {
    return undefined;
  }

  const match = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(value);
  const rawHost = match?.[1];
  const rawPort = match?.[2];

  if (!rawHost || !rawPort) {
    throw new Error(`${envName} must be a loopback host:port`);
  }

  if (!isLoopbackHostname(rawHost)) {
    throw new Error(`${envName} must be a loopback host:port`);
  }

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${envName} must be a loopback host:port`);
  }

  return { host: rawHost.replace(/^\[|\]$/g, ""), port };
}

export function resolveFirebaseAuthEmulatorHost(
  env: NodeJS.ProcessEnv = process.env,
): { host: string; port: number; url: string } | undefined {
  const override = resolveLoopbackHostPortOverride(
    "FIREBASE_AUTH_EMULATOR_HOST",
    env,
  );

  if (!override) {
    return undefined;
  }

  const hostForUrl = override.host.includes(":")
    ? `[${override.host}]`
    : override.host;

  return {
    ...override,
    url: `http://${hostForUrl}:${override.port}`,
  };
}
