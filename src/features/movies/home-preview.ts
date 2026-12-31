import type { MovieSummary } from "./movie-response";

export type HomePreviewItem = {
  movieId: string;
  title: string;
  poster: string | null;
  releaseDate: string | null;
  interestedCount: number;
};

export type HomePreviewApiItem = {
  movieId: string;
  users: Array<unknown>;
  movie: Pick<MovieSummary, "id" | "title" | "poster" | "releaseDate"> & {
    _count: { movieViewing: number };
  };
};

export type HomePreviewApiResponse = {
  results: Record<string, HomePreviewApiItem>;
};

export function buildHomePreview(
  response: HomePreviewApiResponse,
): HomePreviewItem[] {
  return Object.values(response.results)
    .filter((item) => item.movie._count.movieViewing === 0)
    .slice(0, 3)
    .map((item) => ({
      movieId: item.movieId,
      title: item.movie.title,
      poster: item.movie.poster ?? null,
      releaseDate: item.movie.releaseDate ?? null,
      interestedCount: item.users.length,
    }));
}
