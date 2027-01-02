import { z } from "zod";
import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { ensureMovie } from "~/server/utils/movie-catalog.server";
import { ensureMovieWatchProviders } from "~/server/utils/watch-providers.server";
import { prisma } from "~/services/prisma.server";

const movieLogPostBodySchema = z.object({
  moviedbId: z.coerce.number().int().positive(),
  eventSlug: z.string(),
});

export default defineValidatedEventHandler(
  movieLogPostBodySchema,
  async (event) => {
    const { moviedbId, eventSlug } = await readBody(event);

    const bosEvent = await prisma.event.findFirst({
      where: { slug: eventSlug },
    });

    if (!bosEvent) {
      throw createError({ statusMessage: "Bad Request", statusCode: 400 });
    }

    if (bosEvent.isLocked) {
      throw createError({
        status: 403,
        statusMessage: "Forbidden",
      });
    }

    const movie = await ensureMovie(moviedbId);

    const existingViewing = await prisma.movieViewing.findFirst({
      where: {
        eventId: bosEvent.id,
        movieId: movie.id,
      },
      select: { id: true },
    });

    if (existingViewing) {
      throw createError({
        statusCode: 409,
        statusMessage: "Conflict",
      });
    }

    await ensureMovieWatchProviders(movie);

    const movieViewing = await prisma.movieViewing.create({
      data: {
        viewingTime: new Date(),
        eventId: bosEvent.id,
        movieId: movie.id,
      },
      select: {
        viewingTime: true,
        movie: { select: movieSummarySelect },
      },
    });

    return {
      result: {
        ...movieViewing,
        movie: toMovieSummary(movieViewing.movie),
      },
    };
  },
);
