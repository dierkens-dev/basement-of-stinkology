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

  it("falls back to empty title and null scalar fields for missing or non-string details values", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      response(200, {
        id: 42,
        overview: 123,
        tagline: null,
        release_date: 77,
        runtime: 120.5,
        poster_path: 5,
        backdrop_path: false,
        vote_average: "high",
        genres: "not-an-array",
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
      title: "",
      overview: null,
      tagline: null,
      releaseDate: null,
      runtime: null,
      posterPath: null,
      backdropPath: null,
      voteAverage: null,
      genres: [],
    });
  });

  it("rejects id mismatch and non-object details as invalid_response without retry and logs metadata", async () => {
    const mismatchLog = vi.fn();
    const mismatchBodySentinel = "details-body-sentinel";
    const mismatchFetch = vi.fn().mockResolvedValue(
      response(200, {
        ...detailsBody,
        id: 99,
        leaked: mismatchBodySentinel,
      }),
    );
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: mismatchFetch,
      sleep: async () => {},
      log: mismatchLog,
    });
    const mismatchError = await gateway.getMovieDetails(42).catch((err) => err);
    expect(mismatchError).toMatchObject({ kind: "invalid_response" });
    expect(mismatchFetch).toHaveBeenCalledTimes(1);
    expect(mismatchLog).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "details",
        attempt: 1,
        errorKind: "invalid_response",
      }),
    );
    expect(String(mismatchError)).not.toContain(mismatchBodySentinel);
    expect(String(mismatchError)).not.toContain("language=en-US");
    const mismatchLogged = JSON.stringify(mismatchLog.mock.calls);
    expect(mismatchLogged).not.toContain(mismatchBodySentinel);
    expect(mismatchLogged).not.toContain("language=en-US");

    const malformedLog = vi.fn();
    const malformedFetch = vi
      .fn()
      .mockResolvedValue(response(200, { id: "not-a-number" }));
    const secondGateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: malformedFetch,
      sleep: async () => {},
      log: malformedLog,
    });
    await expect(secondGateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "invalid_response",
    });
    expect(malformedFetch).toHaveBeenCalledTimes(1);
    expect(malformedLog).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "details",
        attempt: 1,
        errorKind: "invalid_response",
      }),
    );

    const searchLog = vi.fn();
    const searchFetch = vi
      .fn()
      .mockResolvedValue(response(200, { nope: true }));
    const thirdGateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: searchFetch,
      sleep: async () => {},
      log: searchLog,
    });
    await expect(thirdGateway.searchMovies("matrix")).rejects.toMatchObject({
      kind: "invalid_response",
    });
    expect(searchFetch).toHaveBeenCalledTimes(1);
    expect(searchLog).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "search",
        attempt: 1,
        errorKind: "invalid_response",
      }),
    );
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

  it("maps two fetch rejections with retries 1 to unavailable after two attempts", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("network down"));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      retries: 1,
      sleep,
      log: () => {},
    });

    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "unavailable",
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

    const unauthorized = vi.fn().mockResolvedValue(response(401, {}));
    const unauthorizedSleep = vi.fn().mockResolvedValue(undefined);
    const thirdGateway = createTmdbGateway({
      token: "test-token",
      fetchImpl: unauthorized,
      sleep: unauthorizedSleep,
      log: () => {},
    });
    await expect(thirdGateway.searchMovies("matrix")).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(unauthorized).toHaveBeenCalledTimes(1);
    expect(unauthorizedSleep).not.toHaveBeenCalled();
  });

  it("retries a timeout while reading the response body once then maps unavailable", async () => {
    const fetchImpl = vi.fn((_url: URL, init: RequestInit) =>
      Promise.resolve({
        status: 200,
        ok: true,
        json: () =>
          new Promise((_resolve, reject) => {
            const rejectAbort = () =>
              reject(
                new DOMException("The operation was aborted.", "AbortError"),
              );
            if (init.signal?.aborted) {
              rejectAbort();
            } else {
              init.signal?.addEventListener("abort", rejectAbort);
            }
          }),
      } as Response),
    );
    const sleep = vi.fn().mockResolvedValue(undefined);
    const gateway = createTmdbGateway({
      token: "test-token",
      fetchImpl,
      timeoutMs: 5,
      retries: 1,
      sleep,
      log: () => {},
    });

    await expect(gateway.getMovieDetails(42)).rejects.toMatchObject({
      kind: "unavailable",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("maps response JSON syntax errors to invalid_response without retry and logs them", async () => {
    const token = "syntax-test-token";
    const query = "language=en-US";
    const bodySentinel = "syntax-body-sentinel";
    const fetchImpl = vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError(`Unexpected token in ${bodySentinel}`);
      },
    } as unknown as Response);
    const sleep = vi.fn().mockResolvedValue(undefined);
    const log = vi.fn();
    const gateway = createTmdbGateway({
      token,
      fetchImpl,
      retries: 1,
      sleep,
      log,
    });

    const error = await gateway.getMovieDetails(42).catch((err) => err);
    expect(error).toMatchObject({ kind: "invalid_response" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "details",
        attempt: 1,
        errorKind: "invalid_response",
      }),
    );
    expect(String(error)).not.toContain(token);
    expect(String(error)).not.toContain(query);
    expect(String(error)).not.toContain(bodySentinel);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(query);
    expect(logged).not.toContain(bodySentinel);
  });

  it("fails unavailable without a request when the token is missing and logs metadata", async () => {
    vi.stubEnv("BOS_THE_MOVIE_DB_API_TOKEN", "");
    const fetchImpl = vi.fn();
    const log = vi.fn();
    const gateway = createTmdbGateway({
      fetchImpl,
      log,
    });
    try {
      await expect(gateway.searchMovies("matrix")).rejects.toBeInstanceOf(
        TmdbGatewayError,
      );
      expect(fetchImpl).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "search",
          attempt: 1,
          errorKind: "unavailable",
        }),
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("never logs or includes the token, query, or response body in error messages", async () => {
    const token = "super-secret-token";
    const query = "query-sentinel";
    const bodySentinel = "body-sentinel";
    const log = vi.fn();
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(response(500, { secret: token, body: bodySentinel }));
    const gateway = createTmdbGateway({
      token,
      fetchImpl,
      retries: 0,
      sleep: async () => {},
      log,
    });

    const error = await gateway.searchMovies(query).catch((err) => err);
    expect(error).toMatchObject({ kind: "unavailable" });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "search",
        attempt: 1,
        errorKind: "unavailable",
      }),
    );
    expect(String(error)).not.toContain(token);
    expect(String(error)).not.toContain(query);
    expect(String(error)).not.toContain(bodySentinel);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(query);
    expect(logged).not.toContain(bodySentinel);

    const schemaLog = vi.fn();
    const schemaBody = "schema-body-sentinel";
    const schemaFetch = vi.fn().mockResolvedValue(
      response(200, {
        results: "not-array",
        leaked: schemaBody,
      }),
    );
    const schemaGateway = createTmdbGateway({
      token,
      fetchImpl: schemaFetch,
      sleep: async () => {},
      log: schemaLog,
    });
    const schemaError = await schemaGateway
      .searchMovies(query)
      .catch((err) => err);
    expect(schemaError).toMatchObject({ kind: "invalid_response" });
    expect(schemaLog).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "search",
        attempt: 1,
        errorKind: "invalid_response",
      }),
    );
    expect(String(schemaError)).not.toContain(token);
    expect(String(schemaError)).not.toContain(query);
    expect(String(schemaError)).not.toContain(schemaBody);
    const schemaLogged = JSON.stringify(schemaLog.mock.calls);
    expect(schemaLogged).not.toContain(token);
    expect(schemaLogged).not.toContain(query);
    expect(schemaLogged).not.toContain(schemaBody);

    const detailsLog = vi.fn();
    const detailsFetch = vi.fn().mockResolvedValue(
      response(500, {
        secret: token,
        leaked: bodySentinel,
      }),
    );
    const detailsGateway = createTmdbGateway({
      token,
      fetchImpl: detailsFetch,
      retries: 0,
      sleep: async () => {},
      log: detailsLog,
    });
    const detailsError = await detailsGateway
      .getMovieDetails(42)
      .catch((err) => err);
    expect(detailsError).toMatchObject({ kind: "unavailable" });
    expect(detailsLog).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "details",
        attempt: 1,
        errorKind: "unavailable",
      }),
    );
    const detailsQuery = "language=en-US";
    expect(String(detailsError)).not.toContain(token);
    expect(String(detailsError)).not.toContain(bodySentinel);
    expect(String(detailsError)).not.toContain(detailsQuery);
    const detailsLogged = JSON.stringify(detailsLog.mock.calls);
    expect(detailsLogged).not.toContain(token);
    expect(detailsLogged).not.toContain(bodySentinel);
    expect(detailsLogged).not.toContain(detailsQuery);
  });
});
