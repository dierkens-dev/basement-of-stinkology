import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildWatchListResponse,
  watchListUserSelect,
} from "../../src/features/watch-lists/watch-list-response";

type Handler = () => Promise<unknown>;

const prisma = vi.hoisted(() => ({
  activeEvent: { findFirst: vi.fn() },
  userWatchListMovie: { findMany: vi.fn() },
}));

describe("watch-list PII projection", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("~/services/prisma.server", () => ({ prisma }));
    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exports only the narrow contributor user select keys", () => {
    expect(Object.keys(watchListUserSelect).sort()).toEqual([
      "avatar",
      "id",
      "name",
      "nickname",
    ]);
    for (const value of Object.values(watchListUserSelect)) {
      expect(value).toBe(true);
    }
  });

  it("builds the response without adding email", () => {
    const rows = [
      {
        movieId: "movie-1",
        user: { id: "user-1", avatar: null, nickname: "Nick", name: null },
        movie: { id: "movie-1", voteAverage: 8 },
      },
    ];

    const result = buildWatchListResponse(true, rows);
    expect(result).toEqual({
      hasActiveEvent: true,
      results: {
        "movie-1": {
          movieId: "movie-1",
          movie: { id: "movie-1", voteAverage: 8 },
          users: [{ id: "user-1", avatar: null, nickname: "Nick", name: null }],
        },
      },
    });
  });

  it("passes the narrow user select to Prisma and returns the empty active shape", async () => {
    const handler = (await import("~/server/api/watch-lists/movies.get"))
      .default as unknown as Handler;
    prisma.activeEvent.findFirst.mockResolvedValue({ eventId: "event-1" });
    prisma.userWatchListMovie.findMany.mockResolvedValue([]);

    await expect(handler()).resolves.toEqual({
      results: {},
      hasActiveEvent: true,
    });
    expect(prisma.activeEvent.findFirst).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { eventId: true },
    });
    expect(prisma.userWatchListMovie.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventId: "event-1" },
        select: expect.objectContaining({
          user: { select: watchListUserSelect },
        }),
      }),
    );
    const selectArg = prisma.userWatchListMovie.findMany.mock.calls[0]?.[0]
      ?.select as Record<string, unknown> | undefined;
    expect(selectArg?.user).not.toBe(true);
  });

  it("does not query contributors when no active event exists", async () => {
    const handler = (await import("~/server/api/watch-lists/movies.get"))
      .default as unknown as Handler;
    prisma.activeEvent.findFirst.mockResolvedValue(null);

    await expect(handler()).resolves.toEqual({
      results: {},
      hasActiveEvent: false,
    });
    expect(prisma.userWatchListMovie.findMany).not.toHaveBeenCalled();
  });
});
