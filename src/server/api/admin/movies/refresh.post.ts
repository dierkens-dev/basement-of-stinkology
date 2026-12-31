import { z } from "zod";
import {
  MOVIE_REFRESH_DEFAULT_LIMIT,
  refreshMoviesBatch,
} from "~/server/utils/movie-catalog.server";

const refreshMoviesBodySchema = z.object({
  limit: z.number().int().min(1).max(50).optional(),
});

export default defineValidatedEventHandler(
  refreshMoviesBodySchema,
  async (event) => {
    const { limit } = await readBody(event);
    return refreshMoviesBatch(limit ?? MOVIE_REFRESH_DEFAULT_LIMIT);
  },
);
