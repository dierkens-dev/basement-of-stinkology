import { movieSummarySelect, toMovieSummary } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug");

  const data = await prisma.event.findFirst({
    where: { slug },
    select: {
      movieViewing: {
        select: {
          id: true,
          viewingTime: true,
          movie: { select: movieSummarySelect },
        },
        orderBy: {
          viewingTime: "asc",
        },
      },
    },
  });

  if (!data) {
    return { data: null };
  }

  return {
    data: {
      ...data,
      movieViewing: data.movieViewing.map((view) => ({
        ...view,
        movie: toMovieSummary(view.movie),
      })),
    },
  };
});
