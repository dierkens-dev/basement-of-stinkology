import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");

  return prisma.user.findFirst({
    where: { id },
    select: { id: true, email: true, name: true, role: true },
  });
});
