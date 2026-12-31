import { adminAuth } from "~/services/firebase-admin.server";
import { sendMailjetEmail } from "~/services/mailjet.server";
import { safeLocalCallbackUrl } from "~/utils/callback-url.util";
import { normalizeEmail } from "~/utils/email-address.util";
import {
  isLoopbackHostname,
  resolveFirebaseAuthEmulatorHost,
} from "~/utils/loopback-url.util";

function resolveEmailOrigin(requestHost?: string) {
  const configured = process.env.AUTH_ORIGIN;
  const rawOrigin = configured || requestHost;

  if (!rawOrigin) {
    throw new Error("AUTH_ORIGIN should be set to build email links.");
  }

  const hasProtocol = /^https?:\/\//i.test(rawOrigin);
  const parsed = new URL(hasProtocol ? rawOrigin : `https://${rawOrigin}`);
  const isLocal = isLoopbackHostname(parsed.hostname);

  if (!configured && !isLocal) {
    throw new Error(
      "AUTH_ORIGIN should be set to build email links outside localhost.",
    );
  }

  return {
    protocol: hasProtocol
      ? (parsed.protocol as "http:" | "https:")
      : isLocal
        ? "http:"
        : "https:",
    host: parsed.host,
    isLocal,
  };
}

function applyEmailOrigin(link: string, requestHost?: string) {
  const origin = resolveEmailOrigin(requestHost);
  const url = new URL(link);
  const sourceHost = url.host;
  const sourcePath = url.pathname;
  const emulator = resolveFirebaseAuthEmulatorHost();

  url.protocol = origin.protocol;
  url.host = origin.host;

  if (sourcePath === "/__/auth/action") {
    url.pathname = "/users/profile/action";
  } else if (
    sourcePath === "/emulator/action" &&
    emulator &&
    sourceHost === `${emulator.host}:${emulator.port}`
  ) {
    url.pathname = "/users/profile/action";
  }

  return { url, isLocal: origin.isLocal };
}

function isMailjetConfigured() {
  return Boolean(
    process.env.BOS_MAILJET_API_KEY && process.env.BOS_MAILJET_API_SECRET,
  );
}

async function sendAuthEmail({
  to,
  subject,
  text,
  link,
  isLocal,
}: {
  to: string;
  subject: string;
  text: string;
  link: string;
  isLocal: boolean;
}) {
  if (!isMailjetConfigured()) {
    if (isLocal) {
      console.info(
        "[email] Mailjet not configured; logging email instead of sending",
        {
          to,
          subject,
          link: process.env.BOS_EMAIL_LOG_LINK === "true" ? link : "[redacted]",
        },
      );
      return;
    }

    throw new Error(
      "Mailjet credentials are not configured: set BOS_MAILJET_API_KEY and BOS_MAILJET_API_SECRET.",
    );
  }

  return sendMailjetEmail({
    to,
    subject,
    text,
  });
}

export async function sendEmailVerification(
  email: string,
  requestHost?: string,
) {
  const emailVerificationLink =
    await adminAuth.generateEmailVerificationLink(email);
  const { url, isLocal } = applyEmailOrigin(emailVerificationLink, requestHost);
  const subject = "Verify your email for the Basement of Stinkology";

  return sendAuthEmail({
    to: email,
    subject,
    link: url.toString(),
    isLocal,
    text: `Hello!\n\nPlease verify your email by clicking on the following link:\n\n${url.toString()}\n\nThanks!\n\nThe Basement of Stinkology Team`,
  });
}

export function getSafeErrorLabel(error: unknown): string {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }

  if (error instanceof Error && error.name) {
    return error.name;
  }

  return "unknown";
}

export async function sendSignInLink(
  email: string,
  requestHost?: string,
  callbackUrl?: string,
) {
  const normalizedEmail = normalizeEmail(email);
  const origin = resolveEmailOrigin(requestHost);
  const signInWithEmailLink = await adminAuth.generateSignInWithEmailLink(
    normalizedEmail,
    {
      url: `${origin.protocol}//${origin.host}/`,
      handleCodeInApp: false,
    },
  );
  const { url, isLocal } = applyEmailOrigin(signInWithEmailLink, requestHost);
  url.searchParams.set("email", normalizedEmail);

  const safeCallbackUrl = safeLocalCallbackUrl(callbackUrl);

  if (safeCallbackUrl) {
    url.searchParams.set("callbackUrl", safeCallbackUrl);
  }

  return sendAuthEmail({
    to: normalizedEmail,
    subject: "Sign in to Basement of Stinkology",
    link: url.toString(),
    isLocal,
    text: `Hello,\n\nUse this link to sign in to Basement of Stinkology:\n\n${url.toString()}\n\nThis link can only be used once and expires soon. If you didn't request this, you can ignore this email.\n\nThanks,\nYour Basement of Stinkology team`,
  });
}

export async function sendPasswordReset(email: string, requestHost?: string) {
  const normalizedEmail = normalizeEmail(email);
  const origin = resolveEmailOrigin(requestHost);
  const passwordResetLink = await adminAuth.generatePasswordResetLink(
    normalizedEmail,
    {
      url: `${origin.protocol}//${origin.host}/`,
      handleCodeInApp: false,
    },
  );
  const { url, isLocal } = applyEmailOrigin(passwordResetLink, requestHost);

  return sendAuthEmail({
    to: normalizedEmail,
    subject: "Reset your password for Basement of Stinkology",
    link: url.toString(),
    isLocal,
    text: `Hello,\n\nFollow this link to reset your Basement of Stinkology password for your ${normalizedEmail} account.\n\n${url.toString()}\n\nIf you didn't ask to reset your password, you can ignore this email.\n\nThanks,\nYour Basement of Stinkology team`,
  });
}

export async function sendEmailInvitation(email: string, requestHost?: string) {
  const origin = resolveEmailOrigin(requestHost);
  const signInWithEmailLink = await adminAuth.generateSignInWithEmailLink(
    email,
    {
      url: `${origin.protocol}//${origin.host}/`,
      handleCodeInApp: false,
    },
  );
  const { url, isLocal } = applyEmailOrigin(signInWithEmailLink, requestHost);
  url.searchParams.set("email", email);
  const subject = "You've been invited to the Basement of Stinkology";

  return sendAuthEmail({
    to: email,
    subject,
    link: url.toString(),
    isLocal,
    text: `Hello!\n\nYou've been invited to the Basement of Stinkology. Please sign in with your email by clicking on the following link:\n\n${url.toString()}\n\nThanks!\n\nThe Basement of Stinkology Team`,
  });
}
