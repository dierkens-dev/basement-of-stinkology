import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TmdbGatewayError, type TmdbGateway } from "~/server/lib/tmdb.server";
import {
  ensureMovie,
  MOVIE_DETAILS_TTL_MS,
  refreshMoviesBatch,
} from "~/server/utils/movie-catalog.server";

const prisma = vi.hoisted(() => ({
  movie: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock("~/services/prisma.server", () => ({ prisma }));

const details = {
  tmdbId: 42,
  title: "Heat",
  overview: "Bank robbers and a detective.",
  tagline: "Crime is a full-time job.",
  releaseDate: "1995-12-15",
  runtime: 170,
  posterPath: "/poster.jpg",
  backdropPath: "/backdrop.jpg",
  voteAverage: 7.8,
  genres: ["Crime", "Drama"],
};

const detailData = {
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

const narrowSelect = {
  id: true,
  themoviedbId: true,
  detailsFetchedAt: true,
};

function makeGateway(
  implementation: (tmdbId: number) => Promise<typeof details>,
) {
  const getMovieDetails = vi.fn(implementation);
  return {
    gateway: { getMovieDetails } as unknown as TmdbGateway,
    getMovieDetails,
  };
}

function mockRefreshCandidates(
  detailsCandidates: Array<{ id: string; themoviedbId: number }>,
  providerCandidates: Array<{ id: string; themoviedbId: number }> = [],
) {
  prisma.movie.findMany
    .mockResolvedValueOnce(detailsCandidates)
    .mockResolvedValueOnce(providerCandidates);
}

describe("movie catalog ensureMovie", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "createError",
      (input: { statusCode?: number; statusMessage?: string }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), {
          statusCode: input.statusCode,
          statusMessage: input.statusMessage,
        }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns an existing non-null fetchedAt row without a TMDB call even when stale", async () => {
    const existing = {
      id: "m1",
      themoviedbId: 42,
      detailsFetchedAt: new Date("2020-01-01T00:00:00.000Z"),
    };
    prisma.movie.findUnique.mockResolvedValue(existing);
    const { gateway, getMovieDetails } = makeGateway(async () => details);

    await expect(ensureMovie(42, { gateway })).resolves.toBe(existing);
    expect(prisma.movie.findUnique).toHaveBeenCalledWith({
      where: { themoviedbId: 42 },
      select: narrowSelect,
    });
    expect(
      prisma.movie.findUnique.mock.calls[0]?.[0].select,
    ).not.toHaveProperty("moviedbJson");
    expect(getMovieDetails).not.toHaveBeenCalled();
    expect(prisma.movie.update).not.toHaveBeenCalled();
    expect(prisma.movie.create).not.toHaveBeenCalled();
  });

  it("rejects non-positive or non-integer tmdb ids", async () => {
    await expect(ensureMovie(0)).rejects.toMatchObject({ statusCode: 400 });
    await expect(ensureMovie(-1)).rejects.toMatchObject({ statusCode: 400 });
    await expect(ensureMovie(1.5)).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.movie.findUnique).not.toHaveBeenCalled();
  });

  it("fetches and updates all mapped fields when an existing row has null detailsFetchedAt", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const existing = { id: "m1", themoviedbId: 42, detailsFetchedAt: null };
    const updated = { id: "m1", themoviedbId: 42, detailsFetchedAt: now };
    prisma.movie.findUnique.mockResolvedValue(existing);
    prisma.movie.update.mockResolvedValue(updated);
    const { gateway, getMovieDetails } = makeGateway(async () => details);

    await expect(ensureMovie(42, { gateway, now: () => now })).resolves.toBe(
      updated,
    );
    expect(getMovieDetails).toHaveBeenCalledWith(42);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { ...detailData, detailsFetchedAt: now },
      select: narrowSelect,
    });
    expect(prisma.movie.findUnique).toHaveBeenCalledWith({
      where: { themoviedbId: 42 },
      select: narrowSelect,
    });
    expect(prisma.movie.create).not.toHaveBeenCalled();
  });

  it("creates a missing movie with mapped fields and fetchedAt", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const created = { id: "m2", themoviedbId: 42, detailsFetchedAt: now };
    prisma.movie.findUnique.mockResolvedValue(null);
    prisma.movie.create.mockResolvedValue(created);
    const { gateway } = makeGateway(async () => details);

    await expect(ensureMovie(42, { gateway, now: () => now })).resolves.toBe(
      created,
    );
    expect(prisma.movie.create).toHaveBeenCalledWith({
      data: {
        themoviedbId: 42,
        ...detailData,
        detailsFetchedAt: now,
      },
      select: narrowSelect,
    });
  });

  it("re-reads the winner row on top-level and nested unique conflicts", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const winner = { id: "winner", themoviedbId: 42, detailsFetchedAt: now };
    for (const conflict of [{ code: "P2002" }, { cause: { code: "P2002" } }]) {
      vi.clearAllMocks();
      prisma.movie.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(winner);
      prisma.movie.create.mockRejectedValue(conflict);
      const { gateway } = makeGateway(async () => details);

      await expect(ensureMovie(42, { gateway, now: () => now })).resolves.toBe(
        winner,
      );
      expect(prisma.movie.findUnique).toHaveBeenCalledTimes(2);
      expect(prisma.movie.findUnique).toHaveBeenLastCalledWith({
        where: { themoviedbId: 42 },
        select: narrowSelect,
      });
    }
  });

  it("rethrows the conflict when no winner row exists", async () => {
    const conflict = { code: "P2002" };
    prisma.movie.findUnique.mockResolvedValue(null);
    prisma.movie.create.mockRejectedValue(conflict);
    const { gateway } = makeGateway(async () => details);

    await expect(ensureMovie(42, { gateway })).rejects.toBe(conflict);
    expect(prisma.movie.findUnique).toHaveBeenCalledTimes(2);
    expect(prisma.movie.findUnique).toHaveBeenLastCalledWith({
      where: { themoviedbId: 42 },
      select: narrowSelect,
    });
  });

  it("maps TMDB not_found and unavailable/invalid errors without writing", async () => {
    prisma.movie.findUnique.mockResolvedValue(null);
    const notFound = makeGateway(async () => {
      throw new TmdbGatewayError("not_found", "not found");
    });
    await expect(
      ensureMovie(42, { gateway: notFound.gateway }),
    ).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: "Movie not found",
    });
    expect(prisma.movie.create).not.toHaveBeenCalled();

    const unavailable = makeGateway(async () => {
      throw new TmdbGatewayError("unavailable", "upstream down");
    });
    await expect(
      ensureMovie(42, { gateway: unavailable.gateway }),
    ).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: "Movie data unavailable",
    });
    const invalid = makeGateway(async () => {
      throw new TmdbGatewayError("invalid_response", "bad payload");
    });
    await expect(
      ensureMovie(42, { gateway: invalid.gateway }),
    ).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: "Movie data unavailable",
    });
    expect(prisma.movie.update).not.toHaveBeenCalled();
    expect(prisma.movie.create).not.toHaveBeenCalled();
  });
});

describe("movie catalog refreshMoviesBatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "createError",
      (input: { statusCode?: number; statusMessage?: string }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), {
          statusCode: input.statusCode,
          statusMessage: input.statusMessage,
        }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("selects stale/missing rows with rotation order and updates all fields and timestamps", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const candidates = [
      { id: "m1", themoviedbId: 1 },
      { id: "m2", themoviedbId: 2 },
    ];
    mockRefreshCandidates(candidates);
    prisma.movie.update.mockResolvedValue({});
    const { gateway, getMovieDetails } = makeGateway(async (tmdbId) => ({
      ...details,
      tmdbId,
    }));

    const result = await refreshMoviesBatch(20, {
      gateway,
      now: () => now,
    });

    const cutoff = new Date(now.getTime() - MOVIE_DETAILS_TTL_MS);
    expect(prisma.movie.findMany).toHaveBeenCalledWith({
      where: {
        OR: [{ detailsFetchedAt: null }, { detailsFetchedAt: { lt: cutoff } }],
      },
      orderBy: [
        { detailsRefreshAttemptedAt: { sort: "asc", nulls: "first" } },
        { detailsFetchedAt: { sort: "asc", nulls: "first" } },
        { id: "asc" },
      ],
      take: 20,
      select: { id: true, themoviedbId: true },
    });
    expect(getMovieDetails).toHaveBeenCalledTimes(2);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: {
        ...detailData,
        title: "Heat",
        detailsFetchedAt: now,
        detailsRefreshAttemptedAt: now,
      },
    });
    expect(result).toEqual({
      checked: 2,
      updated: 2,
      failed: [],
      deferred: 0,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
  });

  it("returns zero counts when no stale candidates exist", async () => {
    mockRefreshCandidates([]);
    const { gateway, getMovieDetails } = makeGateway(async () => details);

    await expect(refreshMoviesBatch(20, { gateway })).resolves.toEqual({
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 0,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
    expect(getMovieDetails).not.toHaveBeenCalled();
    expect(prisma.movie.update).not.toHaveBeenCalled();
  });

  it("records fetch and save failures without aborting other candidates", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const log = vi.fn();
    mockRefreshCandidates([
      { id: "m1", themoviedbId: 1 },
      { id: "m2", themoviedbId: 2 },
      { id: "m3", themoviedbId: 3 },
    ]);
    const { gateway, getMovieDetails } = makeGateway(async (tmdbId) => {
      if (tmdbId === 1) {
        throw new TmdbGatewayError("unavailable", "down");
      }
      return { ...details, tmdbId };
    });
    prisma.movie.update.mockImplementation(
      async ({ where }: { where: { id: string } }) => {
        if (where.id === "m2") {
          throw new Error("database write failed");
        }
        return {};
      },
    );

    const result = await refreshMoviesBatch(3, {
      gateway,
      now: () => now,
      log,
    });

    expect(getMovieDetails).toHaveBeenCalledTimes(3);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { detailsRefreshAttemptedAt: now },
    });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m2" },
      data: {
        ...detailData,
        detailsFetchedAt: now,
        detailsRefreshAttemptedAt: now,
      },
    });
    expect(result.checked).toBe(3);
    expect(result.updated).toBe(1);
    expect(result.deferred).toBe(0);
    expect(result.failed).toEqual(
      expect.arrayContaining([
        { tmdbId: 1, reason: "unavailable" },
        { tmdbId: 2, reason: "save_failed" },
      ]),
    );
    expect(result.failed).toHaveLength(2);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "saveRefreshResult",
        movieId: "m2",
        tmdbId: 2,
        errorKind: "Error",
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(
      "database write failed",
    );
  });

  it("records invalid_response refresh failures and stamps attemptedAt only", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates([{ id: "m4", themoviedbId: 4 }]);
    const { gateway } = makeGateway(async () => {
      throw new TmdbGatewayError("invalid_response", "bad payload");
    });
    prisma.movie.update.mockResolvedValue({});

    await expect(
      refreshMoviesBatch(1, { gateway, now: () => now }),
    ).resolves.toEqual({
      checked: 1,
      updated: 0,
      failed: [{ tmdbId: 4, reason: "invalid_response" }],
      deferred: 0,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
    expect(prisma.movie.update).toHaveBeenCalledTimes(1);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m4" },
      data: { detailsRefreshAttemptedAt: now },
    });
  });

  it("keeps the fetch failure and logs metadata when marking attemptedAt fails", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates([{ id: "m1", themoviedbId: 1 }]);
    const { gateway } = makeGateway(async () => {
      throw new TmdbGatewayError("not_found", "missing");
    });
    prisma.movie.update.mockRejectedValue(new Error("db down"));
    const log = vi.fn();

    await expect(
      refreshMoviesBatch(1, { gateway, now: () => now, log }),
    ).resolves.toEqual({
      checked: 1,
      updated: 0,
      failed: [{ tmdbId: 1, reason: "not_found" }],
      deferred: 0,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "markRefreshAttempted",
        movieId: "m1",
        tmdbId: 1,
        errorKind: "Error",
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("db down");
    expect(JSON.stringify(log.mock.calls)).not.toContain("token");
  });

  it("rotates persistent failures behind other stale rows", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    const cutoff = now.getTime() - MOVIE_DETAILS_TTL_MS;
    const store = new Map(
      [1, 2, 3].map((n) => [
        `m${n}`,
        {
          id: `m${n}`,
          themoviedbId: n,
          detailsFetchedAt: new Date("2020-01-01T00:00:00.000Z"),
          detailsRefreshAttemptedAt: null as Date | null,
        },
      ]),
    );
    prisma.movie.findMany.mockImplementation(
      async (args: {
        take: number;
        where?: { OR?: Array<Record<string, unknown>> };
      }) => {
        if (
          args.where?.OR?.some((clause) => "watchProvidersFetchedAt" in clause)
        ) {
          return [];
        }
        return [...store.values()]
          .filter(
            (row) =>
              row.detailsFetchedAt === null ||
              row.detailsFetchedAt.getTime() < cutoff,
          )
          .sort((a, b) => {
            const aAttempt =
              a.detailsRefreshAttemptedAt?.getTime() ?? -Infinity;
            const bAttempt =
              b.detailsRefreshAttemptedAt?.getTime() ?? -Infinity;
            if (aAttempt !== bAttempt) return aAttempt - bAttempt;
            const aFetched = a.detailsFetchedAt?.getTime() ?? -Infinity;
            const bFetched = b.detailsFetchedAt?.getTime() ?? -Infinity;
            if (aFetched !== bFetched) return aFetched - bFetched;
            return a.id.localeCompare(b.id);
          })
          .slice(0, args.take)
          .map(({ id, themoviedbId }) => ({ id, themoviedbId }));
      },
    );
    prisma.movie.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const row = store.get(where.id);
        if (!row) throw new Error("missing row");
        Object.assign(row, data);
        return row;
      },
    );
    const getMovieDetails = vi.fn(async (tmdbId: number) => {
      if (tmdbId === 1) {
        throw new TmdbGatewayError("unavailable", "persistent failure");
      }
      return { ...details, tmdbId };
    });
    const gateway = { getMovieDetails } as unknown as TmdbGateway;

    const first = await refreshMoviesBatch(1, { gateway, now: () => now });
    const second = await refreshMoviesBatch(1, { gateway, now: () => now });
    const third = await refreshMoviesBatch(1, { gateway, now: () => now });
    const fourth = await refreshMoviesBatch(1, { gateway, now: () => now });

    expect(getMovieDetails.mock.calls.map(([id]) => id)).toEqual([1, 2, 3, 1]);
    expect(first).toMatchObject({ checked: 1, updated: 0 });
    expect(second).toMatchObject({ checked: 1, updated: 1 });
    expect(third).toMatchObject({ checked: 1, updated: 1 });
    expect(fourth).toMatchObject({ checked: 1, updated: 0 });
    expect(store.get("m2")?.detailsFetchedAt).toEqual(now);
    expect(store.get("m3")?.detailsFetchedAt).toEqual(now);
  });

  it("defers unstarted candidates when the wall budget is exhausted", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates([
      { id: "m1", themoviedbId: 1 },
      { id: "m2", themoviedbId: 2 },
      { id: "m3", themoviedbId: 3 },
    ]);
    const { gateway, getMovieDetails } = makeGateway(async () => details);

    await expect(
      refreshMoviesBatch(3, { gateway, now: () => now, budgetMs: 0 }),
    ).resolves.toEqual({
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 3,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
    expect(getMovieDetails).not.toHaveBeenCalled();
    expect(prisma.movie.update).not.toHaveBeenCalled();
  });

  it("finishes started candidates and defers queued candidates after the wall budget expires", async () => {
    const startTime = new Date("2026-12-31T00:00:00.000Z");
    let elapsedMs = 0;
    const now = () => new Date(startTime.getTime() + elapsedMs);
    mockRefreshCandidates([
      { id: "m1", themoviedbId: 1 },
      { id: "m2", themoviedbId: 2 },
      { id: "m3", themoviedbId: 3 },
      { id: "m4", themoviedbId: 4 },
    ]);
    prisma.movie.update.mockResolvedValue({});
    const getMovieDetails = vi.fn(async (tmdbId: number) => {
      if (tmdbId === 3) {
        elapsedMs = 200;
      }
      return { ...details, tmdbId };
    });
    const gateway = { getMovieDetails } as unknown as TmdbGateway;

    const result = await refreshMoviesBatch(4, {
      gateway,
      now,
      budgetMs: 100,
    });

    expect(getMovieDetails.mock.calls.map(([id]) => id)).toEqual([1, 2, 3]);
    expect(result).toEqual({
      checked: 3,
      updated: 3,
      failed: [],
      deferred: 1,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
    expect(result.checked).toBe(result.updated + result.failed.length);
  });

  it("bounds refresh fetches to concurrency 3 across a larger batch", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates(
      [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `m${n}`, themoviedbId: n })),
    );
    prisma.movie.update.mockResolvedValue({});
    let active = 0;
    let maxActive = 0;
    const arrived: number[] = [];
    let releaseGate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    const getMovieDetails = vi.fn(async (tmdbId: number) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      arrived.push(tmdbId);
      if (arrived.length === 1) {
        releaseGate();
      }
      await gate;
      active -= 1;
      return { ...details, tmdbId };
    });
    const gateway = { getMovieDetails } as unknown as TmdbGateway;

    const result = await refreshMoviesBatch(7, {
      gateway,
      now: () => now,
      log: () => {},
    });

    expect(arrived).toHaveLength(7);
    expect(maxActive).toBe(3);
    expect(result).toEqual({
      checked: 7,
      updated: 7,
      failed: [],
      deferred: 0,
      watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
    });
  });
});

describe("movie catalog provider refresh", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "createError",
      (input: { statusCode?: number; statusMessage?: string }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), {
          statusCode: input.statusCode,
          statusMessage: input.statusMessage,
        }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps core and provider outcomes independent", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates(
      [{ id: "m1", themoviedbId: 1 }],
      [
        { id: "m2", themoviedbId: 2 },
        { id: "m3", themoviedbId: 3 },
      ],
    );
    prisma.movie.update.mockResolvedValue({});
    const getMovieDetails = vi.fn(async () => {
      throw new TmdbGatewayError("unavailable", "down");
    });
    const getMovieWatchProviders = vi.fn(async (tmdbId: number) => {
      if (tmdbId === 3) {
        throw new TmdbGatewayError("invalid_response", "bad");
      }
      return {
        region: "US",
        link: "https://www.justwatch.com/us/movie/heat",
        groups: [
          {
            category: "stream" as const,
            providers: [
              {
                id: 8,
                name: "Netflix",
                logoPath: "/n.jpg",
                displayPriority: 1,
              },
            ],
          },
        ],
      };
    });
    const gateway = {
      getMovieDetails,
      getMovieWatchProviders,
    } as unknown as TmdbGateway;

    const result = await refreshMoviesBatch(5, {
      gateway,
      now: () => now,
      log: () => {},
    });

    expect(result).toEqual({
      checked: 1,
      updated: 0,
      failed: [{ tmdbId: 1, reason: "unavailable" }],
      deferred: 0,
      watchProviders: {
        checked: 2,
        updated: 1,
        failed: [{ tmdbId: 3, reason: "invalid_response" }],
        deferred: 0,
      },
    });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { detailsRefreshAttemptedAt: now },
    });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m2" },
      data: {
        watchProvidersJson: {
          link: "https://www.justwatch.com/us/movie/heat",
          groups: [
            {
              category: "stream",
              providers: [
                {
                  id: 8,
                  name: "Netflix",
                  logoPath: "/n.jpg",
                  displayPriority: 1,
                },
              ],
            },
          ],
        },
        watchProvidersRegion: "US",
        watchProvidersFetchedAt: now,
        watchProvidersRefreshAttemptedAt: now,
      },
    });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m3" },
      data: { watchProvidersRefreshAttemptedAt: now },
    });
  });

  it("shares one concurrency-3 limiter across interleaved details and provider tasks", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates(
      [1, 2, 3].map((n) => ({ id: `m${n}`, themoviedbId: n })),
      [11, 12, 13].map((n) => ({ id: `p${n}`, themoviedbId: n })),
    );
    prisma.movie.update.mockResolvedValue({});
    let active = 0;
    let maxActive = 0;
    const arrivals: string[] = [];
    let releaseGate!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    const enter = async (label: string) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      arrivals.push(label);
      if (arrivals.length === 1) {
        releaseGate();
      }
      await gate;
      active -= 1;
    };
    const getMovieDetails = vi.fn(async (tmdbId: number) => {
      await enter(`details-${tmdbId}`);
      return { ...details, tmdbId };
    });
    const getMovieWatchProviders = vi.fn(async (tmdbId: number) => {
      await enter(`providers-${tmdbId}`);
      return { region: "US", link: null, groups: [] };
    });
    const gateway = {
      getMovieDetails,
      getMovieWatchProviders,
    } as unknown as TmdbGateway;

    const result = await refreshMoviesBatch(3, {
      gateway,
      now: () => now,
      log: () => {},
    });

    expect(maxActive).toBe(3);
    expect(arrivals.slice(0, 3)).toEqual([
      "details-1",
      "providers-11",
      "details-2",
    ]);
    expect(arrivals).toHaveLength(6);
    expect(result).toEqual({
      checked: 3,
      updated: 3,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 3,
        updated: 3,
        failed: [],
        deferred: 0,
      },
    });
  });

  it("defers unstarted provider candidates when the wall budget is exhausted", async () => {
    const now = new Date("2026-12-31T00:00:00.000Z");
    mockRefreshCandidates([], [{ id: "m1", themoviedbId: 1 }]);
    const getMovieDetails = vi.fn();
    const getMovieWatchProviders = vi.fn();
    const gateway = {
      getMovieDetails,
      getMovieWatchProviders,
    } as unknown as TmdbGateway;

    await expect(
      refreshMoviesBatch(1, {
        gateway,
        now: () => now,
        budgetMs: 0,
        log: () => {},
      }),
    ).resolves.toEqual({
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 0,
        updated: 0,
        failed: [],
        deferred: 1,
      },
    });
    expect(getMovieWatchProviders).not.toHaveBeenCalled();
    expect(getMovieDetails).not.toHaveBeenCalled();
    expect(prisma.movie.update).not.toHaveBeenCalled();
  });

  it("rotates provider fetch failures and save_failed rows across repeated batches", async () => {
    const base = new Date("2026-12-31T00:00:00.000Z").getTime();
    let currentTime = base;
    const now = () => new Date(currentTime);
    const store = new Map(
      [1, 2, 3].map((n) => [
        `m${n}`,
        {
          id: `m${n}`,
          themoviedbId: n,
          watchProvidersFetchedAt: null as Date | null,
          watchProvidersRefreshAttemptedAt: null as Date | null,
          watchProvidersRegion: null as string | null,
          watchProvidersJson: null as unknown,
          saveFailedOnce: false,
        },
      ]),
    );
    prisma.movie.findMany.mockImplementation(
      async (args: {
        take: number;
        where?: { OR?: Array<Record<string, unknown>> };
      }) => {
        if (
          !args.where?.OR?.some(
            (clause) => "watchProvidersRegion" in clause,
          )
        ) {
          return [];
        }
        const cutoff = currentTime - 7 * 24 * 60 * 60 * 1000;
        return [...store.values()]
          .filter(
            (row) =>
              row.watchProvidersFetchedAt === null ||
              row.watchProvidersRegion !== "US" ||
              row.watchProvidersFetchedAt.getTime() < cutoff,
          )
          .sort((a, b) => {
            const aAttempt =
              a.watchProvidersRefreshAttemptedAt?.getTime() ?? -Infinity;
            const bAttempt =
              b.watchProvidersRefreshAttemptedAt?.getTime() ?? -Infinity;
            if (aAttempt !== bAttempt) return aAttempt - bAttempt;
            const aFetched =
              a.watchProvidersFetchedAt?.getTime() ?? -Infinity;
            const bFetched =
              b.watchProvidersFetchedAt?.getTime() ?? -Infinity;
            if (aFetched !== bFetched) return aFetched - bFetched;
            return a.id.localeCompare(b.id);
          })
          .slice(0, args.take)
          .map(({ id, themoviedbId }) => ({ id, themoviedbId }));
      },
    );
    prisma.movie.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const row = store.get(where.id);
        if (!row) throw new Error("missing row");
        if (
          Object.keys(data).length === 1 &&
          "watchProvidersRefreshAttemptedAt" in data
        ) {
          row.watchProvidersRefreshAttemptedAt =
            data.watchProvidersRefreshAttemptedAt as Date;
          return row;
        }
        if (where.id === "m2" && !row.saveFailedOnce) {
          row.saveFailedOnce = true;
          throw new Error("provider save failed");
        }
        Object.assign(row, data);
        row.saveFailedOnce = false;
        return row;
      },
    );
    const getMovieWatchProviders = vi.fn(async (tmdbId: number) => {
      if (tmdbId === 1) {
        throw new TmdbGatewayError("unavailable", "down");
      }
      return {
        region: "US",
        link: null,
        groups: [
          {
            category: "stream" as const,
            providers: [
              {
                id: 8,
                name: "Netflix",
                logoPath: "/n.jpg",
                displayPriority: 1,
              },
            ],
          },
        ],
      };
    });
    const getMovieDetails = vi.fn();
    const gateway = {
      getMovieDetails,
      getMovieWatchProviders,
    } as unknown as TmdbGateway;

    const results = [];
    for (let index = 0; index < 4; index += 1) {
      currentTime = base + index * 1000;
      results.push(
        await refreshMoviesBatch(1, {
          gateway,
          now,
          log: () => {},
        }),
      );
    }

    expect(getMovieWatchProviders.mock.calls.map(([id]) => id)).toEqual([
      1, 2, 3, 1,
    ]);
    expect(getMovieDetails).not.toHaveBeenCalled();
    expect(results.map((result) => result.watchProviders)).toEqual([
      {
        checked: 1,
        updated: 0,
        failed: [{ tmdbId: 1, reason: "unavailable" }],
        deferred: 0,
      },
      {
        checked: 1,
        updated: 0,
        failed: [{ tmdbId: 2, reason: "save_failed" }],
        deferred: 0,
      },
      {
        checked: 1,
        updated: 1,
        failed: [],
        deferred: 0,
      },
      {
        checked: 1,
        updated: 0,
        failed: [{ tmdbId: 1, reason: "unavailable" }],
        deferred: 0,
      },
    ]);
    expect(store.get("m1")?.watchProvidersFetchedAt).toBeNull();
    expect(store.get("m1")?.watchProvidersRefreshAttemptedAt).toEqual(
      new Date(base + 3000),
    );
    expect(store.get("m2")?.watchProvidersFetchedAt).toBeNull();
    expect(store.get("m2")?.watchProvidersRefreshAttemptedAt).toEqual(
      new Date(base + 1000),
    );
    expect(store.get("m3")?.watchProvidersFetchedAt).toEqual(
      new Date(base + 2000),
    );
    expect(store.get("m3")?.watchProvidersJson).toMatchObject({
      groups: [{ category: "stream" }],
    });
  });

});
