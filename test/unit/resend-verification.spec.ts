import { FirebaseError } from "firebase-admin/app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type HandlerEvent = {
  context: {
    user: {
      id: string;
      email: string;
      emailVerified?: boolean;
    };
  };
};

type Handler = (event: HandlerEvent) => Promise<{ sent: boolean }>;

const sendEmailVerification = vi.hoisted(() => vi.fn());

function createContext(
  overrides: Partial<HandlerEvent["context"]["user"]> = {},
) {
  return {
    context: {
      user: {
        id: "user-1",
        email: "person@example.com",
        emailVerified: false,
        ...overrides,
      },
    },
  };
}

async function loadHandler(): Promise<Handler> {
  const module = await import("~/server/api/users/me/resend-verification.post");
  return module.default as unknown as Handler;
}

describe("resend verification endpoint", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-24T12:00:00Z"));
    sendEmailVerification.mockReset();
    sendEmailVerification.mockResolvedValue(undefined);

    vi.doMock("~/utils/email.util", () => ({
      sendEmailVerification,
    }));

    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal(
      "createError",
      (input: { statusCode: number; statusMessage: string }) =>
        Object.assign(new Error(input.statusMessage), input),
    );
    vi.stubGlobal("getRequestHost", () => "localhost:3001");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends a verification email for an unverified user", async () => {
    const handler = await loadHandler();

    await expect(
      handler(createContext() as unknown as HandlerEvent),
    ).resolves.toEqual({ sent: true });
    expect(sendEmailVerification).toHaveBeenCalledWith(
      "person@example.com",
      "localhost:3001",
    );
  });

  it("skips sending for a verified user", async () => {
    const handler = await loadHandler();

    await expect(
      handler(
        createContext({ emailVerified: true }) as unknown as HandlerEvent,
      ),
    ).resolves.toEqual({ sent: false });
    expect(sendEmailVerification).not.toHaveBeenCalled();
  });

  it("returns 429 inside the 60 second cooldown", async () => {
    const handler = await loadHandler();
    const event = createContext() as unknown as HandlerEvent;

    await handler(event);
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 429 });
    expect(sendEmailVerification).toHaveBeenCalledTimes(1);
  });

  it("allows another resend after the cooldown expires", async () => {
    const handler = await loadHandler();
    const event = createContext() as unknown as HandlerEvent;

    await handler(event);
    vi.advanceTimersByTime(60_000);
    await expect(handler(event)).resolves.toEqual({ sent: true });
    expect(sendEmailVerification).toHaveBeenCalledTimes(2);
  });

  it("maps Firebase quota errors to 429", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendEmailVerification.mockRejectedValue(
      new FirebaseError({
        code: "auth/too-many-requests",
        message: "quota",
      }),
    );
    const handler = await loadHandler();

    await expect(
      handler(createContext() as unknown as HandlerEvent),
    ).rejects.toMatchObject({
      statusCode: 429,
      statusMessage: "Couldn't send verification email.",
    });
  });

  it("maps other Firebase errors to 502", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendEmailVerification.mockRejectedValue(
      new FirebaseError({
        code: "auth/user-not-found",
        message: "missing",
      }),
    );
    const handler = await loadHandler();

    await expect(
      handler(createContext() as unknown as HandlerEvent),
    ).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: "Couldn't send verification email.",
    });
  });

  it("maps unexpected errors to 502", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    sendEmailVerification.mockRejectedValue(new Error("smtp down"));
    const handler = await loadHandler();

    await expect(
      handler(createContext() as unknown as HandlerEvent),
    ).rejects.toMatchObject({
      statusCode: 502,
      statusMessage: "Couldn't send verification email.",
    });
  });

  it("logs only the email domain on send failure", async () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    sendEmailVerification.mockRejectedValue(new Error("smtp down"));
    const handler = await loadHandler();

    await expect(
      handler(createContext() as unknown as HandlerEvent),
    ).rejects.toThrow("Couldn't send verification email.");
    expect(error).toHaveBeenCalledWith(
      "[auth] resend verification email failed",
      expect.objectContaining({ emailDomain: "example.com" }),
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain(
      "person@example.com",
    );
  });
});
