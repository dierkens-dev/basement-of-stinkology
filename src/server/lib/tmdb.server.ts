import { z } from "zod";
import {
  movieImageUrl,
  sanitizeWatchProviderLink,
  sanitizeWatchProviderLogoPath,
  type MovieSearchResult,
  type WatchProviderCategory,
} from "~/features/movies";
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

export type TmdbRequestOptions = {
  timeoutMs?: number;
  retries?: number;
};

export type TmdbWatchProvider = {
  id: number;
  name: string;
  logoPath: string | null;
  displayPriority: number | null;
};

export type TmdbWatchProviderGroup = {
  category: WatchProviderCategory;
  providers: TmdbWatchProvider[];
};

export type TmdbMovieWatchProviders = {
  region: string;
  link: string | null;
  groups: TmdbWatchProviderGroup[];
};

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
  getMovieWatchProviders: (
    tmdbId: number,
    region: string,
    options?: TmdbRequestOptions,
  ) => Promise<TmdbMovieWatchProviders>;
};

type LogEntry = {
  endpoint: "search" | "details" | "watch_providers";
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

const tmdbWatchProvidersEnvelopeSchema = z
  .object({
    id: z.number(),
    results: z
      .record(z.string(), z.unknown())
      .refine((value) => !Array.isArray(value))
      .nullish(),
  })
  .passthrough();

const tmdbWatchProviderEntrySchema = z
  .object({
    provider_id: z.number().int().positive(),
    provider_name: z
      .string()
      .refine((value) => value.trim().length > 0),
  })
  .passthrough();

const tmdbWatchProvidersRegionSchema = z
  .object({
    link: z.unknown().nullish(),
    flatrate: z.array(z.unknown()).nullish(),
    rent: z.array(z.unknown()).nullish(),
    buy: z.array(z.unknown()).nullish(),
    free: z.array(z.unknown()).nullish(),
  })
  .passthrough()
  .nullish();

type TmdbWatchProvidersRegion = z.infer<
  typeof tmdbWatchProvidersRegionSchema
>;

function mapWatchProviderRegion(regionValue: TmdbWatchProvidersRegion): {
  link: string | null;
  groups: TmdbWatchProviderGroup[];
} {
  if (!regionValue) {
    return { link: null, groups: [] };
  }
  const record = regionValue as Record<string, unknown>;
  const link = sanitizeWatchProviderLink(record.link);
  const categoryMap: Array<[string, WatchProviderCategory]> = [
    ["flatrate", "stream"],
    ["rent", "rent"],
    ["buy", "buy"],
    ["free", "free"],
  ];
  const groups: TmdbWatchProviderGroup[] = [];

  for (const [tmdbCategory, category] of categoryMap) {
    const categoryValue = record[tmdbCategory];
    if (!Array.isArray(categoryValue) || categoryValue.length === 0) {
      continue;
    }
    const byId = new Map<number, TmdbWatchProvider>();
    for (const entry of categoryValue) {
      const parsedEntry = tmdbWatchProviderEntrySchema.safeParse(entry);
      if (!parsedEntry.success) {
        continue;
      }
      const providerId = parsedEntry.data.provider_id;
      if (byId.has(providerId)) {
        continue;
      }
      const entryRecord = parsedEntry.data as Record<string, unknown>;
      byId.set(providerId, {
        id: providerId,
        name: parsedEntry.data.provider_name,
        logoPath: sanitizeWatchProviderLogoPath(entryRecord.logo_path),
        displayPriority:
          typeof entryRecord.display_priority === "number" &&
          Number.isFinite(entryRecord.display_priority)
            ? entryRecord.display_priority
            : null,
      });
    }
    const providers = [...byId.values()].sort((a, b) => {
      if (a.displayPriority === b.displayPriority) {
        return a.name.localeCompare(b.name);
      }
      if (a.displayPriority === null) {
        return 1;
      }
      if (b.displayPriority === null) {
        return -1;
      }
      return a.displayPriority - b.displayPriority;
    });
    if (providers.length > 0) {
      groups.push({ category, providers });
    }
  }

  return { link, groups };
}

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
    endpoint: "search" | "details" | "watch_providers",
    path: string,
    query: Record<string, string>,
    overrides?: TmdbRequestOptions,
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

    const effectiveTimeoutMs = overrides?.timeoutMs ?? timeoutMs;
    const effectiveRetries = Math.max(0, overrides?.retries ?? retries);
    const attempts = effectiveRetries + 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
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
          if (retryable && attempt < effectiveRetries) {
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
            if (attempt < effectiveRetries) {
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
        if (attempt < effectiveRetries) {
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

  function invalidWatchProvidersResponse(
    response: RequestResult,
  ): never {
    logFailure({
      endpoint: "watch_providers",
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

    async getMovieWatchProviders(
      tmdbId: number,
      region: string,
      options?: TmdbRequestOptions,
    ): Promise<TmdbMovieWatchProviders> {
      const response = await requestJson(
        "watch_providers",
        `/movie/${tmdbId}/watch/providers`,
        { language: "en-US" },
        options,
      );
      const parsedEnvelope =
        tmdbWatchProvidersEnvelopeSchema.safeParse(response.body);
      if (!parsedEnvelope.success || parsedEnvelope.data.id !== tmdbId) {
        invalidWatchProvidersResponse(response);
      }
      const emptyResult: TmdbMovieWatchProviders = {
        region,
        link: null,
        groups: [],
      };
      if (parsedEnvelope.data.results == null) {
        return emptyResult;
      }
      const parsedRegion = tmdbWatchProvidersRegionSchema.safeParse(
        parsedEnvelope.data.results[region],
      );
      if (!parsedRegion.success) {
        invalidWatchProvidersResponse(response);
      }
      if (parsedRegion.data == null) {
        return emptyResult;
      }
      return {
        region,
        ...mapWatchProviderRegion(parsedRegion.data),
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
