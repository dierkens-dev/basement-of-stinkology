import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");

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

  const row = await prisma.userWatchListMovie.findFirstOrThrow({
    where: {
      id,
      userId: event.context.user.id,
      eventId: activeEvent.eventId,
    },
    select: {
      id: true,
      movie: { select: movieSummarySelect },
    },
  });

  return {
    ...row,
    movie: toMovieSummary(row.movie),
  };
});
