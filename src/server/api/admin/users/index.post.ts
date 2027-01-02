import { FirebaseError as AdminFirebaseError } from "firebase-admin/app";
import { getErrorMessage } from "~/features/auth";
import { adminUsersPostBodySchema } from "~/features/users";
import { prisma } from "~/services/prisma.server";
import { sendEmailInvitation } from "~/utils/email.util";

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; cause?: unknown };
  return (
    candidate.code === "P2002" ||
    (candidate.cause !== undefined && isUniqueConstraintError(candidate.cause))
  );
}

export default defineValidatedEventHandler(
  adminUsersPostBodySchema,
  async (event) => {
    const body = await readBody(event);
    const email = body.email.trim().toLowerCase();

    let user;
    try {
      user = await prisma.user.create({
        data: { ...body, email },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw createError({
          statusCode: 400,
          statusMessage: "Bad Request",
          data: {
            fieldErrors: {},
            formErrors: ["Couldn't invite this user. Try again."],
          },
        });
      }
      throw error;
    }

    try {
      await sendEmailInvitation(user.email, getRequestHost(event));
    } catch (error) {
      await prisma.user.deleteMany({ where: { id: user.id } });

      if (error instanceof AdminFirebaseError) {
        throw createError({
          data: {
            fieldErrors: {},
            formErrors: [getErrorMessage(error.code)],
          },
          status: 400,
          statusMessage: "Bad Request",
        });
      }

      throw createError({
        data: {
          fieldErrors: {},
          formErrors: ["Couldn't send the invitation email. Try again."],
        },
        status: 502,
        statusMessage: "Couldn't send the invitation email.",
      });
    }

    return user;
  },
);
