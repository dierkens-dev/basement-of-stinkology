import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmailInvitation, sendEmailVerification } from "~/utils/email.util";

const { generateEmailVerificationLink, generateSignInWithEmailLink, sendMail } =
  vi.hoisted(() => ({
    generateEmailVerificationLink: vi.fn(),
    generateSignInWithEmailLink: vi.fn(),
    sendMail: vi.fn(),
  }));

vi.mock("~/services/firebase-admin.server", () => ({
  adminAuth: {
    generateEmailVerificationLink,
    generateSignInWithEmailLink,
  },
}));

vi.mock("~/services/nodemailer", () => ({
  transport: { sendMail },
}));

const ENV_KEYS = [
  "AUTH_ORIGIN",
  "BOS_MAILJET_API_KEY",
  "BOS_MAILJET_API_SECRET",
  "BOS_EMAIL_LOG_LINK",
] as const;

const originalEnv = Object.fromEntries(
  ENV_KEYS.map((key) => [key, process.env[key]]),
);

function setSmtpConfigured(configured: boolean) {
  if (configured) {
    vi.stubEnv("BOS_MAILJET_API_KEY", "test-key");
    vi.stubEnv("BOS_MAILJET_API_SECRET", "test-secret");
  } else {
    vi.stubEnv("BOS_MAILJET_API_KEY", "");
    vi.stubEnv("BOS_MAILJET_API_SECRET", "");
  }
}

function clearOrigin() {
  delete process.env.AUTH_ORIGIN;
}

describe("sendEmailVerification", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
    clearOrigin();
    setSmtpConfigured(true);
    generateEmailVerificationLink.mockReset();
    generateSignInWithEmailLink.mockReset();
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    generateEmailVerificationLink.mockResolvedValue(
      "https://basement-of-stinkology.firebaseapp.com/__/auth/action?mode=verifyEmail&token=abc",
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses AUTH_ORIGIN as the link origin and sends the email", async () => {
    vi.stubEnv("AUTH_ORIGIN", "https://app.example.com");

    await sendEmailVerification("person@example.com", "ignored-host");

    expect(generateEmailVerificationLink).toHaveBeenCalledWith(
      "person@example.com",
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "person@example.com",
        subject: "Verify your email for the Basement of Stinkology",
        text: expect.stringContaining(
          "https://app.example.com/users/profile/action?mode=verifyEmail&token=abc",
        ),
      }),
    );
  });

  it("uses only the host when AUTH_ORIGIN includes a path", async () => {
    vi.stubEnv("AUTH_ORIGIN", "https://app.example.com/api/auth");

    await sendEmailVerification("person@example.com");

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "https://app.example.com/users/profile/action?mode=verifyEmail&token=abc",
        ),
      }),
    );
    expect(sendMail.mock.calls[0][0].text).not.toContain("/api/auth");
  });

  it("builds an https origin when AUTH_ORIGIN has no protocol", async () => {
    vi.stubEnv("AUTH_ORIGIN", "app.example.com");

    await sendEmailVerification("person@example.com");

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "https://app.example.com/users/profile/action",
        ),
      }),
    );
  });

  it("allows loopback request hosts without AUTH_ORIGIN and uses http", async () => {
    await sendEmailVerification("person@example.com", "localhost:3001");

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "http://localhost:3001/users/profile/action?mode=verifyEmail&token=abc",
        ),
      }),
    );
  });

  it.each(["127.0.0.1:3000", "[::1]:3000"])(
    "treats %s as a local loopback host",
    async (host) => {
      generateEmailVerificationLink.mockResolvedValue(
        "https://localhost:3000/__/auth/action?mode=verifyEmail&token=abc",
      );

      await sendEmailVerification("person@example.com", host);

      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          text: expect.stringContaining(
            `http://${host}/users/profile/action?mode=verifyEmail&token=abc`,
          ),
        }),
      );
    },
  );

  it("preserves non-Firebase action paths", async () => {
    generateEmailVerificationLink.mockResolvedValue(
      "https://firebase.example/custom/action?mode=verifyEmail&oobCode=abc",
    );

    await sendEmailVerification("person@example.com", "localhost:3001");

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "http://localhost:3001/custom/action?mode=verifyEmail&oobCode=abc",
        ),
      }),
    );
    expect(sendMail.mock.calls[0][0].text).not.toContain(
      "/users/profile/action",
    );
  });

  it("rejects a non-local request host when AUTH_ORIGIN is unset", async () => {
    await expect(
      sendEmailVerification("person@example.com", "example.com"),
    ).rejects.toThrow("AUTH_ORIGIN should be set");
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("rejects when neither AUTH_ORIGIN nor request host is available", async () => {
    await expect(sendEmailVerification("person@example.com")).rejects.toThrow(
      "AUTH_ORIGIN should be set",
    );
  });

  it("logs a redacted link when SMTP is unset locally", async () => {
    setSmtpConfigured(false);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    await sendEmailVerification("person@example.com", "localhost:3000");

    expect(sendMail).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith(
      "[email] SMTP not configured; logging email instead of sending",
      expect.objectContaining({
        to: "person@example.com",
        link: "[redacted]",
      }),
    );
  });

  it("logs the link locally only when BOS_EMAIL_LOG_LINK is true", async () => {
    setSmtpConfigured(false);
    vi.stubEnv("BOS_EMAIL_LOG_LINK", "true");
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);

    await sendEmailVerification("person@example.com", "localhost:3000");

    expect(info).toHaveBeenCalledWith(
      "[email] SMTP not configured; logging email instead of sending",
      expect.objectContaining({
        link: "http://localhost:3000/users/profile/action?mode=verifyEmail&token=abc",
      }),
    );
  });

  it("fails when SMTP is unset for a non-local origin", async () => {
    setSmtpConfigured(false);
    vi.stubEnv("AUTH_ORIGIN", "https://app.example.com");

    await expect(sendEmailVerification("person@example.com")).rejects.toThrow(
      "SMTP credentials are not configured",
    );
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("sendEmailInvitation", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
    clearOrigin();
    setSmtpConfigured(true);
    generateEmailVerificationLink.mockReset();
    generateSignInWithEmailLink.mockReset();
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    generateSignInWithEmailLink.mockResolvedValue(
      "https://basement-of-stinkology.firebaseapp.com/__/auth/action?mode=signIn&oobCode=xyz",
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes the configured origin to Firebase and appends the email param", async () => {
    vi.stubEnv("AUTH_ORIGIN", "https://app.example.com");

    await sendEmailInvitation("invitee@example.com");

    expect(generateSignInWithEmailLink).toHaveBeenCalledWith(
      "invitee@example.com",
      {
        url: "https://app.example.com/",
        handleCodeInApp: false,
      },
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "invitee@example.com",
        subject: "You've been invited to the Basement of Stinkology",
        text: expect.stringContaining(
          "https://app.example.com/users/profile/action?mode=signIn&oobCode=xyz&email=invitee%40example.com",
        ),
      }),
    );
  });

  it("uses the local loopback origin for local invitations", async () => {
    await sendEmailInvitation("invitee@example.com", "localhost:3001");

    expect(generateSignInWithEmailLink).toHaveBeenCalledWith(
      "invitee@example.com",
      { url: "http://localhost:3001/", handleCodeInApp: false },
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(
          "http://localhost:3001/users/profile/action?mode=signIn&oobCode=xyz&email=invitee%40example.com",
        ),
      }),
    );
  });
});
