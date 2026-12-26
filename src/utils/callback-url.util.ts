function hasControlCharacters(value: string) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);

    if (code <= 31 || code === 127) {
      return true;
    }
  }

  return false;
}

export function safeLocalCallbackUrl(
  value: unknown,
  origin?: string,
): string | undefined {
  if (typeof value !== "string" || hasControlCharacters(value)) {
    return undefined;
  }

  const trimmed = value.trim();

  if (!trimmed || trimmed.includes("\\") || hasControlCharacters(trimmed)) {
    return undefined;
  }

  let path: string;

  if (/^https?:\/\//i.test(trimmed)) {
    if (!origin) {
      return undefined;
    }

    try {
      const url = new URL(trimmed);

      if (url.origin !== origin || url.username || url.password) {
        return undefined;
      }

      path = `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return undefined;
    }
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return undefined;
  } else if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    path = trimmed;
  } else {
    return undefined;
  }

  try {
    const base = new URL(origin ?? "https://local.invalid");
    const resolved = new URL(path, base);

    if (resolved.origin !== base.origin) {
      return undefined;
    }

    const canonical = `${resolved.pathname}${resolved.search}${resolved.hash}`;

    if (
      !canonical.startsWith("/") ||
      canonical.startsWith("//") ||
      canonical.includes("\\") ||
      hasControlCharacters(canonical)
    ) {
      return undefined;
    }

    return canonical;
  } catch {
    return undefined;
  }
}
