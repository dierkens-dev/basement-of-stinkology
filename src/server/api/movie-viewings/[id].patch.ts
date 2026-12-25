import { z } from "zod";
import { eventMoviePatchBodySchema } from "~/features/movies";
import { prisma } from "~/services/prisma.server";

const movieViewingIdSchema = z.string().uuid();

export default defineValidatedEventHandler(
  eventMoviePatchBodySchema,
  async (event) => {
    const id = getRouterParam(event, "id");

    if (!id || !movieViewingIdSchema.safeParse(id).success) {
      throw createError({ statusCode: 400, statusMessage: "Bad Request" });
    }

    const viewing = await prisma.movieViewing.findFirst({
      where: { id },
      select: { id: true, event: { select: { isLocked: true } } },
    });

    if (!viewing) {
      throw createError({ statusCode: 404, statusMessage: "Not Found" });
    }

    if (viewing.event.isLocked) {
      throw createError({ statusCode: 403, statusMessage: "Forbidden" });
    }

    const body = await readBody(event);

    return prisma.movieViewing.update({
      where: {
        id,
      },
      data: body,
    });
  },
);
