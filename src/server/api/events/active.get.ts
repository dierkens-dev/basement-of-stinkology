import { buildActiveEventResponse } from "~/features/events/active-event-response";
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

  return buildActiveEventResponse(activeEvent);
});
