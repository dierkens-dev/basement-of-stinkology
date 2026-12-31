export type WatchProviderCategory = "stream" | "rent" | "buy" | "free";

export type WatchProviderCacheEntry = {
  id: number;
  name: string;
  logoPath: string | null;
  displayPriority: number | null;
};

export type WatchProviderCacheGroup = {
  category: WatchProviderCategory;
  providers: WatchProviderCacheEntry[];
};

export type MovieWatchProvidersCache = {
  link: string | null;
  groups: WatchProviderCacheGroup[];
};

export type WatchProvider = {
  id: number;
  name: string;
  logo: string | null;
  displayPriority: number | null;
};

export type WatchProviderGroup = {
  category: WatchProviderCategory;
  providers: WatchProvider[];
};

export type MovieWatchProvidersStatus =
  "available" | "unavailable" | "unknown";

export type MovieWatchProvidersDto = {
  status: MovieWatchProvidersStatus;
  region: string;
  link: string | null;
  groups: WatchProviderGroup[];
};

const watchProviderCategories: WatchProviderCategory[] = [
  "stream",
  "rent",
  "buy",
  "free",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isWatchProviderCategory(
  value: unknown,
): value is WatchProviderCategory {
  return (
    typeof value === "string" &&
    watchProviderCategories.includes(value as WatchProviderCategory)
  );
}

export function sanitizeWatchProviderLink(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.includes("\\")) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
}

export function sanitizeWatchProviderLogoPath(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  if (
    !value.startsWith("/") ||
    value.includes("//") ||
    !/^\/[A-Za-z0-9._\-/]+$/.test(value) ||
    value.split("/").includes("..")
  ) {
    return null;
  }
  return value;
}

export function parseWatchProvidersCache(
  value: unknown,
): MovieWatchProvidersCache | null {
  if (!isPlainObject(value)) {
    return null;
  }
  if (value.link !== null && typeof value.link !== "string") {
    return null;
  }
  if (!Array.isArray(value.groups)) {
    return null;
  }

  const groups: WatchProviderCacheGroup[] = [];
  for (const group of value.groups) {
    if (!isPlainObject(group) || !isWatchProviderCategory(group.category)) {
      return null;
    }
    if (!Array.isArray(group.providers)) {
      return null;
    }
    const providers: WatchProviderCacheEntry[] = [];
    for (const provider of group.providers) {
      if (!isPlainObject(provider)) {
        return null;
      }
      if (
        typeof provider.id !== "number" ||
        !Number.isInteger(provider.id) ||
        provider.id <= 0
      ) {
        return null;
      }
      if (typeof provider.name !== "string" || provider.name.trim() === "") {
        return null;
      }
      if (provider.logoPath !== null && typeof provider.logoPath !== "string") {
        return null;
      }
      if (
        provider.displayPriority !== null &&
        (typeof provider.displayPriority !== "number" ||
          !Number.isFinite(provider.displayPriority))
      ) {
        return null;
      }
      providers.push({
        id: provider.id,
        name: provider.name,
        logoPath: sanitizeWatchProviderLogoPath(provider.logoPath),
        displayPriority: provider.displayPriority,
      });
    }
    groups.push({ category: group.category, providers });
  }

  return {
    link: sanitizeWatchProviderLink(value.link),
    groups,
  };
}

export function emptyWatchProvidersDto(
  region: string,
  status: MovieWatchProvidersStatus = "unknown",
): MovieWatchProvidersDto {
  return {
    status,
    region,
    link: null,
    groups: [],
  };
}
