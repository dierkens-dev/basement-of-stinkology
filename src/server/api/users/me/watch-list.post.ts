import { z } from "zod";
import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { ensureMovie } from "~/server/utils/movie-catalog.server";
import { ensureMovieWatchProviders } from "~/server/utils/watch-providers.server";
import { prisma } from "~/services/prisma.server";

const movieLogPostBodySchema = z.object({
  moviedbId: z.coerce.number().int().positive(),
});

export default defineValidatedEventHandler(
  movieLogPostBodySchema,
  async (event) => {
    const { moviedbId } = await readBody(event);

    const activeEvent = await prisma.activeEvent.findFirst({
      where: { id: 1 },
      select: { eventId: true },
    });

    if (!activeEvent) {
      throw createError({
        statusCode: 500,
        statusMessage: "Internal Server Error",
        cause: "No active event",
      });
    }

    const movie = await ensureMovie(moviedbId);
    await ensureMovieWatchProviders(movie);

    // Check if the movie is already in user's watch list for this event
    const existingWatchListItem = await prisma.userWatchListMovie.findFirst({
      where: {
        userId: event.context.user.id,
        movieId: movie.id,
        eventId: activeEvent.eventId,
      },
    });

    if (existingWatchListItem) {
      // Already exists, just return it
      const userWatchListMovie =
        await prisma.userWatchListMovie.findUniqueOrThrow({
          where: { id: existingWatchListItem.id },
          select: {
            movie: { select: movieSummarySelect },
          },
        });

      return {
        result: {
          ...userWatchListMovie,
          movie: toMovieSummary(userWatchListMovie.movie),
        },
      };
    }

    // Create new watch list item
    const userWatchListMovie = await prisma.userWatchListMovie.create({
      data: {
        userId: event.context.user.id,
        movieId: movie.id,
        eventId: activeEvent.eventId,
      },
      select: {
        movie: { select: movieSummarySelect },
      },
    });

    return {
      result: {
        ...userWatchListMovie,
        movie: toMovieSummary(userWatchListMovie.movie),
      },
    };
  },
);
