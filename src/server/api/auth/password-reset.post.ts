import { passwordResetPostSchema } from "~/features/auth";
import { getSafeErrorLabel, sendPasswordReset } from "~/utils/email.util";

export default defineValidatedEventHandler(
  passwordResetPostSchema,
  async (event) => {
    const { email } = await readBody(event);

    try {
      await sendPasswordReset(email, getRequestHost(event));
    } catch (error) {
      console.error("password-reset send failed", getSafeErrorLabel(error));
    }

    sendNoContent(event);
  },
);
