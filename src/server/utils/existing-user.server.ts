import { prisma } from "~/services/prisma.server";
import { normalizeEmail } from "~/utils/email-address.util";

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function findUserByEmail(email: string) {
  const normalized = normalizeEmail(email);
  const user = await prisma.user.findFirst({
    where: {
      email: {
        equals: escapeLikePattern(normalized),
        mode: "insensitive",
      },
    },
  });

  if (!user || normalizeEmail(user.email) !== normalized) {
    return null;
  }

  return user;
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
