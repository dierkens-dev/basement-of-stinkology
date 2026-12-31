import type { Prisma } from "~/generated/prisma/client";
import {
  sanitizeWatchProviderLink,
  sanitizeWatchProviderLogoPath,
  type MovieRefreshFailure,
  type MovieRefreshFailureReason,
  type MovieWatchProvidersCache,
  type WatchProviderCacheGroup,
} from "~/features/movies";
import {
  tmdbGateway,
  TmdbGatewayError,
  type TmdbGateway,
  type TmdbMovieWatchProviders,
  type TmdbRequestOptions,
} from "~/server/lib/tmdb.server";
import { prisma } from "~/services/prisma.server";

export const WATCH_PROVIDERS_REGION = "US";
export const WATCH_PROVIDERS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const WATCH_PROVIDERS_ADD_LOG_TIMEOUT_MS = 5000;

type WatchProvidersGateway = Pick<TmdbGateway, "getMovieWatchProviders">;

export type WatchProvidersDeps = {
  gateway?: WatchProvidersGateway;
  now?: () => Date;
  region?: string;
  timeoutMs?: number;
  retries?: number;
  log?: (entry: Record<string, unknown>) => void;
};

export type WatchProviderRefreshResult =
  | { status: "updated" }
  | { status: "failed"; reason: MovieRefreshFailureReason };

export type WatchProviderRefreshOutcome =
  | { status: "updated" }
  | { status: "failed"; failure: MovieRefreshFailure }
  | { status: "deferred" };

export type EnsuredWatchProviders =
  | { status: "skipped" }
  | WatchProviderRefreshResult;

type ProviderCacheMovie = {
  id: string;
  themoviedbId: number;
};

type ProviderCacheRow = {
  id: string;
  themoviedbId: number;
  watchProvidersRegion: string | null;
  watchProvidersFetchedAt: Date | null;
};

function defaultLog(entry: Record<string, unknown>) {
  console.warn("[watch-providers]", entry);
}

function errorKind(error: unknown): MovieRefreshFailureReason {
  if (error instanceof TmdbGatewayError) {
    return error.kind;
  }
  return "unavailable";
}

function providerCacheData(
  providers: TmdbMovieWatchProviders,
): MovieWatchProvidersCache {
  const groups: WatchProviderCacheGroup[] = providers.groups.map((group) => ({
    category: group.category,
    providers: group.providers.map((provider) => ({
      id: provider.id,
      name: provider.name,
      logoPath: sanitizeWatchProviderLogoPath(provider.logoPath),
      displayPriority: provider.displayPriority,
    })),
  }));
  return {
    link: sanitizeWatchProviderLink(providers.link),
    groups,
  };
}

export function isWatchProvidersDue(
  row: Pick<
    ProviderCacheRow,
    "watchProvidersRegion" | "watchProvidersFetchedAt"
  >,
  now: Date,
): boolean {
  if (!row.watchProvidersFetchedAt) {
    return true;
  }
  if (row.watchProvidersRegion !== WATCH_PROVIDERS_REGION) {
    return true;
  }
  return (
    row.watchProvidersFetchedAt.getTime() <
    now.getTime() - WATCH_PROVIDERS_TTL_MS
  );
}

async function markProviderAttempt(
  movie: ProviderCacheMovie,
  attemptedAt: Date,
  log: (entry: Record<string, unknown>) => void,
) {
  try {
    await prisma.movie.update({
      where: { id: movie.id },
      data: { watchProvidersRefreshAttemptedAt: attemptedAt },
    });
  } catch (error) {
    log({
      operation: "markWatchProviderRefreshAttempted",
      movieId: movie.id,
      tmdbId: movie.themoviedbId,
      errorKind: error instanceof Error ? error.name : "unknown",
    });
  }
}

export async function refreshMovieWatchProviders(
  movie: ProviderCacheMovie,
  deps: WatchProvidersDeps = {},
): Promise<WatchProviderRefreshResult> {
  const region = deps.region ?? WATCH_PROVIDERS_REGION;
  const gateway = deps.gateway ?? tmdbGateway;
  const log = deps.log ?? defaultLog;
  const requestOptions: TmdbRequestOptions | undefined =
    deps.timeoutMs !== undefined || deps.retries !== undefined
      ? { timeoutMs: deps.timeoutMs, retries: deps.retries }
      : undefined;

  let providers: TmdbMovieWatchProviders;
  try {
    providers = await gateway.getMovieWatchProviders(
      movie.themoviedbId,
      region,
      requestOptions,
    );
  } catch (error) {
    const reason = errorKind(error);
    const failedAt = deps.now?.() ?? new Date();
    log({
      operation: "fetchWatchProviders",
      movieId: movie.id,
      tmdbId: movie.themoviedbId,
      errorKind: reason,
    });
    await markProviderAttempt(movie, failedAt, log);
    return { status: "failed", reason };
  }

  const fetchedAt = deps.now?.() ?? new Date();
  try {
    await prisma.movie.update({
      where: { id: movie.id },
      data: {
        watchProvidersJson: providerCacheData(
          providers,
        ) as unknown as Prisma.InputJsonValue,
        watchProvidersRegion: region,
        watchProvidersFetchedAt: fetchedAt,
        watchProvidersRefreshAttemptedAt: fetchedAt,
      },
    });
    return { status: "updated" };
  } catch (error) {
    const saveFailedAt = deps.now?.() ?? new Date();
    log({
      operation: "saveWatchProvidersResult",
      movieId: movie.id,
      tmdbId: movie.themoviedbId,
      errorKind: error instanceof Error ? error.name : "unknown",
    });
    await markProviderAttempt(movie, saveFailedAt, log);
    return { status: "failed", reason: "save_failed" };
  }
}

export async function ensureMovieWatchProviders(
  movie: ProviderCacheMovie,
  deps: WatchProvidersDeps = {},
): Promise<EnsuredWatchProviders> {
  const log = deps.log ?? defaultLog;
  let row: ProviderCacheRow | null;
  try {
    row = await prisma.movie.findUnique({
      where: { id: movie.id },
      select: {
        id: true,
        themoviedbId: true,
        watchProvidersRegion: true,
        watchProvidersFetchedAt: true,
      },
    });
  } catch (error) {
    log({
      operation: "loadWatchProvidersState",
      movieId: movie.id,
      tmdbId: movie.themoviedbId,
      errorKind: error instanceof Error ? error.name : "unknown",
    });
    return { status: "failed", reason: "unavailable" };
  }
  if (!row) {
    return { status: "skipped" };
  }
  const dueNow = deps.now?.() ?? new Date();
  if (!isWatchProvidersDue(row, dueNow)) {
    return { status: "skipped" };
  }
  try {
    return await refreshMovieWatchProviders(row, {
      ...deps,
      timeoutMs: WATCH_PROVIDERS_ADD_LOG_TIMEOUT_MS,
      retries: 0,
    });
  } catch (error) {
    log({
      operation: "ensureWatchProviders",
      movieId: movie.id,
      tmdbId: movie.themoviedbId,
      errorKind: error instanceof Error ? error.name : "unknown",
    });
    return { status: "failed", reason: "unavailable" };
  }
}

export async function getWatchProviderRefreshCandidates(
  batchLimit: number,
  now: Date,
): Promise<ProviderCacheMovie[]> {
  const cutoff = new Date(now.getTime() - WATCH_PROVIDERS_TTL_MS);
  return prisma.movie.findMany({
    where: {
      OR: [
        { watchProvidersFetchedAt: null },
        { watchProvidersRegion: null },
        { watchProvidersRegion: { not: WATCH_PROVIDERS_REGION } },
        { watchProvidersFetchedAt: { lt: cutoff } },
      ],
    },
    orderBy: [
      { watchProvidersRefreshAttemptedAt: { sort: "asc", nulls: "first" } },
      { watchProvidersFetchedAt: { sort: "asc", nulls: "first" } },
      { id: "asc" },
    ],
    take: batchLimit,
    select: { id: true, themoviedbId: true },
  });
}

export async function processWatchProviderCandidate(
  movie: ProviderCacheMovie,
  deps: WatchProvidersDeps & { deadline?: number } = {},
): Promise<WatchProviderRefreshOutcome> {
  const now = deps.now?.() ?? new Date();
  if (deps.deadline !== undefined && now.getTime() >= deps.deadline) {
    return { status: "deferred" };
  }
  const result = await refreshMovieWatchProviders(movie, deps);
  if (result.status === "updated") {
    return { status: "updated" };
  }
  return {
    status: "failed",
    failure: { tmdbId: movie.themoviedbId, reason: result.reason },
  };
}
