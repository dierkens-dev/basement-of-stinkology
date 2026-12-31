import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const rows = await prisma.userWatchListMovie.findMany({
    where: {
      userId: event.context.user.id,
      eventId: null, // Get default watch list items (before event association)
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
