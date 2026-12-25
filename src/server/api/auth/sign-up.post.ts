import { z } from "zod";
import { emailSchema, passwordSchema } from "~/features/forms";

export const schema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type SignUpErrors = z.inferFlattenedErrors<typeof schema>;

export default defineEventHandler(() => {
  throw createError({
    statusCode: 403,
    statusMessage: "Invite Only",
    data: {
      fieldErrors: {},
      formErrors: [
        "Accounts are invite-only. Ask a group admin for an invitation.",
      ],
    },
  });
});
