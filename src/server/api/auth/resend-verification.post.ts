import { getToken } from "#auth";
import { FirebaseError } from "firebase/app";
import { prisma } from "~/services/prisma.server";
import { sendEmailVerification } from "~/utils/email.util";

export default defineEventHandler(async (event) => {
  const token = await getToken({ event });

  if (!token?.sub) {
    throw createError({
      statusCode: 401,
      statusMessage: "Unauthenticated",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: token.sub },
    select: { email: true, emailVerified: true },
  });

  if (!user?.email) {
    throw createError({
      statusCode: 401,
      statusMessage: "Unauthenticated",
    });
  }

  if (user.emailVerified) {
    return { sent: false };
  }

  try {
    await sendEmailVerification(user.email, getRequestHost(event));
  } catch (error) {
    if (error instanceof FirebaseError) {
      throw createError({
        statusCode: error.code === "auth/too-many-requests" ? 429 : 502,
        statusMessage: "Couldn't send verification email.",
      });
    }

    throw error;
  }

  return { sent: true };
});
