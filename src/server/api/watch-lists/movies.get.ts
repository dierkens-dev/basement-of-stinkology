import {
  movieSummaryWithCountSelect,
  toMovieSummaryWithCount,
} from "~/features/movies";
import { WATCH_PROVIDERS_REGION } from "~/server/utils/watch-providers.server";
import { prisma } from "~/services/prisma.server";
import {
  loadWatchListMovies,
  watchListUserSelect,
} from "../../../features/watch-lists/watch-list-response";

export default defineEventHandler(async () => {
  return loadWatchListMovies(
    () =>
      prisma.activeEvent.findFirst({
        where: { id: 1 },
        select: { eventId: true },
      }),
    async (eventId) => {
      const rows = await prisma.userWatchListMovie.findMany({
        where: { eventId },
        select: {
          movie: { select: movieSummaryWithCountSelect },
          user: { select: watchListUserSelect },
          movieId: true,
        },
        orderBy: {
          movie: {
            watchListMovies: { _count: "desc" },
          },
        },
      });

      return rows.map((row) => ({
        ...row,
        movie: toMovieSummaryWithCount(row.movie, WATCH_PROVIDERS_REGION),
      }));
    },
  );
});
