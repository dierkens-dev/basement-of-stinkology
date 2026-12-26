import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (event: unknown) => unknown;

const findUserByEmail = vi.hoisted(() => vi.fn());
const sendSignInLink = vi.hoisted(() => vi.fn());
const sendPasswordReset = vi.hoisted(() => vi.fn());
const getSafeErrorLabel = vi.hoisted(() => vi.fn(() => "test-error"));
const readBody = vi.hoisted(() => vi.fn());
const sendNoContent = vi.hoisted(() => vi.fn());

async function loadHandler(path: string): Promise<Handler> {
  const module = await import(path);
  return module.default as unknown as Handler;
}

function stubServerGlobals() {
  vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
  vi.stubGlobal(
    "defineValidatedEventHandler",
    (_schema: unknown, handler: Handler) => handler,
  );
  vi.stubGlobal("readBody", readBody);
  vi.stubGlobal("getRequestHost", () => "localhost:3001");
  vi.stubGlobal("sendNoContent", sendNoContent);
  vi.stubGlobal(
    "createError",
    (input: { statusCode?: number; statusMessage?: string; data?: unknown }) =>
      Object.assign(new Error(input.statusMessage ?? "error"), {
        ...input,
        statusCode: input.statusCode,
      }),
  );
}

describe("sign-in-link endpoint", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("~/features/auth", () => ({
      signInLinkPostSchema: {},
      passwordResetPostSchema: {},
    }));
    vi.doMock("~/server/utils/existing-user.server", () => ({
      findUserByEmail,
    }));
    vi.doMock("~/utils/email.util", () => ({
      sendSignInLink,
      sendPasswordReset,
      getSafeErrorLabel,
    }));
    stubServerGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends a sign-in link to an existing account and returns 204", async () => {
    const handler = await loadHandler("~/server/api/auth/sign-in-link.post");
    findUserByEmail.mockResolvedValue({ email: "Friend@Example.com" });
    readBody.mockResolvedValue({
      email: "friend@example.com",
      callbackUrl: "/movies",
    });
    sendSignInLink.mockResolvedValue(undefined);

    await handler({});

    expect(findUserByEmail).toHaveBeenCalledWith("friend@example.com");
    expect(sendSignInLink).toHaveBeenCalledWith(
      "Friend@Example.com",
      "localhost:3001",
      "/movies",
    );
    expect(sendNoContent).toHaveBeenCalled();
  });

  it("returns neutral 204 for an unknown email without sending", async () => {
    const handler = await loadHandler("~/server/api/auth/sign-in-link.post");
    findUserByEmail.mockResolvedValue(null);
    readBody.mockResolvedValue({ email: "missing@example.com" });

    await handler({});

    expect(sendSignInLink).not.toHaveBeenCalled();
    expect(sendNoContent).toHaveBeenCalled();
  });

  it("logs send failures safely and still returns neutral 204", async () => {
    const handler = await loadHandler("~/server/api/auth/sign-in-link.post");
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    findUserByEmail.mockResolvedValue({ email: "friend@example.com" });
    readBody.mockResolvedValue({ email: "friend@example.com" });
    sendSignInLink.mockRejectedValue(new Error("smtp down"));

    await handler({});

    expect(error).toHaveBeenCalledWith(
      "sign-in-link send failed",
      "test-error",
    );
    expect(sendNoContent).toHaveBeenCalled();
  });

  it("propagates lookup failures instead of returning 204", async () => {
    const handler = await loadHandler("~/server/api/auth/sign-in-link.post");
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    findUserByEmail.mockRejectedValue(new Error("database unavailable"));
    readBody.mockResolvedValue({ email: "friend@example.com" });

    await expect(handler({})).rejects.toThrow("database unavailable");

    expect(sendSignInLink).not.toHaveBeenCalled();
    expect(sendNoContent).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("password-reset endpoint", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("~/features/auth", () => ({
      passwordResetPostSchema: {},
      signInLinkPostSchema: {},
    }));
    vi.doMock("~/utils/email.util", () => ({
      sendSignInLink,
      sendPasswordReset,
      getSafeErrorLabel,
    }));
    stubServerGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends a reset link and returns 204", async () => {
    const handler = await loadHandler("~/server/api/auth/password-reset.post");
    readBody.mockResolvedValue({ email: "friend@example.com" });
    sendPasswordReset.mockResolvedValue(undefined);

    await handler({});

    expect(sendPasswordReset).toHaveBeenCalledWith(
      "friend@example.com",
      "localhost:3001",
    );
    expect(sendNoContent).toHaveBeenCalled();
  });

  it("logs failures safely and still returns neutral 204", async () => {
    const handler = await loadHandler("~/server/api/auth/password-reset.post");
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    readBody.mockResolvedValue({ email: "unknown@example.com" });
    sendPasswordReset.mockRejectedValue(new Error("not found"));

    await handler({});

    expect(error).toHaveBeenCalledWith(
      "password-reset send failed",
      "test-error",
    );
    expect(sendNoContent).toHaveBeenCalled();
  });
});
