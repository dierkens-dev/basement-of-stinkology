import { resolveLoopbackUrlOverride } from "~/utils/loopback-url.util";

const MAILJET_SEND_ENDPOINT = "https://api.mailjet.com/v3.1/send";

export function resolveMailjetEndpoint(env: NodeJS.ProcessEnv = process.env) {
  return (
    resolveLoopbackUrlOverride("BOS_MAILJET_API_URL", env)
      ?.toString()
      .replace(/\/+$/, "") ?? MAILJET_SEND_ENDPOINT
  );
}

type MailjetSendResponse = {
  Messages?: Array<{
    Status?: string;
  }>;
};

function mailjetError(message: string, code: string) {
  return Object.assign(new Error(message), { code });
}

export async function sendMailjetEmail({
  to,
  subject,
  text,
}: {
  to: string;
  subject: string;
  text: string;
}) {
  const apiKey = process.env.BOS_MAILJET_API_KEY;
  const apiSecret = process.env.BOS_MAILJET_API_SECRET;

  if (!apiKey || !apiSecret) {
    throw mailjetError(
      "Mailjet credentials are not configured: set BOS_MAILJET_API_KEY and BOS_MAILJET_API_SECRET.",
      "mailjet/not-configured",
    );
  }

  const authorization = Buffer.from(`${apiKey}:${apiSecret}`).toString(
    "base64",
  );
  const response = await fetch(resolveMailjetEndpoint(), {
    method: "POST",
    headers: {
      Authorization: `Basic ${authorization}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Messages: [
        {
          From: {
            Email: "noreply@basementofstinkology.app",
            Name: "Basement of Stinkology",
          },
          To: [{ Email: to }],
          Subject: subject,
          TextPart: text,
        },
      ],
    }),
  });

  let payload: MailjetSendResponse | null;

  try {
    payload = (await response.json()) as MailjetSendResponse;
  } catch {
    payload = null;
  }

  const status = payload?.Messages?.[0]?.Status;

  if (!response.ok) {
    throw mailjetError(
      `Mailjet API request failed (${response.status})`,
      `mailjet/http-${response.status}`,
    );
  }

  if (status !== "success") {
    throw mailjetError(
      `Mailjet rejected message (${status ?? "unknown"})`,
      `mailjet/message-${status ?? "unknown"}`,
    );
  }
}
