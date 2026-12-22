import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async () => {
  const activeEvent = await prisma.activeEvent.findFirst({
    where: { id: 1 },
    include: {
      event: {
        select: {
          name: true,
          slug: true,
          year: true,
          isLocked: true,
          _count: { select: { movieViewing: true } },
          movieViewing: {
            select: { movie: { select: { runtime: true } } },
          },
        },
      },
    },
  });

  if (!activeEvent) {
    return { data: null };
  }

  const { movieViewing, ...event } = activeEvent.event;

  return {
    data: {
      ...event,
      _sum: {
        runtime: movieViewing.reduce(
          (sum, view) =>
            typeof view.movie.runtime === "number"
              ? sum + view.movie.runtime
              : sum,
          0,
        ),
      },
    },
  };
});
