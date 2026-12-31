import type { Prisma } from "~/generated/prisma/client";
import {
  parseWatchProvidersCache,
  type MovieWatchProvidersDto,
  type WatchProviderCategory,
} from "./watch-providers";

export type MovieImageSize = "w45" | "w92" | "w185" | "w342" | "w780";

export type MovieSearchResult = {
  tmdbId: number;
  title: string;
  overview: string | null;
  releaseDate: string | null;
  poster: string | null;
};

export type MovieSummary = {
  id: string;
  themoviedbId: number;
  title: string;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  poster: string | null;
  backdrop: string | null;
  voteAverage: number | null;
  genres: string[];
  createdAt: string;
  updatedAt: string;
};

export type MovieSummaryWithCount = MovieSummary & {
  _count: {
    movieViewing: number;
    watchListMovies: number;
  };
  watchProviders: MovieWatchProvidersDto;
};

export type MovieRefreshFailureReason =
  "not_found" | "unavailable" | "invalid_response" | "save_failed";

export type MovieRefreshFailure = {
  tmdbId: number;
  reason: MovieRefreshFailureReason;
};

export type WatchProvidersRefreshResult = {
  checked: number;
  updated: number;
  failed: MovieRefreshFailure[];
  deferred: number;
};

export type MovieRefreshResult = {
  checked: number;
  updated: number;
  failed: MovieRefreshFailure[];
  deferred: number;
  watchProviders: WatchProvidersRefreshResult;
};

export function movieImageUrl(
  path: string | null | undefined,
  size: MovieImageSize,
): string | null {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

export const movieSummarySelect = {
  id: true,
  themoviedbId: true,
  title: true,
  overview: true,
  tagline: true,
  releaseDate: true,
  runtime: true,
  posterPath: true,
  backdropPath: true,
  voteAverage: true,
  genres: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MovieSelect;

export const movieSummaryWithCountSelect = {
  ...movieSummarySelect,
  watchProvidersJson: true,
  watchProvidersRegion: true,
  watchProvidersFetchedAt: true,
  _count: true,
} satisfies Prisma.MovieSelect;

type MovieSummaryRow = {
  id: string;
  themoviedbId: number;
  title: string | null;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  runtime: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number | null;
  genres: string[];
  createdAt: Date;
  updatedAt: Date;
};

type MovieSummaryWithCountRow = MovieSummaryRow & {
  watchProvidersJson?: unknown;
  watchProvidersRegion?: string | null;
  watchProvidersFetchedAt?: Date | null;
  _count: {
    movieViewing: number;
    watchListMovies: number;
  };
};

export function toMovieSummary(row: MovieSummaryRow): MovieSummary {
  return {
    id: row.id,
    themoviedbId: row.themoviedbId,
    title: row.title ?? "",
    overview: row.overview,
    tagline: row.tagline,
    releaseDate: row.releaseDate,
    runtime: row.runtime,
    poster: movieImageUrl(row.posterPath, "w342"),
    backdrop: movieImageUrl(row.backdropPath, "w780"),
    voteAverage: row.voteAverage,
    genres: row.genres ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toMovieWatchProvidersDto(
  row: Pick<
    MovieSummaryWithCountRow,
    "watchProvidersJson" | "watchProvidersRegion" | "watchProvidersFetchedAt"
  >,
  region: string,
): MovieWatchProvidersDto {
  const fetchedAt = row.watchProvidersFetchedAt;
  if (
    !(fetchedAt instanceof Date) ||
    Number.isNaN(fetchedAt.getTime()) ||
    row.watchProvidersRegion !== region
  ) {
    return { status: "unknown", region, link: null, groups: [] };
  }

  const parsed = parseWatchProvidersCache(row.watchProvidersJson);
  if (!parsed) {
    return { status: "unknown", region, link: null, groups: [] };
  }

  const groups = parsed.groups
    .filter((group) => group.providers.length > 0)
    .map((group) => ({
      category: group.category,
      providers: group.providers.map((provider) => ({
        id: provider.id,
        name: provider.name,
        logo: movieImageUrl(provider.logoPath, "w92"),
        displayPriority: provider.displayPriority,
      })),
    }));
  if (groups.length === 0) {
    return {
      status: "unavailable",
      region,
      link: null,
      groups: [],
    };
  }
  return {
    status: "available",
    region,
    link: parsed.link,
    groups,
  };
}

export function toMovieSummaryWithCount(
  row: MovieSummaryWithCountRow,
  region: string,
): MovieSummaryWithCount {
  return {
    ...toMovieSummary(row),
    _count: row._count,
    watchProviders: toMovieWatchProvidersDto(row, region),
  };
}

export type { WatchProviderCategory };
