import { z } from "zod";
import { emailSchema } from "~/features/forms";

export const signInLinkPostSchema = z.object({
  email: emailSchema,
  callbackUrl: z
    .string()
    .refine((value) => value.startsWith("/") && !value.startsWith("//"), {
      message: "Must be a local path.",
    })
    .optional(),
});

export type SignInLinkPostBody = z.infer<typeof signInLinkPostSchema>;
export type SignInLinkPostErrors = z.inferFlattenedErrors<
  typeof signInLinkPostSchema
>;
