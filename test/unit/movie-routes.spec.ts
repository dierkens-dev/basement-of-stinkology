import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  movieSummarySelect,
  movieSummaryWithCountSelect,
  toMovieSummary,
} from "~/features/movies";

const prisma = vi.hoisted(() => ({
  activeEvent: { findFirst: vi.fn() },
  event: { findFirst: vi.fn() },
  movie: { findUnique: vi.fn() },
  userWatchListMovie: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findFirstOrThrow: vi.fn(),
    findMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  movieViewing: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findFirstOrThrow: vi.fn(),
  },
}));
const ensureMovie = vi.hoisted(() => vi.fn());
const ensureMovieWatchProviders = vi.hoisted(() => vi.fn());
const refreshMoviesBatch = vi.hoisted(() => vi.fn());
const tmdb = vi.hoisted(() => ({
  searchMovies: vi.fn(),
  getMovieWatchProviders: vi.fn(),
}));

class FakeTmdbGatewayError extends Error {
  constructor(public readonly kind: string) {
    super(kind);
  }
}

vi.mock("~/services/prisma.server", () => ({ prisma }));
vi.mock("~/server/utils/movie-catalog.server", () => ({
  ensureMovie,
  refreshMoviesBatch,
  MOVIE_REFRESH_DEFAULT_LIMIT: 20,
}));
vi.mock("~/server/lib/tmdb.server", () => ({
  tmdbGateway: tmdb,
  TmdbGatewayError: FakeTmdbGatewayError,
}));
vi.mock("~/server/utils/watch-providers.server", () => ({
  ensureMovieWatchProviders,
  WATCH_PROVIDERS_REGION: "US",
}));

const readBody = vi.fn();
const getQuery = vi.fn();
const setHeader = vi.fn();
const getRouterParam = vi.fn();

type Handler = (event?: unknown) => Promise<unknown>;

async function loadHandler(path: string): Promise<Handler> {
  const module = await import(path);
  return module.default as unknown as Handler;
}

const summaryRow = {
  id: "movie-1",
  themoviedbId: 42,
  title: "Heat",
  overview: "Bank robbers and a detective.",
  tagline: "Crime is a full-time job.",
  releaseDate: "1995-12-15",
  runtime: 170,
  posterPath: "/poster.jpg",
  backdropPath: "/backdrop.jpg",
  voteAverage: 7.8,
  genres: ["Crime", "Drama"],
  createdAt: new Date("2026-12-31T00:00:00.000Z"),
  updatedAt: new Date("2026-12-31T01:00:00.000Z"),
};

const mappedSummary = toMovieSummary(summaryRow);

function expectNoRawMovieFields(value: unknown) {
  expect(value).not.toHaveProperty("moviedbJson");
  expect(value).not.toHaveProperty("posterPath");
  expect(value).not.toHaveProperty("backdropPath");
  expect(value).not.toHaveProperty("detailsFetchedAt");
  expect(value).not.toHaveProperty("detailsRefreshAttemptedAt");
  expect(value).not.toHaveProperty("watchProvidersJson");
  expect(value).not.toHaveProperty("watchProvidersRegion");
  expect(value).not.toHaveProperty("watchProvidersFetchedAt");
  expect(value).not.toHaveProperty("watchProvidersRefreshAttemptedAt");
}

describe("movie API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tmdb.searchMovies.mockReset();
    tmdb.getMovieWatchProviders.mockReset();
    ensureMovie.mockReset();
    ensureMovieWatchProviders.mockReset();
    ensureMovieWatchProviders.mockResolvedValue({ status: "skipped" });
    refreshMoviesBatch.mockReset();
    readBody.mockReset();
    getQuery.mockReset();
    setHeader.mockReset();
    getRouterParam.mockReset();
    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal(
      "defineValidatedEventHandler",
      (
        schema: { safeParse: (value: unknown) => { success: boolean } },
        handler: Handler,
      ) =>
        async (event: unknown) => {
          const body = await readBody(event);
          if (!schema.safeParse(body).success) {
            throw Object.assign(new Error("Bad Request"), {
              statusCode: 400,
              statusMessage: "Bad Request",
            });
          }
          return handler(event);
        },
    );
    vi.stubGlobal(
      "createError",
      (input: {
        statusCode?: number;
        status?: number;
        statusMessage?: string;
      }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), {
          statusCode: input.statusCode ?? input.status,
          statusMessage: input.statusMessage,
        }),
    );
    vi.stubGlobal("readBody", readBody);
    vi.stubGlobal("getQuery", getQuery);
    vi.stubGlobal("setHeader", setHeader);
    vi.stubGlobal("getRouterParam", getRouterParam);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("search route returns app DTO and maps bad input/upstream failures", async () => {
    const handler = await loadHandler("~/server/api/movies/search.get");
    getQuery.mockReturnValue({ search: "matrix" });
    tmdb.searchMovies.mockResolvedValue([
      {
        tmdbId: 603,
        title: "The Matrix",
        overview: "Neo",
        releaseDate: "1999-03-31",
        poster: "https://image.tmdb.org/t/p/w185/m.jpg",
      },
    ]);

    const event = {};
    await expect(handler(event)).resolves.toEqual({
      results: [
        {
          tmdbId: 603,
          title: "The Matrix",
          overview: "Neo",
          releaseDate: "1999-03-31",
          poster: "https://image.tmdb.org/t/p/w185/m.jpg",
        },
      ],
    });
    expect(setHeader).toHaveBeenCalledWith(
      expect.anything(),
      "Cache-Control",
      "max-age=60",
    );

    getQuery.mockReturnValue({ search: 123 });
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 400 });
    expect(tmdb.searchMovies).toHaveBeenCalledTimes(1);

    getQuery.mockReturnValue({ search: "matrix" });
    tmdb.searchMovies.mockRejectedValue(
      new FakeTmdbGatewayError("unavailable"),
    );
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: "Movie search unavailable",
    });
  });

  it("watch-list post checks active event first, validates id, and maps DTO", async () => {
    const handler = await loadHandler("~/server/api/users/me/watch-list.post");
    const event = { context: { user: { id: "user-1" } } };
    readBody.mockResolvedValue({ moviedbId: 1 });
    prisma.activeEvent.findFirst.mockResolvedValue(null);
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 500,
      statusMessage: "Internal Server Error",
    });
    expect(ensureMovie).not.toHaveBeenCalled();

    for (const moviedbId of [0, -1, 1.5]) {
      readBody.mockResolvedValue({ moviedbId });
      await expect(handler(event)).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(ensureMovie).not.toHaveBeenCalled();

    readBody.mockResolvedValue({ moviedbId: 42 });
    prisma.activeEvent.findFirst.mockResolvedValue({ eventId: "event-1" });
    const ensuredMovie = { id: "movie-1", themoviedbId: 42 };
    ensureMovie.mockResolvedValue(ensuredMovie);
    prisma.userWatchListMovie.findFirst.mockResolvedValue(null);
    prisma.userWatchListMovie.create.mockResolvedValue({
      movie: summaryRow,
    });

    const result = (await handler(event)) as {
      result: { movie: typeof mappedSummary };
    };
    expect(ensureMovie).toHaveBeenCalledWith(42);
    expect(ensureMovieWatchProviders).toHaveBeenCalledWith(ensuredMovie);
    expect(result.result.movie).toEqual(mappedSummary);
    expectNoRawMovieFields(result.result.movie);
    expect(prisma.userWatchListMovie.create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: { movie: { select: movieSummarySelect } },
      }),
    );

    ensureMovie.mockClear();
    ensureMovieWatchProviders.mockClear();
    ensureMovieWatchProviders.mockResolvedValue({
      status: "failed",
      reason: "unavailable",
    });
    prisma.userWatchListMovie.findFirst.mockResolvedValue({
      id: "existing-watch",
    });
    prisma.userWatchListMovie.findUniqueOrThrow.mockResolvedValue({
      movie: summaryRow,
    });
    const existingResult = (await handler(event)) as {
      result: { movie: typeof mappedSummary };
    };
    expect(ensureMovie).toHaveBeenCalledWith(42);
    expect(ensureMovieWatchProviders).toHaveBeenCalledWith(ensuredMovie);
    expect(existingResult.result.movie).toEqual(mappedSummary);
    expectNoRawMovieFields(existingResult.result.movie);
    expect(
      prisma.userWatchListMovie.findUniqueOrThrow,
    ).toHaveBeenLastCalledWith({
      where: { id: "existing-watch" },
      select: { movie: { select: movieSummarySelect } },
    });
  });

  it("movie log checks event/lock before ensureMovie and maps DTO", async () => {
    const handler = await loadHandler("~/server/api/movies/log.post");
    for (const moviedbId of [0, -1, 1.5]) {
      readBody.mockResolvedValue({ moviedbId, eventSlug: "stinkfest" });
      await expect(handler()).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(ensureMovie).not.toHaveBeenCalled();
    expect(prisma.event.findFirst).not.toHaveBeenCalled();

    readBody.mockResolvedValue({ moviedbId: 42, eventSlug: "stinkfest" });

    prisma.event.findFirst.mockResolvedValue(null);
    await expect(handler()).rejects.toMatchObject({ statusCode: 400 });
    expect(ensureMovie).not.toHaveBeenCalled();

    prisma.event.findFirst.mockResolvedValue({ id: "event-1", isLocked: true });
    await expect(handler()).rejects.toMatchObject({ statusCode: 403 });
    expect(ensureMovie).not.toHaveBeenCalled();

    prisma.event.findFirst.mockResolvedValue({
      id: "event-1",
      isLocked: false,
    });
    const ensuredMovie = { id: "movie-1", themoviedbId: 42 };
    ensureMovie.mockResolvedValue(ensuredMovie);
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    ensureMovieWatchProviders.mockResolvedValue({
      status: "failed",
      reason: "unavailable",
    });
    const viewingTime = new Date("2026-12-31T02:00:00.000Z");
    prisma.movieViewing.create.mockResolvedValue({
      viewingTime,
      movie: summaryRow,
    });

    const result = (await handler()) as {
      result: { viewingTime: Date; movie: typeof mappedSummary };
    };
    expect(ensureMovie).toHaveBeenCalledWith(42);
    expect(ensureMovieWatchProviders).toHaveBeenCalledWith(ensuredMovie);
    expect(result.result.viewingTime).toBe(viewingTime);
    expect(result.result.movie).toEqual(mappedSummary);
    expectNoRawMovieFields(result.result.movie);
    expect(prisma.movieViewing.create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          viewingTime: true,
          movie: { select: movieSummarySelect },
        },
      }),
    );
  });

  it("movie log rejects duplicate event/movie viewing with 409 before provider lookup or create", async () => {
    const handler = await loadHandler("~/server/api/movies/log.post");
    readBody.mockResolvedValue({ moviedbId: 42, eventSlug: "stinkfest" });
    prisma.event.findFirst.mockResolvedValue({
      id: "event-1",
      isLocked: false,
    });
    const ensuredMovie = { id: "movie-1", themoviedbId: 42 };
    ensureMovie.mockResolvedValue(ensuredMovie);
    prisma.movieViewing.findFirst.mockResolvedValue({ id: "viewing-1" });

    await expect(handler()).rejects.toMatchObject({
      statusCode: 409,
      statusMessage: "Conflict",
    });
    expect(prisma.movieViewing.findFirst).toHaveBeenCalledWith({
      where: { eventId: "event-1", movieId: "movie-1" },
      select: { id: true },
    });
    expect(ensureMovieWatchProviders).not.toHaveBeenCalled();
    expect(prisma.movieViewing.create).not.toHaveBeenCalled();
  });

  it("watch-list create waits for provider lookup and preserves success on provider failure", async () => {
    const handler = await loadHandler("~/server/api/users/me/watch-list.post");
    const event = { context: { user: { id: "user-1" } } };
    readBody.mockResolvedValue({ moviedbId: 42 });
    prisma.activeEvent.findFirst.mockResolvedValue({ eventId: "event-1" });
    const ensuredMovie = { id: "movie-1", themoviedbId: 42 };
    ensureMovie.mockResolvedValue(ensuredMovie);
    prisma.userWatchListMovie.findFirst.mockResolvedValue(null);
    let resolveProviders!: (value: unknown) => void;
    ensureMovieWatchProviders.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveProviders = resolve;
      }),
    );
    prisma.userWatchListMovie.create.mockResolvedValue({ movie: summaryRow });

    const pending = handler(event);
    await vi.waitFor(() => {
      expect(ensureMovieWatchProviders).toHaveBeenCalledWith(ensuredMovie);
    });
    expect(prisma.userWatchListMovie.create).not.toHaveBeenCalled();
    resolveProviders({ status: "failed", reason: "unavailable" });

    const result = (await pending) as {
      result: { movie: typeof mappedSummary };
    };
    expect(prisma.userWatchListMovie.create).toHaveBeenCalledTimes(1);
    expect(result.result.movie).toEqual(mappedSummary);
  });

  it("movie log waits for provider lookup and preserves success on provider failure", async () => {
    const handler = await loadHandler("~/server/api/movies/log.post");
    readBody.mockResolvedValue({ moviedbId: 42, eventSlug: "stinkfest" });
    prisma.event.findFirst.mockResolvedValue({
      id: "event-1",
      isLocked: false,
    });
    const ensuredMovie = { id: "movie-1", themoviedbId: 42 };
    ensureMovie.mockResolvedValue(ensuredMovie);
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    const viewingTime = new Date("2026-12-31T02:00:00.000Z");
    prisma.movieViewing.create.mockResolvedValue({
      viewingTime,
      movie: summaryRow,
    });
    let resolveProviders!: (value: unknown) => void;
    ensureMovieWatchProviders.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveProviders = resolve;
      }),
    );

    const pending = handler();
    await vi.waitFor(() => {
      expect(ensureMovieWatchProviders).toHaveBeenCalledWith(ensuredMovie);
    });
    expect(prisma.movieViewing.create).not.toHaveBeenCalled();
    resolveProviders({ status: "failed", reason: "unavailable" });

    const result = (await pending) as {
      result: { viewingTime: Date; movie: typeof mappedSummary };
    };
    expect(prisma.movieViewing.create).toHaveBeenCalledTimes(1);
    expect(result.result.viewingTime).toBe(viewingTime);
    expect(result.result.movie).toEqual(mappedSummary);
  });

  it("watch-list read routes map summaries and select no raw fields", async () => {
    const event = { context: { user: { id: "user-1" } } };
    prisma.activeEvent.findFirst.mockResolvedValue({ eventId: "event-1" });
    prisma.userWatchListMovie.findMany.mockResolvedValue([
      { id: "watch-1", movie: summaryRow },
    ]);
    const handler = await loadHandler("~/server/api/users/me/watch-list.get");
    const result = (await handler(event)) as Array<{
      id: string;
      movie: typeof mappedSummary;
    }>;
    expect(result).toEqual([{ id: "watch-1", movie: mappedSummary }]);
    expectNoRawMovieFields(result[0]?.movie);
    const select = prisma.userWatchListMovie.findMany.mock.calls[0]?.[0]
      .select as { movie: { select: Record<string, unknown> } };
    expect(select.movie.select).toEqual(movieSummarySelect);
    expect(select.movie.select).not.toHaveProperty("moviedbJson");

    const defaultHandler = await loadHandler(
      "~/server/api/users/me/watch-list/default.get",
    );
    expect(await defaultHandler(event)).toEqual([
      { id: "watch-1", movie: mappedSummary },
    ]);
    const defaultSelect = prisma.userWatchListMovie.findMany.mock.calls.at(
      -1,
    )?.[0].select as { movie: { select: Record<string, unknown> } };
    expect(defaultSelect.movie.select).toEqual(movieSummarySelect);

    getRouterParam.mockReturnValue("watch-1");
    prisma.userWatchListMovie.findFirstOrThrow.mockResolvedValue({
      id: "watch-1",
      movie: summaryRow,
    });
    const idHandler = await loadHandler(
      "~/server/api/users/me/watch-list/movies/[id].get",
    );
    expect(await idHandler(event)).toEqual({
      id: "watch-1",
      movie: mappedSummary,
    });
    const idSelect = prisma.userWatchListMovie.findFirstOrThrow.mock.calls.at(
      -1,
    )?.[0].select as { movie: { select: Record<string, unknown> } };
    expect(idSelect.movie.select).toEqual(movieSummarySelect);

    const mappedSummaryWithCount = {
      ...mappedSummary,
      _count: { movieViewing: 0, watchListMovies: 1 },
      watchProviders: {
        status: "unknown",
        region: "US",
        link: null,
        groups: [],
      },
    };
    prisma.userWatchListMovie.findMany.mockResolvedValue([
      {
        movie: {
          ...summaryRow,
          _count: { movieViewing: 0, watchListMovies: 1 },
        },
        movieId: "movie-1",
        user: { id: "user-1" },
      },
    ]);
    const watchListsHandler = await loadHandler(
      "~/server/api/watch-lists/movies.get",
    );
    const watchListsResult = (await watchListsHandler()) as {
      results: Record<
        string,
        {
          movie: typeof mappedSummaryWithCount;
          movieId: string;
          users: unknown[];
        }
      >;
    };
    expect(watchListsResult.results["movie-1"]?.movie).toEqual(
      mappedSummaryWithCount,
    );
    expectNoRawMovieFields(watchListsResult.results["movie-1"]?.movie);
    const watchListsSelect = prisma.userWatchListMovie.findMany.mock.calls.at(
      -1,
    )?.[0].select as { movie: { select: Record<string, unknown> } };
    expect(watchListsSelect.movie.select).toEqual(movieSummaryWithCountSelect);
    expect(ensureMovieWatchProviders).not.toHaveBeenCalled();
    expect(tmdb.getMovieWatchProviders).not.toHaveBeenCalled();
  });

  it("watch-lists endpoint maps provider DTO with w92 logos and hides internal columns", async () => {
    prisma.activeEvent.findFirst.mockResolvedValue({ eventId: "event-1" });
    prisma.userWatchListMovie.findMany.mockResolvedValue([
      {
        movie: {
          ...summaryRow,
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
          watchProvidersFetchedAt: new Date("2026-12-31T02:00:00.000Z"),
          _count: { movieViewing: 0, watchListMovies: 1 },
        },
        movieId: "movie-1",
        user: { id: "user-1" },
      },
    ]);
    const handler = await loadHandler("~/server/api/watch-lists/movies.get");
    const result = (await handler()) as {
      results: Record<
        string,
        { movie: { watchProviders: Record<string, unknown> } }
      >;
    };
    expect(result.results["movie-1"]?.movie.watchProviders).toEqual({
      status: "available",
      region: "US",
      link: "https://www.justwatch.com/us/movie/heat",
      groups: [
        {
          category: "stream",
          providers: [
            {
              id: 8,
              name: "Netflix",
              logo: "https://image.tmdb.org/t/p/w92/n.jpg",
              displayPriority: 1,
            },
          ],
        },
      ],
    });
    expectNoRawMovieFields(result.results["movie-1"]?.movie);
  });

  it("admin refresh route validates limit and delegates to the catalog service", async () => {
    const handler = await loadHandler("~/server/api/admin/movies/refresh.post");
    const zeroResult = {
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 0,
        updated: 0,
        failed: [],
        deferred: 0,
      },
    };
    refreshMoviesBatch.mockResolvedValue(zeroResult);

    readBody.mockResolvedValue({});
    await expect(handler()).resolves.toEqual(zeroResult);
    expect(refreshMoviesBatch).toHaveBeenLastCalledWith(20);

    readBody.mockResolvedValue({ limit: 5 });
    await expect(handler()).resolves.toEqual(zeroResult);
    expect(refreshMoviesBatch).toHaveBeenLastCalledWith(5);

    for (const limit of [0, 51, 1.5, "5"]) {
      readBody.mockResolvedValue({ limit });
      await expect(handler()).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(refreshMoviesBatch).toHaveBeenCalledTimes(2);
  });

  it("event and movie-viewing read routes map summaries and select no raw fields", async () => {
    const event = { context: { user: { id: "user-1" } } };
    getRouterParam.mockReturnValue("event-slug");
    const nullImageRow = {
      ...summaryRow,
      posterPath: null,
      backdropPath: null,
    };
    prisma.event.findFirst.mockResolvedValue({ id: "event-1" });
    prisma.userWatchListMovie.findMany.mockResolvedValue([
      { id: "watch-1", movie: nullImageRow },
    ]);
    const eventWatchList = await loadHandler(
      "~/server/api/events/[slug]/watch-list.get",
    );
    const eventWatchListResult = (await eventWatchList(event)) as Array<{
      id: string;
      movie: typeof mappedSummary;
    }>;
    expect(eventWatchListResult[0]?.movie.poster).toBeNull();
    expect(eventWatchListResult[0]?.movie.backdrop).toBeNull();
    expect(eventWatchListResult[0]?.movie).toEqual({
      ...mappedSummary,
      poster: null,
      backdrop: null,
    });
    expectNoRawMovieFields(eventWatchListResult[0]?.movie);
    const eventWatchListSelect =
      prisma.userWatchListMovie.findMany.mock.calls.at(-1)?.[0].select as {
        movie: { select: Record<string, unknown> };
      };
    expect(eventWatchListSelect.movie.select).toEqual(movieSummarySelect);

    prisma.event.findFirst.mockResolvedValue({
      movieViewing: [
        {
          id: "view-1",
          viewingTime: new Date("2026-12-31T02:00:00.000Z"),
          movie: summaryRow,
        },
      ],
    });
    const eventMovies = await loadHandler(
      "~/server/api/events/[slug]/movies.get",
    );
    const moviesResult = (await eventMovies(event)) as {
      data: { movieViewing: Array<{ movie: typeof mappedSummary }> };
    };
    expect(moviesResult.data.movieViewing[0]?.movie).toEqual(mappedSummary);
    const eventMoviesSelect = prisma.event.findFirst.mock.calls.at(-1)?.[0]
      .select as {
      movieViewing: {
        select: { movie: { select: Record<string, unknown> } };
      };
    };
    expect(eventMoviesSelect.movieViewing.select.movie.select).toEqual(
      movieSummarySelect,
    );

    getRouterParam.mockReturnValue("view-1");
    prisma.movieViewing.findFirstOrThrow.mockResolvedValue({
      id: "view-1",
      viewingTime: new Date("2026-12-31T02:00:00.000Z"),
      movie: summaryRow,
    });
    const viewingHandler = await loadHandler(
      "~/server/api/movie-viewings/[id].get",
    );
    const viewingResult = (await viewingHandler()) as {
      movie: typeof mappedSummary;
    };
    expect(viewingResult.movie).toEqual(mappedSummary);
    expectNoRawMovieFields(viewingResult.movie);
    const viewingSelect = prisma.movieViewing.findFirstOrThrow.mock.calls.at(
      -1,
    )?.[0].select as { movie: { select: Record<string, unknown> } };
    expect(viewingSelect.movie.select).toEqual(movieSummarySelect);
  });
});
