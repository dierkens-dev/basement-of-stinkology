import { prisma } from "~/services/prisma.server";

export async function findExistingUserForSignIn(
  email: string,
  emailVerified: boolean,
) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    return null;
  }

  return prisma.user.update({
    where: { id: user.id },
    data: { emailVerified },
  });
}
