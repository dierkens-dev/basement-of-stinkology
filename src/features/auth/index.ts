export { auth } from "./lib/firebase.lib";
export { passwordResetPostSchema } from "./password-reset.post.schema";
export type {
  PasswordResetPostBody,
  PasswordResetPostErrors,
} from "./password-reset.post.schema";
export { passwordUpdateSchema } from "./password-update.post.schema";
export type { PasswordUpdateErrors } from "./password-update.post.schema";
export { signInLinkPostSchema } from "./sign-in-link.post.schema";
export type {
  SignInLinkPostBody,
  SignInLinkPostErrors,
} from "./sign-in-link.post.schema";
export { getErrorMessage } from "./utils/firebase-errors.util";
