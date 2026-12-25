import type { H3Event } from "h3";
import { z } from "zod";
import type { MovieViewingUpdateManyMutationInput } from "~/generated/prisma/models/MovieViewing";
import { prisma } from "~/services/prisma.server";

const movieViewingIdSchema = z.string().uuid();

export function parseMovieViewingId(event: H3Event): string {
  const id = getRouterParam(event, "id");
  if (!id || !movieViewingIdSchema.safeParse(id).success) {
    throw createError({ statusCode: 400, statusMessage: "Bad Request" });
  }
  return id;
}

async function throwMissingOrLockedMovieViewing(id: string): Promise<never> {
  const viewing = await prisma.movieViewing.findFirst({
    where: { id },
    select: { id: true, event: { select: { isLocked: true } } },
  });
  if (!viewing) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
  throw createError({ statusCode: 403, statusMessage: "Forbidden" });
}

export async function updateMutableMovieViewing(
  event: H3Event,
  data: MovieViewingUpdateManyMutationInput,
) {
  const id = parseMovieViewingId(event);
  const updated = await prisma.movieViewing.updateManyAndReturn({
    where: { id, event: { isLocked: false } },
    data,
  });
  const first = updated[0];
  if (!first) {
    return throwMissingOrLockedMovieViewing(id);
  }
  return first;
}

export async function deleteMutableMovieViewing(event: H3Event) {
  const id = parseMovieViewingId(event);
  const viewing = await prisma.movieViewing.findFirst({ where: { id } });
  if (!viewing) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
  const deleted = await prisma.movieViewing.deleteMany({
    where: { id, event: { isLocked: false } },
  });
  if (deleted.count === 0) {
    return throwMissingOrLockedMovieViewing(id);
  }
  return viewing;
}
