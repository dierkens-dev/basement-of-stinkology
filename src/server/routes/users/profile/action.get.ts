import { FirebaseError } from "firebase/app";
import { applyActionCode, checkActionCode } from "firebase/auth";
import { auth, getErrorMessage } from "~/features/auth";
import { findUserByEmail } from "~/server/utils/existing-user.server";
import { prisma } from "~/services/prisma.server";
import { normalizeEmail } from "~/utils/email-address.util";

export default defineEventHandler(async (event) => {
  const searchParams = new URLSearchParams(
    event.path.slice(event.path.lastIndexOf("?")),
  );

  const code = searchParams.get("oobCode");
  const mode = searchParams.get("mode");

  if (!code || !mode) {
    return createError({ statusMessage: "Bad Request", statusCode: 400 });
  }

  switch (mode) {
    case "resetPassword": {
      return sendRedirect(event, `/password-update?${searchParams.toString()}`);
    }
    case "signIn": {
      return sendRedirect(
        event,
        `/sign-in-with-email?${searchParams.toString()}`,
      );
    }
    case "verifyEmail": {
      try {
        const { data } = await checkActionCode(auth, code);
        const email = data.email ? normalizeEmail(data.email) : "";

        if (!email) {
          return sendRedirect(event, "/sign-in?error=InviteRequired");
        }

        const existingUser = await findUserByEmail(email);

        if (!existingUser) {
          return sendRedirect(event, "/sign-in?error=InviteRequired");
        }

        await applyActionCode(auth, code);
        await prisma.user.update({
          where: { id: existingUser.id },
          data: { emailVerified: true },
        });

        const verifiedParams = new URLSearchParams();
        verifiedParams.set("email", email);

        return sendRedirect(
          event,
          `/email-verified?${verifiedParams.toString()}`,
        );
      } catch (error) {
        if (error instanceof FirebaseError) {
          throw createError({
            statusMessage: getErrorMessage(error.code),
            statusCode: 400,
          });
        }

        throw error;
      }
    }
    default: {
      return createError({ statusMessage: "Bad Request", statusCode: 400 });
    }
  }
});
