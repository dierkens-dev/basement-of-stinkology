import { loadRuntime } from "./runtime";

export type WiremockRequest = {
  request: {
    url: string;
    absoluteUrl?: string;
    method: string;
    body?: string;
    bodyAsBase64?: string;
    headers?: Record<string, unknown>;
  };
  response?: {
    status?: number;
  };
};

export type MailjetMessage = {
  to: string;
  subject: string;
  text: string;
  status: number;
};

export async function resetWiremockJournal() {
  const runtime = loadRuntime();
  const reset = await fetch(`${runtime.wiremockUrl}/__admin/mappings/reset`, {
    method: "POST",
  });
  if (!reset.ok) {
    throw new Error(`WireMock mapping reset failed: ${reset.status}`);
  }
  const response = await fetch(`${runtime.wiremockUrl}/__admin/requests`, {
    method: "DELETE",
  });
  if (!response.ok) {
    throw new Error(`WireMock reset failed: ${response.status}`);
  }
}

export async function getWiremockRequests(): Promise<WiremockRequest[]> {
  const runtime = loadRuntime();
  const response = await fetch(`${runtime.wiremockUrl}/__admin/requests`);
  if (!response.ok) {
    throw new Error(`WireMock journal failed: ${response.status}`);
  }
  const payload = (await response.json()) as { requests?: WiremockRequest[] };
  return payload.requests ?? [];
}

export async function addWiremockStub(mapping: unknown) {
  const runtime = loadRuntime();
  const response = await fetch(`${runtime.wiremockUrl}/__admin/mappings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(mapping),
  });
  if (!response.ok) {
    throw new Error(`WireMock stub failed: ${response.status}`);
  }
}

function requestBodyText(entry: WiremockRequest) {
  if (typeof entry.request.body === "string" && entry.request.body.length) {
    return entry.request.body;
  }
  if (entry.request.bodyAsBase64) {
    return Buffer.from(entry.request.bodyAsBase64, "base64").toString("utf8");
  }
  return "";
}

function requestPathname(url: string) {
  try {
    return new URL(url, "http://wiremock.local").pathname;
  } catch {
    return url;
  }
}

export async function getMailjetMessages(): Promise<MailjetMessage[]> {
  const requests = await getWiremockRequests();
  return requests.flatMap((entry) => {
    if (
      entry.request.method.toUpperCase() !== "POST" ||
      requestPathname(entry.request.url) !== "/v3.1/send"
    ) {
      return [];
    }
    try {
      const payload = JSON.parse(requestBodyText(entry)) as {
        Messages?: Array<{
          To?: Array<{ Email?: string }>;
          Subject?: string;
          TextPart?: string;
        }>;
      };
      const message = payload.Messages?.[0];
      if (!message) return [];
      return [
        {
          to: message.To?.[0]?.Email ?? "",
          subject: message.Subject ?? "",
          text: message.TextPart ?? "",
          status: entry.response?.status ?? 0,
        },
      ];
    } catch {
      return [];
    }
  });
}

export function extractActionLink(text: string) {
  const match = text.match(
    /https?:\/\/[^\s]+(?:\/users\/profile\/action|\/password-update)\?[^\s]+/,
  );
  if (!match) {
    throw new Error(`No action link found in email text: ${text}`);
  }
  return match[0].replace(/[.)\]]+$/, "");
}
