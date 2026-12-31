import { z } from "zod";
import { movieImageUrl, type MovieSearchResult } from "~/features/movies";
import { resolveLoopbackUrlOverride } from "~/utils/loopback-url.util";

export type TmdbMovieDetails = {
  tmdbId: number;
  title: string;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number | null;
  genres: string[];
};

export type TmdbGatewayErrorKind =
  "not_found" | "unavailable" | "invalid_response";

export class TmdbGatewayError extends Error {
  constructor(
    public readonly kind: TmdbGatewayErrorKind,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "TmdbGatewayError";
  }
}

export type TmdbGatewayOptions = {
  token?: string;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (entry: Record<string, unknown>) => void;
};

export type TmdbGateway = {
  searchMovies: (query: string) => Promise<MovieSearchResult[]>;
  getMovieDetails: (tmdbId: number) => Promise<TmdbMovieDetails>;
};

type LogEntry = {
  endpoint: "search" | "details";
  attempt: number;
  status?: number;
  latencyMs: number;
  errorKind: TmdbGatewayErrorKind;
};

const tmdbSearchResponseSchema = z.object({
  results: z.array(
    z.object({
      id: z.number(),
      title: z.string().nullish(),
      overview: z.string().nullish(),
      release_date: z.string().nullish(),
      poster_path: z.string().nullish(),
    }),
  ),
});

const tmdbDetailsEnvelopeSchema = z
  .object({
    id: z.number(),
  })
  .passthrough();

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createTmdbGateway(
  options: TmdbGatewayOptions = {},
): TmdbGateway {
  const baseUrl = (options.baseUrl ?? "https://api.themoviedb.org/3").replace(
    /\/+$/,
    "",
  );
  const timeoutMs = options.timeoutMs ?? 8000;
  const retries = Math.max(0, options.retries ?? 1);
  const sleep = options.sleep ?? defaultSleep;
  const fetchImpl = options.fetchImpl ?? fetch;
  const log =
    options.log ??
    ((entry: Record<string, unknown>) => console.warn("[tmdb]", entry));

  function logFailure(entry: LogEntry) {
    log(entry);
  }

  type RequestResult = {
    body: unknown;
    status: number;
    attempt: number;
    latencyMs: number;
  };

  async function requestJson(
    endpoint: "search" | "details",
    path: string,
    query: Record<string, string>,
  ): Promise<RequestResult> {
    const token = options.token ?? process.env.BOS_THE_MOVIE_DB_API_TOKEN;
    if (!token) {
      logFailure({
        endpoint,
        attempt: 1,
        latencyMs: 0,
        errorKind: "unavailable",
      });
      throw new TmdbGatewayError("unavailable", "TMDB is not configured");
    }

    const url = new URL(`${baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }

    const attempts = retries + 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(url, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });
        if (response.status === 404) {
          logFailure({
            endpoint,
            attempt: attempt + 1,
            status: response.status,
            latencyMs: Date.now() - startedAt,
            errorKind: "not_found",
          });
          throw new TmdbGatewayError("not_found", "TMDB resource not found");
        }
        if (!response.ok) {
          const retryable = response.status === 429 || response.status >= 500;
          if (retryable && attempt < retries) {
            logFailure({
              endpoint,
              attempt: attempt + 1,
              status: response.status,
              latencyMs: Date.now() - startedAt,
              errorKind: "unavailable",
            });
            await sleep(250 * (attempt + 1));
            continue;
          }
          logFailure({
            endpoint,
            attempt: attempt + 1,
            status: response.status,
            latencyMs: Date.now() - startedAt,
            errorKind: "unavailable",
          });
          throw new TmdbGatewayError("unavailable", "TMDB request failed");
        }
        try {
          const body = await response.json();
          return {
            body,
            status: response.status,
            attempt: attempt + 1,
            latencyMs: Date.now() - startedAt,
          };
        } catch (error) {
          const aborted =
            controller.signal.aborted ||
            (error instanceof Error &&
              (error.name === "AbortError" || error.name === "TimeoutError"));
          if (aborted) {
            if (attempt < retries) {
              logFailure({
                endpoint,
                attempt: attempt + 1,
                status: response.status,
                latencyMs: Date.now() - startedAt,
                errorKind: "unavailable",
              });
              await sleep(250 * (attempt + 1));
              continue;
            }
            logFailure({
              endpoint,
              attempt: attempt + 1,
              status: response.status,
              latencyMs: Date.now() - startedAt,
              errorKind: "unavailable",
            });
            throw new TmdbGatewayError("unavailable", "TMDB request failed", {
              cause: error,
            });
          }
          logFailure({
            endpoint,
            attempt: attempt + 1,
            status: response.status,
            latencyMs: Date.now() - startedAt,
            errorKind: "invalid_response",
          });
          throw new TmdbGatewayError(
            "invalid_response",
            "TMDB response was invalid",
            {
              cause: error,
            },
          );
        }
      } catch (error) {
        if (error instanceof TmdbGatewayError) {
          throw error;
        }
        if (attempt < retries) {
          logFailure({
            endpoint,
            attempt: attempt + 1,
            latencyMs: Date.now() - startedAt,
            errorKind: "unavailable",
          });
          await sleep(250 * (attempt + 1));
          continue;
        }
        logFailure({
          endpoint,
          attempt: attempt + 1,
          latencyMs: Date.now() - startedAt,
          errorKind: "unavailable",
        });
        throw new TmdbGatewayError("unavailable", "TMDB request failed", {
          cause: error,
        });
      } finally {
        clearTimeout(timer);
      }
    }
    throw new TmdbGatewayError("unavailable", "TMDB request failed");
  }

  return {
    async searchMovies(query: string): Promise<MovieSearchResult[]> {
      const response = await requestJson("search", "/search/movie", {
        query,
        language: "en-US",
        include_adult: "false",
      });
      const parsed = tmdbSearchResponseSchema.safeParse(response.body);
      if (!parsed.success) {
        logFailure({
          endpoint: "search",
          attempt: response.attempt,
          status: response.status,
          latencyMs: response.latencyMs,
          errorKind: "invalid_response",
        });
        throw new TmdbGatewayError(
          "invalid_response",
          "TMDB response was invalid",
        );
      }
      return parsed.data.results.map((item) => ({
        tmdbId: item.id,
        title: item.title ?? "",
        overview: item.overview ?? null,
        releaseDate: item.release_date ?? null,
        poster: movieImageUrl(item.poster_path, "w185"),
      }));
    },

    async getMovieDetails(tmdbId: number): Promise<TmdbMovieDetails> {
      const response = await requestJson("details", `/movie/${tmdbId}`, {
        language: "en-US",
      });
      const parsed = tmdbDetailsEnvelopeSchema.safeParse(response.body);
      if (!parsed.success || parsed.data.id !== tmdbId) {
        logFailure({
          endpoint: "details",
          attempt: response.attempt,
          status: response.status,
          latencyMs: response.latencyMs,
          errorKind: "invalid_response",
        });
        throw new TmdbGatewayError(
          "invalid_response",
          "TMDB response was invalid",
        );
      }
      const record = parsed.data as Record<string, unknown>;
      const stringOrNull = (key: string) => {
        const value = record[key];
        return typeof value === "string" ? value : null;
      };
      const runtimeValue = record.runtime;
      const voteAverageValue = record.vote_average;
      const genresValue = record.genres;
      const genres = Array.isArray(genresValue)
        ? genresValue.flatMap((genre) =>
            genre &&
            typeof genre === "object" &&
            "name" in genre &&
            typeof genre.name === "string"
              ? [genre.name]
              : [],
          )
        : [];

      return {
        tmdbId,
        title: typeof record.title === "string" ? record.title : "",
        overview: stringOrNull("overview"),
        tagline: stringOrNull("tagline"),
        releaseDate: stringOrNull("release_date"),
        runtime:
          typeof runtimeValue === "number" && Number.isInteger(runtimeValue)
            ? runtimeValue
            : null,
        posterPath: stringOrNull("poster_path"),
        backdropPath: stringOrNull("backdrop_path"),
        voteAverage:
          typeof voteAverageValue === "number" &&
          Number.isFinite(voteAverageValue)
            ? voteAverageValue
            : null,
        genres,
      };
    },
  };
}

export function resolveTmdbBaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  return resolveLoopbackUrlOverride("BOS_TMDB_BASE_URL", env)
    ?.toString()
    .replace(/\/+$/, "");
}

export const tmdbGateway = createTmdbGateway({
  baseUrl: resolveTmdbBaseUrl(),
});
