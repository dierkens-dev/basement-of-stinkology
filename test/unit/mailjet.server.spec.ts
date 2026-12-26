import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMailjetEmail } from "~/services/mailjet.server";

const fetchMock = vi.fn();

function mockResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  };
}

describe("sendMailjetEmail", () => {
  beforeEach(() => {
    vi.stubEnv("BOS_MAILJET_API_KEY", "test-key");
    vi.stubEnv("BOS_MAILJET_API_SECRET", "test-secret");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fails without credentials before making a request", async () => {
    vi.stubEnv("BOS_MAILJET_API_KEY", "");
    vi.stubEnv("BOS_MAILJET_API_SECRET", "");

    await expect(
      sendMailjetEmail({
        to: "person@example.com",
        subject: "Subject",
        text: "Body",
      }),
    ).rejects.toMatchObject({ code: "mailjet/not-configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the message payload to the Mailjet send API", async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, { Messages: [{ Status: "success" }] }),
    );

    await sendMailjetEmail({
      to: "person@example.com",
      subject: "Reset password",
      text: "Hello",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.mailjet.com/v3.1/send",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from("test-key:test-secret").toString("base64")}`,
          "Content-Type": "application/json",
        },
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toEqual({
      Messages: [
        {
          From: {
            Email: "noreply@basementofstinkology.app",
            Name: "Basement of Stinkology",
          },
          To: [{ Email: "person@example.com" }],
          Subject: "Reset password",
          TextPart: "Hello",
        },
      ],
    });
  });

  it("throws a safe error code on HTTP failures", async () => {
    fetchMock.mockResolvedValue(
      mockResponse(500, { ErrorMessage: "internal secret details" }),
    );

    await expect(
      sendMailjetEmail({
        to: "person@example.com",
        subject: "Subject",
        text: "Body",
      }),
    ).rejects.toMatchObject({ code: "mailjet/http-500" });
  });

  it("throws when Mailjet reports a non-success message status", async () => {
    fetchMock.mockResolvedValue(
      mockResponse(200, { Messages: [{ Status: "error" }] }),
    );

    await expect(
      sendMailjetEmail({
        to: "person@example.com",
        subject: "Subject",
        text: "Body",
      }),
    ).rejects.toMatchObject({ code: "mailjet/message-error" });
  });

  it("throws when the response has no success status", async () => {
    fetchMock.mockResolvedValue(mockResponse(200, {}));

    await expect(
      sendMailjetEmail({
        to: "person@example.com",
        subject: "Subject",
        text: "Body",
      }),
    ).rejects.toMatchObject({ code: "mailjet/message-unknown" });
  });
});
