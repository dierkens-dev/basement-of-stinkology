export function safeLocalCallbackUrl(
  value: unknown,
  origin?: string,
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();

  if (!trimmed || trimmed.includes("\\")) {
    return undefined;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  if (!origin || !/^https?:\/\//i.test(trimmed)) {
    return undefined;
  }

  try {
    const url = new URL(trimmed);

    if (url.origin !== origin) {
      return undefined;
    }

    const path = `${url.pathname}${url.search}${url.hash}`;

    return path.startsWith("/") ? path : "/";
  } catch {
    return undefined;
  }
}
