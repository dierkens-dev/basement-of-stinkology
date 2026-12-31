import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug");

  // Find the event by slug
  const eventData = await prisma.event.findFirst({
    where: { slug },
    select: { id: true },
  });

  if (!eventData) {
    throw createError({
      statusCode: 404,
      statusMessage: "Event not found",
    });
  }

  const rows = await prisma.userWatchListMovie.findMany({
    where: {
      userId: event.context.user.id,
      eventId: eventData.id,
    },
    select: {
      movie: { select: movieSummarySelect },
      id: true,
    },
  });

  return rows.map(({ movie, ...row }) => ({
    ...row,
    movie: toMovieSummary(movie),
  }));
});
