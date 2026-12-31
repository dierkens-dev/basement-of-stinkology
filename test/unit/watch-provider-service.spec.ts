import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TmdbGatewayError } from "~/server/lib/tmdb.server";
import {
  ensureMovieWatchProviders,
  getWatchProviderRefreshCandidates,
  isWatchProvidersDue,
  processWatchProviderCandidate,
  refreshMovieWatchProviders,
  WATCH_PROVIDERS_REGION,
  WATCH_PROVIDERS_TTL_MS,
} from "~/server/utils/watch-providers.server";

const prisma = vi.hoisted(() => ({
  movie: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("~/services/prisma.server", () => ({ prisma }));

const now = new Date("2026-12-31T00:00:00.000Z");

const providers = {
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

function makeGateway(
  implementation: (
    tmdbId: number,
    region: string,
    options?: { timeoutMs?: number; retries?: number },
  ) => Promise<typeof providers> = async () => providers,
) {
  const getMovieWatchProviders = vi.fn(implementation);
  return {
    gateway: { getMovieWatchProviders },
    getMovieWatchProviders,
  };
}

describe("watch provider due and cache selection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is due when never fetched, region mismatches, or fetchedAt is older than the 7-day cutoff", () => {
    expect(WATCH_PROVIDERS_REGION).toBe("US");
    expect(WATCH_PROVIDERS_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(
      isWatchProvidersDue(
        { watchProvidersRegion: null, watchProvidersFetchedAt: null },
        now,
      ),
    ).toBe(true);
    expect(
      isWatchProvidersDue(
        {
          watchProvidersRegion: "GB",
          watchProvidersFetchedAt: new Date(now.getTime() - 1),
        },
        now,
      ),
    ).toBe(true);
    const exactCutoff = new Date(now.getTime() - WATCH_PROVIDERS_TTL_MS);
    expect(
      isWatchProvidersDue(
        { watchProvidersRegion: "US", watchProvidersFetchedAt: exactCutoff },
        now,
      ),
    ).toBe(false);
    expect(
      isWatchProvidersDue(
        {
          watchProvidersRegion: "US",
          watchProvidersFetchedAt: new Date(exactCutoff.getTime() - 1),
        },
        now,
      ),
    ).toBe(true);
  });

  it("selects candidates with explicit null region and rotation ordering", async () => {
    prisma.movie.findMany.mockResolvedValue([]);
    const cutoff = new Date(now.getTime() - WATCH_PROVIDERS_TTL_MS);

    await getWatchProviderRefreshCandidates(20, now);

    expect(prisma.movie.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { watchProvidersFetchedAt: null },
          { watchProvidersRegion: null },
          { watchProvidersRegion: { not: "US" } },
          { watchProvidersFetchedAt: { lt: cutoff } },
        ],
      },
      orderBy: [
        { watchProvidersRefreshAttemptedAt: { sort: "asc", nulls: "first" } },
        { watchProvidersFetchedAt: { sort: "asc", nulls: "first" } },
        { id: "asc" },
      ],
      take: 20,
      select: { id: true, themoviedbId: true },
    });
  });
});

describe("watch provider refresh service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.movie.update.mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores sanitized provider cache and timestamps on success", async () => {
    const { gateway, getMovieWatchProviders } = makeGateway();

    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        { gateway, now: () => now, log: () => {} },
      ),
    ).resolves.toEqual({ status: "updated" });
    expect(getMovieWatchProviders).toHaveBeenCalledWith(42, "US", undefined);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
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
  });

  it("records success and failure timestamps at fetch completion rather than request start", async () => {
    const start = new Date("2026-12-31T00:00:00.000Z");
    const completion = new Date("2026-12-31T00:00:07.000Z");
    let current = start;
    const getMovieWatchProviders = vi.fn(async () => {
      current = completion;
      return providers;
    });
    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        {
          gateway: { getMovieWatchProviders },
          now: () => current,
          log: () => {},
        },
      ),
    ).resolves.toEqual({ status: "updated" });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: expect.objectContaining({
        watchProvidersFetchedAt: completion,
        watchProvidersRefreshAttemptedAt: completion,
      }),
    });

    prisma.movie.update.mockClear();
    let failureCurrent = start;
    const failingGateway = makeGateway(async () => {
      failureCurrent = completion;
      throw new TmdbGatewayError("unavailable", "down");
    });
    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        {
          gateway: failingGateway.gateway,
          now: () => failureCurrent,
          log: () => {},
        },
      ),
    ).resolves.toEqual({ status: "failed", reason: "unavailable" });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { watchProvidersRefreshAttemptedAt: completion },
    });

    prisma.movie.update.mockClear();
    let saveFailStart = start;
    const saveFailCompletion = new Date("2026-12-31T00:00:09.000Z");
    const saveFailGateway = makeGateway(async () => {
      saveFailStart = new Date("2026-12-31T00:00:06.000Z");
      return providers;
    });
    let saveClock = () => saveFailStart;
    prisma.movie.update
      .mockImplementationOnce(async () => {
        saveClock = () => saveFailCompletion;
        throw new Error("db write failed");
      })
      .mockResolvedValueOnce({});
    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        {
          gateway: saveFailGateway.gateway,
          now: () => saveClock(),
          log: () => {},
        },
      ),
    ).resolves.toEqual({ status: "failed", reason: "save_failed" });
    expect(prisma.movie.update).toHaveBeenNthCalledWith(2, {
      where: { id: "m1" },
      data: { watchProvidersRefreshAttemptedAt: saveFailCompletion },
    });
  });

  it("uses ensure's clock snapshot only for due checks and refresh completion clock for writes", async () => {
    const dueNow = new Date("2026-12-31T00:00:00.000Z");
    const completion = new Date("2026-12-31T00:00:06.000Z");
    const dueMovie = {
      id: "m1",
      themoviedbId: 42,
      watchProvidersRegion: null,
      watchProvidersFetchedAt: null,
    };
    prisma.movie.findUnique.mockResolvedValue(dueMovie);
    let call = 0;
    const now = vi.fn(() => {
      call += 1;
      return call === 1 ? dueNow : completion;
    });
    const { gateway } = makeGateway();
    await expect(
      ensureMovieWatchProviders(dueMovie, {
        gateway,
        now,
        log: () => {},
      }),
    ).resolves.toEqual({ status: "updated" });
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: expect.objectContaining({
        watchProvidersFetchedAt: completion,
        watchProvidersRefreshAttemptedAt: completion,
      }),
    });
  });

  it("records ensure cache update rejection as save_failed without throwing", async () => {
    const dueMovie = {
      id: "m1",
      themoviedbId: 42,
      watchProvidersRegion: null,
      watchProvidersFetchedAt: null,
    };
    prisma.movie.findUnique.mockResolvedValue(dueMovie);
    prisma.movie.update
      .mockRejectedValueOnce(new Error("db write failed"))
      .mockResolvedValueOnce({});
    const { gateway } = makeGateway();

    await expect(
      ensureMovieWatchProviders(dueMovie, {
        gateway,
        now: () => now,
        log: () => {},
      }),
    ).resolves.toEqual({ status: "failed", reason: "save_failed" });
    expect(prisma.movie.update).toHaveBeenCalledTimes(2);
    expect(prisma.movie.update).toHaveBeenNthCalledWith(2, {
      where: { id: "m1" },
      data: { watchProvidersRefreshAttemptedAt: now },
    });
  });

  it("records fetch failures with attemptedAt only and preserves cached data", async () => {
    const { gateway } = makeGateway(async () => {
      throw new TmdbGatewayError("unavailable", "secret upstream body token");
    });
    const log = vi.fn();

    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        { gateway, now: () => now, log },
      ),
    ).resolves.toEqual({ status: "failed", reason: "unavailable" });
    expect(prisma.movie.update).toHaveBeenCalledTimes(1);
    expect(prisma.movie.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { watchProvidersRefreshAttemptedAt: now },
    });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "fetchWatchProviders",
        movieId: "m1",
        tmdbId: 42,
        errorKind: "unavailable",
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });

  it("records save failures and best-effort attemptedAt without throwing", async () => {
    const { gateway } = makeGateway();
    const log = vi.fn();
    prisma.movie.update
      .mockRejectedValueOnce(new Error("db write failed"))
      .mockResolvedValueOnce({});

    await expect(
      refreshMovieWatchProviders(
        { id: "m1", themoviedbId: 42 },
        { gateway, now: () => now, log },
      ),
    ).resolves.toEqual({ status: "failed", reason: "save_failed" });
    expect(prisma.movie.update).toHaveBeenCalledTimes(2);
    expect(prisma.movie.update).toHaveBeenNthCalledWith(1, {
      where: { id: "m1" },
      data: expect.objectContaining({
        watchProvidersJson: expect.any(Object),
        watchProvidersRegion: "US",
        watchProvidersFetchedAt: now,
        watchProvidersRefreshAttemptedAt: now,
      }),
    });
    expect(prisma.movie.update).toHaveBeenNthCalledWith(2, {
      where: { id: "m1" },
      data: { watchProvidersRefreshAttemptedAt: now },
    });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "saveWatchProvidersResult",
        movieId: "m1",
        tmdbId: 42,
        errorKind: "Error",
      }),
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain("db write failed");
  });

  it("skips fresh cache and uses a bounded single attempt when ensure is due", async () => {
    const freshMovie = {
      id: "m1",
      themoviedbId: 42,
      watchProvidersRegion: "US",
      watchProvidersFetchedAt: now,
    };
    prisma.movie.findUnique.mockResolvedValue(freshMovie);
    const first = makeGateway();
    await expect(
      ensureMovieWatchProviders(freshMovie, {
        gateway: first.gateway,
        now: () => now,
      }),
    ).resolves.toEqual({ status: "skipped" });
    expect(first.getMovieWatchProviders).not.toHaveBeenCalled();
    expect(prisma.movie.findUnique).toHaveBeenCalledWith({
      where: { id: "m1" },
      select: {
        id: true,
        themoviedbId: true,
        watchProvidersRegion: true,
        watchProvidersFetchedAt: true,
      },
    });

    const dueMovie = {
      id: "m1",
      themoviedbId: 42,
      watchProvidersRegion: null,
      watchProvidersFetchedAt: null,
    };
    prisma.movie.findUnique.mockResolvedValue(dueMovie);
    const second = makeGateway();
    await expect(
      ensureMovieWatchProviders(dueMovie, {
        gateway: second.gateway,
        now: () => now,
      }),
    ).resolves.toEqual({ status: "updated" });
    expect(second.getMovieWatchProviders).toHaveBeenCalledWith(42, "US", {
      timeoutMs: 5000,
      retries: 0,
    });
  });

  it("never throws when provider lookup or cache persistence fails during ensure", async () => {
    const dueMovie = {
      id: "m1",
      themoviedbId: 42,
      watchProvidersRegion: null,
      watchProvidersFetchedAt: null,
    };
    prisma.movie.findUnique.mockRejectedValueOnce(new Error("db down"));
    await expect(
      ensureMovieWatchProviders(dueMovie, { now: () => now }),
    ).resolves.toEqual({ status: "failed", reason: "unavailable" });

    prisma.movie.findUnique.mockResolvedValueOnce(dueMovie);
    const { gateway } = makeGateway(async () => {
      throw new TmdbGatewayError("invalid_response", "bad payload");
    });
    await expect(
      ensureMovieWatchProviders(dueMovie, {
        gateway,
        now: () => now,
        log: () => {},
      }),
    ).resolves.toEqual({ status: "failed", reason: "invalid_response" });
  });

  it("processes candidates with deadline deferral, failure outcomes, and success outcomes", async () => {
    const candidate = { id: "m1", themoviedbId: 42 };
    const { gateway } = makeGateway();

    await expect(
      processWatchProviderCandidate(candidate, {
        gateway,
        now: () => now,
        deadline: now.getTime(),
      }),
    ).resolves.toEqual({ status: "deferred" });
    expect(gateway.getMovieWatchProviders).not.toHaveBeenCalled();

    const failureGateway = makeGateway(async () => {
      throw new TmdbGatewayError("invalid_response", "bad");
    });
    await expect(
      processWatchProviderCandidate(candidate, {
        gateway: failureGateway.gateway,
        now: () => now,
        log: () => {},
      }),
    ).resolves.toEqual({
      status: "failed",
      failure: { tmdbId: 42, reason: "invalid_response" },
    });

    await expect(
      processWatchProviderCandidate(candidate, {
        gateway,
        now: () => now,
      }),
    ).resolves.toEqual({ status: "updated" });
  });
});
