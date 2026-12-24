import { createUserWithEmailAndPassword } from "firebase/auth";
import { z } from "zod";
import { auth } from "~/features/auth";
import { emailSchema, passwordSchema } from "~/features/forms";
import { sendEmailVerification } from "~/utils/email.util";

const schema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type SignUpErrors = z.inferFlattenedErrors<typeof schema>;

export default defineValidatedEventHandler(
  schema,
  async (event): Promise<{ emailSent: boolean } | SignUpErrors> => {
    const { email, password } = await readBody(event);
    const host = getRequestHost(event);

    await createUserWithEmailAndPassword(auth, email, password);

    console.info("[auth] sign-up user created", {
      host,
      emailDomain: email.split("@")[1],
    });

    try {
      await sendEmailVerification(email, host);
      return { emailSent: true };
    } catch (error) {
      console.error("[auth] sign-up verification email failed", {
        host,
        emailDomain: email.split("@")[1],
        error:
          error instanceof Error
            ? {
                name: error.name,
                message: error.message,
                code: (error as { code?: string }).code,
              }
            : String(error),
      });
      return { emailSent: false };
    }
  },
);
