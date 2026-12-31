import { describe, expect, it, vi } from "vitest";
import { createTmdbGateway, TmdbGatewayError } from "~/server/lib/tmdb.server";

function response(status: number, body: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response;
}

const detailsBody = {
  id: 42,
  title: "Heat",
  overview: "Bank robbers and a detective.",
  tagline: "Crime is a full-time job.",
  release_date: "1995-12-15",
  runtime: 170,
  poster_path: "/poster.jpg",
  backdrop_path: "/backdrop.jpg",
  vote_average: 7.8,
  genres: [
    { id: 80, name: "Crime" },
    { id: 18, name: "Drama" },
  ],
  extra_field: "dropped",
};

describe("TMDB gateway", () => {
  it("maps search results to the app DTO and sends bearer auth", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      response(200, {
        results: [
          {
            id: 603,
            title: "The Matrix",
            overview: "Neo",
            release_date: "1999-03-31",
            poster_path: "/m.jpg",
            popularity: 99,
            genre_ids: [28],
            adult: false,
          },
          {
            id: 604,
            title: undefined,
            overview: null,
            release_date: null,
            poster_path: null,
          },
        ],
      }),
    );
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      sleep: async () => {},
      log: () => {},
    });

    const results = await gateway.searchMovies("matrix");

    expect(results).toEqual([
      {
        tmdbId: 603,
        title: "The Matrix",
        overview: "Neo",
        releaseDate: "1999-03-31",
        poster: "https://image.tmdb.org/t/p/w185/m.jpg",
      },
      {
        tmdbId: 604,
        title: "",
        overview: null,
        releaseDate: null,
        poster: null,
      },
    ]);
    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toContain("/search/movie");
    expect(url.searchParams.get("query")).toBe("matrix");
    expect(url.searchParams.get("language")).toBe("en-US");
    expect(url.searchParams.get("include_adult")).toBe("false");
    expect(init.headers).toMatchObject({
      Accept: "application/json",
      Authorization: "Bearer test-token",
    });
  });

  it("maps details fields and filters malformed genre entries", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      response(200, {
        ...detailsBody,
        poster_path: null,
        genres: [{ name: "Crime" }, { name: 3 }, null, { name: "Drama" }],
      }),
    );
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      sleep: async () => {},
      log: () => {},
    });

    await expect(gateway.getMovieDetails(42)).resolves.toEqual({
      tmdbId: 42,
      title: "Heat",
      overview: "Bank robbers and a detective.",
      tagline: "Crime is a full-time job.",
      releaseDate: "1995-12-15",
      runtime: 170,
      posterPath: null,
      backdropPath: "/backdrop.jpg",
      voteAverage: 7.8,
      genres: ["Crime", "Drama"],
    });
    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toContain("/movie/42");
    expect(url.searchParams.get("language")).toBe("en-US");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer test-token",
    });
  });

  it("rejects id mismatch and non-object details as invalid_response without retry", async () => {
    const mismatchFetch = vi
      .fn()
      .mockResolvedValue(response(200, { ...detailsBody, id: 99 }));
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: mismatchFetch,
      sleep: async () => {},
      log: () => {},
    });
    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "invalid_response",
    });
    expect(mismatchFetch).toHaveBeenCalledTimes(1);

    const malformedFetch = vi
      .fn()
      .mockResolvedValue(response(200, { id: "not-a-number" }));
    const secondGateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: malformedFetch,
      sleep: async () => {},
      log: () => {},
    });
    await expect(secondGateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "invalid_response",
    });
    expect(malformedFetch).toHaveBeenCalledTimes(1);
  });

  it("retries one transient failure then succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(response(200, { id: 42, title: "Heat" }));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      sleep,
      log: () => {},
    });

    await expect(gateway.getMovieDetails(42)).resolves.toMatchObject({
      tmdbId: 42,
      title: "Heat",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("maps 5xx and 429 after one retry to unavailable", async () => {
    for (const status of [500, 429]) {
      const fetchImpl = vi.fn().mockResolvedValue(response(status, {}));
      const sleep = vi.fn().mockResolvedValue(undefined);
      const gateway = createTmdbGateway({
        token: "test-token",
        fetchImpl,
        sleep,
        log: () => {},
      });
      await expect(gateway.searchMovies("matrix")).rejects.toMatchObject({
        kind: "unavailable",
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(sleep).toHaveBeenCalledTimes(1);
    }
  });

  it("does not retry 404 or 400 and maps their kinds", async () => {
    const notFound = vi.fn().mockResolvedValue(response(404, {}));
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: notFound,
      sleep: async () => {},
      log: () => {},
    });
    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "not_found",
    });
    expect(notFound).toHaveBeenCalledTimes(1);

    const badRequest = vi.fn().mockResolvedValue(response(400, {}));
    const secondGateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: badRequest,
      sleep: async () => {},
      log: () => {},
    });
    await expect(secondGateway.searchMovies("matrix")).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(badRequest).toHaveBeenCalledTimes(1);
  });

  it("times out a hanging request and maps exhaustion to unavailable", async () => {
    const fetchImpl = vi.fn(
      (_url: URL, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError"),
            );
          });
        }),
    );
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      timeoutMs: 5,
      retries: 0,
      sleep: async () => {},
      log: () => {},
    });

    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails unavailable without a request when the token is missing", async () => {
    vi.stubEnv("BOS_THE_MOVIE_DB_API_TOKEN", "");
    const fetchImpl = vi.fn();
    const gateway = createTmdbGateway({
      fetchImpl,
      log: () => {},
    });
    try {
      await expect(gateway.searchMovies("matrix")).rejects.toBeInstanceOf(
        TmdbGatewayError,
      );
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("never logs or includes the token in error messages", async () => {
    const token = "super-secret-token";
    const log = vi.fn();
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(response(500, { secret: token }));
    const gateway = createTmdbGateway({
      token,
      fetchImpl,
      retries: 0,
      sleep: async () => {},
      log,
    });

    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "unavailable",
    });
    const error = await gateway.getMovieDetails(42).catch((err) => err);
    expect(String(error)).not.toContain(token);
    expect(JSON.stringify(log.mock.calls)).not.toContain(token);
  });
});
