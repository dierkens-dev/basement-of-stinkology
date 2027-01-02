import { expect } from "@playwright/test";
import { getMailjetMessages, type MailjetMessage } from "./wiremock";

export async function waitForMailjetMessage(
  to: string,
  options: { status?: number } = {},
): Promise<MailjetMessage> {
  let match: MailjetMessage | undefined;
  const missingMessage = `No Mailjet message for ${to}${
    options.status === undefined ? "" : ` with status ${options.status}`
  }`;
  try {
    await expect
      .poll(async () => {
        const messages = await getMailjetMessages();
        match = messages.find(
          (message) =>
            message.to === to &&
            (options.status === undefined || message.status === options.status),
        );
        return Boolean(match);
      })
      .toBe(true);
  } catch {
    throw new Error(missingMessage);
  }
  if (!match) throw new Error(missingMessage);
  return match;
}
