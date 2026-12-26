import { prisma } from "~/services/prisma.server";
import { normalizeEmail } from "~/utils/email-address.util";

export async function findUserByEmail(email: string) {
  return prisma.user.findFirst({
    where: {
      email: {
        equals: normalizeEmail(email),
        mode: "insensitive",
      },
    },
  });
}

export async function findExistingUserForSignIn(
  email: string,
  emailVerified: boolean,
) {
  const user = await findUserByEmail(email);

  if (!user) {
    return null;
  }

  return prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: user.emailVerified || emailVerified,
    },
  });
}
