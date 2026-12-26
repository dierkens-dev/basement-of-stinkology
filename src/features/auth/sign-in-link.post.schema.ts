import { z } from "zod";
import { emailSchema } from "~/features/forms";
import { safeLocalCallbackUrl } from "~/utils/callback-url.util";

export const signInLinkPostSchema = z.object({
  email: emailSchema,
  callbackUrl: z
    .string()
    .refine((value) => safeLocalCallbackUrl(value) === value, {
      message: "Must be a local path.",
    })
    .optional(),
});

export type SignInLinkPostBody = z.infer<typeof signInLinkPostSchema>;
export type SignInLinkPostErrors = z.inferFlattenedErrors<
  typeof signInLinkPostSchema
>;
