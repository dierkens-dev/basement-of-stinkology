import { adminAuth } from "~/services/firebase-admin.server";
import { transport } from "~/services/nodemailer";

function isLoopbackHostname(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();

  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1"
  );
}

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
  url.protocol = origin.protocol;
  url.host = origin.host;

  if (url.pathname === "/__/auth/action") {
    url.pathname = "/users/profile/action";
  }

  return { url, isLocal: origin.isLocal };
}

function isSmtpConfigured() {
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
  if (!isSmtpConfigured()) {
    if (isLocal) {
      console.info(
        "[email] SMTP not configured; logging email instead of sending",
        {
          to,
          subject,
          link: process.env.BOS_EMAIL_LOG_LINK === "true" ? link : "[redacted]",
        },
      );
      return;
    }

    throw new Error(
      "SMTP credentials are not configured: set BOS_MAILJET_API_KEY and BOS_MAILJET_API_SECRET.",
    );
  }

  return transport.sendMail({
    from: "Basement of Stinkology noreply@basementofstinkology.app",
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
