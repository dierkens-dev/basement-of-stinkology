import { adminAuth } from "~/services/firebase-admin.server";
import { transport } from "~/services/nodemailer";

function isSmtpConfigured() {
  return Boolean(
    process.env.BOS_MAILJET_API_KEY && process.env.BOS_MAILJET_API_SECRET,
  );
}

function logEmailFallback(to: string, subject: string, link: string) {
  console.info(
    "[email] SMTP not configured; logging email instead of sending",
    {
      to,
      subject,
      link,
    },
  );
}

export async function sendEmailVerification(email: string, host: string) {
  const emailVerificationLink =
    await adminAuth.generateEmailVerificationLink(email);

  const url = new URL(emailVerificationLink);
  url.host = host;

  if (host.startsWith("localhost")) {
    url.protocol = "http";
  }

  const subject = "Verify your email for the Basement of Stinkology";

  if (!isSmtpConfigured()) {
    if (host.startsWith("localhost")) {
      logEmailFallback(email, subject, url.toString());
      return;
    }

    throw new Error(
      "SMTP credentials are not configured: set BOS_MAILJET_API_KEY and BOS_MAILJET_API_SECRET.",
    );
  }

  return transport.sendMail({
    from: "Basement of Stinkology noreply@basementofstinkology.app",
    to: email,
    subject,
    text: `Hello!\n\nPlease verify your email by clicking on the following link:\n\n${url.toString()}\n\nThanks!\n\nThe Basement of Stinkology Team`,
  });
}

export async function sendEmailInvitation(email: string, host: string) {
  const signInWithEmailLink = await adminAuth.generateSignInWithEmailLink(
    email,
    {
      url: `https://${host}/`,
      handleCodeInApp: false,
    },
  );

  const url = new URL(signInWithEmailLink);
  url.host = host;

  if (host.startsWith("localhost")) {
    url.protocol = "http";
  }

  url.searchParams.set("email", email);

  const subject = "You've been invited to the Basement of Stinkology";

  if (!isSmtpConfigured()) {
    if (host.startsWith("localhost")) {
      logEmailFallback(email, subject, url.toString());
      return;
    }

    throw new Error(
      "SMTP credentials are not configured: set BOS_MAILJET_API_KEY and BOS_MAILJET_API_SECRET.",
    );
  }

  return transport.sendMail({
    from: "Basement of Stinkology noreply@basementofstinkology.app",
    to: email,
    subject,
    text: `Hello!\n\nYou've been invited to the Basement of Stinkology. Please sign in with your email by clicking on the following link:\n\n${url.toString()}\n\nThanks!\n\nThe Basement of Stinkology Team`,
  });
}
