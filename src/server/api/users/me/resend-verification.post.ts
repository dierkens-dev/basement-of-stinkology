import { FirebaseError } from "firebase-admin/app";
import { sendEmailVerification } from "~/utils/email.util";

const RESEND_COOLDOWN_MS = 60_000;
const MAX_TRACKED_USERS = 10_000;
const lastResendByUser = new Map<string, number>();

function pruneCooldowns(now: number) {
  if (lastResendByUser.size < MAX_TRACKED_USERS) {
    return;
  }

  for (const [userId, sentAt] of lastResendByUser) {
    if (now - sentAt >= RESEND_COOLDOWN_MS) {
      lastResendByUser.delete(userId);
    }
  }

  while (lastResendByUser.size >= MAX_TRACKED_USERS) {
    const oldestUserId = lastResendByUser.keys().next().value;
    if (oldestUserId === undefined) {
      break;
    }
    lastResendByUser.delete(oldestUserId);
  }
}

export default defineEventHandler(async (event) => {
  const user = event.context.user as {
    id: string;
    email: string;
    emailVerified?: boolean;
  };

  if (user.emailVerified) {
    lastResendByUser.delete(user.id);
    return { sent: false };
  }

  const now = Date.now();
  const lastResend = lastResendByUser.get(user.id);

  if (lastResend && now - lastResend < RESEND_COOLDOWN_MS) {
    throw createError({
      statusCode: 429,
      statusMessage:
        "Please wait before requesting another verification email.",
    });
  }

  pruneCooldowns(now);
  lastResendByUser.set(user.id, now);

  try {
    await sendEmailVerification(user.email, getRequestHost(event));
  } catch (error) {
    console.error("[auth] resend verification email failed", {
      emailDomain: user.email.split("@")[1],
      code: (error as { code?: string }).code,
      error: error instanceof Error ? error.message : String(error),
    });

    if (error instanceof FirebaseError) {
      throw createError({
        statusCode: ["auth/too-many-requests", "auth/quota-exceeded"].includes(
          error.code,
        )
          ? 429
          : 502,
        statusMessage: "Couldn't send verification email.",
      });
    }

    throw createError({
      statusCode: 502,
      statusMessage: "Couldn't send verification email.",
    });
  }

  return { sent: true };
});
