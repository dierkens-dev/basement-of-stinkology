import type { Prisma } from "~/generated/prisma/client";

export type MovieImageSize = "w185" | "w342" | "w780";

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
};

export type MovieRefreshFailureReason =
  "not_found" | "unavailable" | "invalid_response" | "save_failed";

export type MovieRefreshFailure = {
  tmdbId: number;
  reason: MovieRefreshFailureReason;
};

export type MovieRefreshResult = {
  checked: number;
  updated: number;
  failed: MovieRefreshFailure[];
  deferred: number;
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

export function toMovieSummaryWithCount(
  row: MovieSummaryWithCountRow,
): MovieSummaryWithCount {
  return {
    ...toMovieSummary(row),
    _count: row._count,
  };
}
