import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");

  const viewing = await prisma.movieViewing.findFirstOrThrow({
    where: {
      id,
    },
    select: {
      id: true,
      movie: { select: movieSummarySelect },
      viewingTime: true,
    },
  });

  return {
    ...viewing,
    movie: toMovieSummary(viewing.movie),
  };
});
