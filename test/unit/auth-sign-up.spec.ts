import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (event: unknown) => unknown;

const createUserWithEmailAndPassword = vi.hoisted(() => vi.fn());
const sendEmailVerification = vi.hoisted(() => vi.fn());
const readBody = vi.hoisted(() => vi.fn());

async function loadHandler(): Promise<Handler> {
  const module = await import("~/server/api/auth/sign-up.post");
  return module.default as unknown as Handler;
}

describe("sign-up endpoint", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.doMock("firebase/auth", () => ({
      createUserWithEmailAndPassword,
    }));
    vi.doMock("~/features/auth", () => ({ auth: {} }));
    vi.doMock("~/utils/email.util", () => ({ sendEmailVerification }));

    createUserWithEmailAndPassword.mockResolvedValue({ user: {} });
    sendEmailVerification.mockResolvedValue(undefined);
    readBody.mockResolvedValue({
      email: "new@example.com",
      password: "password123",
    });

    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal(
      "defineValidatedEventHandler",
      (_schema: unknown, handler: Handler) => handler,
    );
    vi.stubGlobal("readBody", readBody);
    vi.stubGlobal("getRequestHost", () => "localhost:3001");
    vi.stubGlobal(
      "createError",
      (input: {
        statusCode?: number;
        status?: number;
        statusMessage?: string;
        data?: unknown;
      }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), {
          ...input,
          statusCode: input.statusCode ?? input.status,
        }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("rejects sign-up with invite-only error and no Firebase or email side effects", async () => {
    const handler = await loadHandler();

    await expect(
      Promise.resolve().then(() => handler({})),
    ).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Invite Only",
      data: {
        fieldErrors: {},
        formErrors: [
          "Accounts are invite-only. Ask a group admin for an invitation.",
        ],
      },
    });
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(sendEmailVerification).not.toHaveBeenCalled();
  });
});
