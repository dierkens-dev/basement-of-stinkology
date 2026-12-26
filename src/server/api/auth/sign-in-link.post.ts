import { signInLinkPostSchema } from "~/features/auth";
import { findUserByEmail } from "~/server/utils/existing-user.server";
import { getSafeErrorLabel, sendSignInLink } from "~/utils/email.util";

export default defineValidatedEventHandler(
  signInLinkPostSchema,
  async (event) => {
    const { email, callbackUrl } = await readBody(event);
    const existing = await findUserByEmail(email);

    if (existing) {
      try {
        await sendSignInLink(
          existing.email,
          getRequestHost(event),
          callbackUrl,
        );
      } catch (error) {
        console.error("sign-in-link send failed", getSafeErrorLabel(error));
      }
    }

    sendNoContent(event);
  },
);
