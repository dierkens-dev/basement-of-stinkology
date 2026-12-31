import limit from "promise-limit";
import type {
  MovieRefreshFailure,
  MovieRefreshResult,
  WatchProvidersRefreshResult,
} from "~/features/movies";
import {
  tmdbGateway,
  TmdbGatewayError,
  type TmdbGateway,
  type TmdbMovieDetails,
} from "~/server/lib/tmdb.server";
import {
  getWatchProviderRefreshCandidates,
  processWatchProviderCandidate,
  type WatchProviderRefreshOutcome,
} from "~/server/utils/watch-providers.server";
import { prisma } from "~/services/prisma.server";

export const MOVIE_DETAILS_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MOVIE_REFRESH_DEFAULT_LIMIT = 20;
export const MOVIE_REFRESH_MAX_LIMIT = 50;
export const MOVIE_REFRESH_CONCURRENCY = 3;
export const MOVIE_REFRESH_WALL_TIME_MS = 120000;

export type MovieCatalogDeps = {
  gateway?: Pick<TmdbGateway, "getMovieDetails" | "getMovieWatchProviders">;
  now?: () => Date;
  budgetMs?: number;
  log?: (entry: Record<string, unknown>) => void;
};

type EnsuredMovie = {
  id: string;
  themoviedbId: number;
  detailsFetchedAt: Date | null;
};

const ensuredMovieSelect = {
  id: true,
  themoviedbId: true,
  detailsFetchedAt: true,
} as const;

function movieDetailData(details: TmdbMovieDetails) {
  return {
    title: details.title,
    overview: details.overview,
    tagline: details.tagline,
    releaseDate: details.releaseDate,
    runtime: details.runtime,
    posterPath: details.posterPath,
    backdropPath: details.backdropPath,
    voteAverage: details.voteAverage,
    genres: details.genres,
  };
}

function mapGatewayError(error: unknown): never {
  if (error instanceof TmdbGatewayError) {
    if (error.kind === "not_found") {
      throw createError({
        statusCode: 404,
        statusMessage: "Movie not found",
      });
    }
    throw createError({
      statusCode: 502,
      statusMessage: "Movie data unavailable",
    });
  }
  throw error;
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as { code?: unknown; cause?: unknown };
  return (
    candidate.code === "P2002" ||
    (candidate.cause !== undefined && isUniqueConstraintError(candidate.cause))
  );
}

export async function ensureMovie(
  tmdbId: number,
  deps: MovieCatalogDeps = {},
): Promise<EnsuredMovie> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    throw createError({ statusCode: 400, statusMessage: "Bad Request" });
  }

  const existing = await prisma.movie.findUnique({
    where: { themoviedbId: tmdbId },
    select: ensuredMovieSelect,
  });
  if (existing?.detailsFetchedAt) {
    return existing;
  }

  const gateway = deps.gateway ?? tmdbGateway;
  let details: TmdbMovieDetails;
  try {
    details = await gateway.getMovieDetails(tmdbId);
  } catch (error) {
    mapGatewayError(error);
  }

  const now = deps.now?.() ?? new Date();
  const data = {
    ...movieDetailData(details),
    detailsFetchedAt: now,
  };

  if (existing) {
    return prisma.movie.update({
      where: { id: existing.id },
      data,
      select: ensuredMovieSelect,
    });
  }

  try {
    return await prisma.movie.create({
      data: {
        themoviedbId: tmdbId,
        ...data,
      },
      select: ensuredMovieSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const winner = await prisma.movie.findUnique({
        where: { themoviedbId: tmdbId },
        select: ensuredMovieSelect,
      });
      if (winner) {
        return winner;
      }
    }
    throw error;
  }
}

type RefreshOutcome =
  | { status: "updated" }
  | { status: "failed"; failure: MovieRefreshFailure }
  | { status: "deferred" };

type BatchOutcome =
  | { kind: "details"; outcome: RefreshOutcome }
  | { kind: "providers"; outcome: WatchProviderRefreshOutcome };

function refreshFailureReason(error: unknown): MovieRefreshFailure["reason"] {
  if (error instanceof TmdbGatewayError) {
    return error.kind;
  }
  return "unavailable";
}

async function processDetailsCandidate(
  candidate: { id: string; themoviedbId: number },
  context: {
    gateway: Pick<TmdbGateway, "getMovieDetails">;
    nowFn: () => Date;
    deadline: number;
    log: (entry: Record<string, unknown>) => void;
  },
): Promise<RefreshOutcome> {
  const { gateway, nowFn, deadline, log } = context;
  if (nowFn().getTime() >= deadline) {
    return { status: "deferred" };
  }

  let details: TmdbMovieDetails;
  try {
    details = await gateway.getMovieDetails(candidate.themoviedbId);
  } catch (error) {
    const reason = refreshFailureReason(error);
    try {
      await prisma.movie.update({
        where: { id: candidate.id },
        data: { detailsRefreshAttemptedAt: nowFn() },
      });
    } catch (markError) {
      log({
        operation: "markRefreshAttempted",
        movieId: candidate.id,
        tmdbId: candidate.themoviedbId,
        errorKind: markError instanceof Error ? markError.name : "unknown",
      });
    }
    return {
      status: "failed",
      failure: { tmdbId: candidate.themoviedbId, reason },
    };
  }

  const attemptedAt = nowFn();
  try {
    await prisma.movie.update({
      where: { id: candidate.id },
      data: {
        ...movieDetailData(details),
        detailsFetchedAt: attemptedAt,
        detailsRefreshAttemptedAt: attemptedAt,
      },
    });
    return { status: "updated" };
  } catch (saveError) {
    log({
      operation: "saveRefreshResult",
      movieId: candidate.id,
      tmdbId: candidate.themoviedbId,
      errorKind: saveError instanceof Error ? saveError.name : "unknown",
    });
    return {
      status: "failed",
      failure: { tmdbId: candidate.themoviedbId, reason: "save_failed" },
    };
  }
}

export async function refreshMoviesBatch(
  batchLimit: number,
  deps: MovieCatalogDeps = {},
): Promise<MovieRefreshResult> {
  const nowFn = deps.now ?? (() => new Date());
  const startedAt = nowFn();
  const deadline =
    startedAt.getTime() + (deps.budgetMs ?? MOVIE_REFRESH_WALL_TIME_MS);
  const cutoff = new Date(startedAt.getTime() - MOVIE_DETAILS_TTL_MS);
  const gateway = deps.gateway ?? tmdbGateway;
  const log =
    deps.log ??
    ((entry: Record<string, unknown>) => {
      console.warn("[movie-catalog]", entry);
    });

  const detailsCandidates = await prisma.movie.findMany({
    where: {
      OR: [{ detailsFetchedAt: null }, { detailsFetchedAt: { lt: cutoff } }],
    },
    orderBy: [
      { detailsRefreshAttemptedAt: { sort: "asc", nulls: "first" } },
      { detailsFetchedAt: { sort: "asc", nulls: "first" } },
      { id: "asc" },
    ],
    take: batchLimit,
    select: { id: true, themoviedbId: true },
  });
  const providerCandidates = await getWatchProviderRefreshCandidates(
    batchLimit,
    startedAt,
  );

  const limiter = limit<BatchOutcome>(MOVIE_REFRESH_CONCURRENCY);
  const tasks: Array<() => Promise<BatchOutcome>> = [];
  const taskCount = Math.max(
    detailsCandidates.length,
    providerCandidates.length,
  );
  for (let index = 0; index < taskCount; index += 1) {
    const detailsCandidate = detailsCandidates[index];
    if (detailsCandidate) {
      tasks.push(async () => ({
        kind: "details",
        outcome: await processDetailsCandidate(detailsCandidate, {
          gateway,
          nowFn,
          deadline,
          log,
        }),
      }));
    }
    const providerCandidate = providerCandidates[index];
    if (providerCandidate) {
      tasks.push(async () => ({
        kind: "providers",
        outcome: await processWatchProviderCandidate(providerCandidate, {
          gateway,
          now: nowFn,
          deadline,
          log,
        }),
      }));
    }
  }
  const outcomes = await Promise.all(tasks.map((task) => limiter(task)));

  let updated = 0;
  const failed: MovieRefreshFailure[] = [];
  let deferred = 0;
  let providerUpdated = 0;
  const providerFailed: MovieRefreshFailure[] = [];
  let providerDeferred = 0;
  for (const batchOutcome of outcomes) {
    if (batchOutcome.kind === "details") {
      const outcome = batchOutcome.outcome;
      if (outcome.status === "updated") {
        updated += 1;
      } else if (outcome.status === "failed") {
        failed.push(outcome.failure);
      } else {
        deferred += 1;
      }
    } else {
      const outcome = batchOutcome.outcome;
      if (outcome.status === "updated") {
        providerUpdated += 1;
      } else if (outcome.status === "failed") {
        providerFailed.push(outcome.failure);
      } else {
        providerDeferred += 1;
      }
    }
  }

  const watchProviders: WatchProvidersRefreshResult = {
    checked: providerUpdated + providerFailed.length,
    updated: providerUpdated,
    failed: providerFailed,
    deferred: providerDeferred,
  };

  return {
    checked: updated + failed.length,
    updated,
    failed,
    deferred,
    watchProviders,
  };
}
