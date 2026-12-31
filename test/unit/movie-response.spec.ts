import { describe, expect, it } from "vitest";
import {
  movieImageUrl,
  movieSummarySelect,
  movieSummaryWithCountSelect,
  toMovieSummary,
  toMovieSummaryWithCount,
} from "~/features/movies";

const baseRow = {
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
  genres: ["Crime", "Drama", "Thriller"],
  createdAt: new Date("2026-12-31T00:00:00.000Z"),
  updatedAt: new Date("2026-12-31T01:00:00.000Z"),
};

describe("movieImageUrl", () => {
  it("returns null for missing paths and exact sized URLs for paths", () => {
    expect(movieImageUrl(null, "w185")).toBeNull();
    expect(movieImageUrl(undefined, "w342")).toBeNull();
    expect(movieImageUrl("", "w780")).toBeNull();
    expect(movieImageUrl("/poster.jpg", "w185")).toBe(
      "https://image.tmdb.org/t/p/w185/poster.jpg",
    );
    expect(movieImageUrl("/poster.jpg", "w342")).toBe(
      "https://image.tmdb.org/t/p/w342/poster.jpg",
    );
    expect(movieImageUrl("/backdrop.jpg", "w780")).toBe(
      "https://image.tmdb.org/t/p/w780/backdrop.jpg",
    );
    expect(movieImageUrl("/logo.jpg", "w92")).toBe(
      "https://image.tmdb.org/t/p/w92/logo.jpg",
    );
    expect(movieImageUrl("/logo.jpg", "w45")).toBe(
      "https://image.tmdb.org/t/p/w45/logo.jpg",
    );
  });
});

describe("movie response selects and mappers", () => {
  it("selects explicit columns without raw or internal fields", () => {
    expect(Object.keys(movieSummarySelect).sort()).toEqual(
      [
        "backdropPath",
        "createdAt",
        "genres",
        "id",
        "overview",
        "posterPath",
        "releaseDate",
        "runtime",
        "tagline",
        "themoviedbId",
        "title",
        "updatedAt",
        "voteAverage",
      ].sort(),
    );
    expect(movieSummarySelect).not.toHaveProperty("moviedbJson");
    expect(movieSummarySelect).not.toHaveProperty("detailsFetchedAt");
    expect(movieSummarySelect).not.toHaveProperty("detailsRefreshAttemptedAt");
    expect(movieSummarySelect).not.toHaveProperty("watchProvidersJson");
    expect(movieSummarySelect).not.toHaveProperty("watchProvidersRegion");
    expect(movieSummarySelect).not.toHaveProperty("watchProvidersFetchedAt");
    expect(movieSummaryWithCountSelect).toMatchObject({
      ...movieSummarySelect,
      _count: true,
      watchProvidersJson: true,
      watchProvidersRegion: true,
      watchProvidersFetchedAt: true,
    });
  });

  it("maps summary rows to typed DTOs without raw columns", () => {
    const result = toMovieSummary({
      ...baseRow,
      moviedbJson: { title: "raw" },
      detailsFetchedAt: new Date("2026-12-31T02:00:00.000Z"),
      detailsRefreshAttemptedAt: new Date("2026-12-31T03:00:00.000Z"),
    });

    expect(result).toEqual({
      id: "movie-1",
      themoviedbId: 42,
      title: "Heat",
      overview: "Bank robbers and a detective.",
      tagline: "Crime is a full-time job.",
      releaseDate: "1995-12-15",
      runtime: 170,
      poster: "https://image.tmdb.org/t/p/w342/poster.jpg",
      backdrop: "https://image.tmdb.org/t/p/w780/backdrop.jpg",
      voteAverage: 7.8,
      genres: ["Crime", "Drama", "Thriller"],
      createdAt: "2026-12-31T00:00:00.000Z",
      updatedAt: "2026-12-31T01:00:00.000Z",
    });
    expect(result).not.toHaveProperty("posterPath");
    expect(result).not.toHaveProperty("backdropPath");
    expect(result).not.toHaveProperty("moviedbJson");
    expect(result).not.toHaveProperty("detailsFetchedAt");
    expect(result).not.toHaveProperty("detailsRefreshAttemptedAt");
  });

  it("normalizes null title, genres, images, and includes count only with count mapper", () => {
    const row = {
      ...baseRow,
      title: null,
      genres: null,
      posterPath: null,
      backdropPath: null,
    } as unknown as Parameters<typeof toMovieSummary>[0];

    const summary = toMovieSummary(row);
    expect(summary.title).toBe("");
    expect(summary.genres).toEqual([]);
    expect(summary.poster).toBeNull();
    expect(summary.backdrop).toBeNull();
    expect(summary).not.toHaveProperty("_count");

    const withCount = toMovieSummaryWithCount(
      {
        ...baseRow,
        _count: { movieViewing: 2, watchListMovies: 3 },
      } as unknown as Parameters<typeof toMovieSummaryWithCount>[0],
      "US",
    );
    expect(withCount._count).toEqual({ movieViewing: 2, watchListMovies: 3 });
    expect(withCount.watchProviders).toEqual({
      status: "unknown",
      region: "US",
      link: null,
      groups: [],
    });
  });
});
