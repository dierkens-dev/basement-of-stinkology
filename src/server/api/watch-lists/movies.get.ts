import { prisma } from "~/services/prisma.server";
import { loadWatchListMovies } from "../../../features/watch-lists/watch-list-response";

export default defineEventHandler(async () => {
  return loadWatchListMovies(
    () =>
      prisma.activeEvent.findFirst({
        where: { id: 1 },
        select: { eventId: true },
      }),
    (eventId) =>
      prisma.userWatchListMovie.findMany({
        where: { eventId },
        select: {
          movie: {
            select: {
              _count: true,
              backdrop: true,
              createdAt: true,
              genres: true,
              id: true,
              overview: true,
              poster: true,
              releaseDate: true,
              runtime: true,
              tagline: true,
              themoviedbId: true,
              title: true,
              updatedAt: true,
              voteAverage: true,
            },
          },
          user: true,
          movieId: true,
        },
        orderBy: {
          movie: {
            watchListMovies: { _count: "desc" },
          },
        },
      }),
  );
});
