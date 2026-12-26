import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (event: { path: string }) => Promise<unknown>;

const checkActionCode = vi.hoisted(() => vi.fn());
const applyActionCode = vi.hoisted(() => vi.fn());
const sendRedirect = vi.hoisted(() => vi.fn());
const getErrorMessage = vi.hoisted(() => vi.fn());
const authMock = vi.hoisted(() => ({ kind: "firebase-client-auth" }));
const prisma = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
}));

class MockFirebaseError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function loadHandler(): Promise<Handler> {
  const module = await import("~/server/routes/users/profile/action.get");
  return module.default as unknown as Handler;
}

describe("profile action route", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.doMock("firebase/app", () => ({ FirebaseError: MockFirebaseError }));
    vi.doMock("firebase/auth", () => ({
      checkActionCode,
      applyActionCode,
    }));
    vi.doMock("~/features/auth", () => ({
      auth: authMock,
      getErrorMessage,
    }));
    vi.doMock("~/services/prisma.server", () => ({ prisma }));

    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal("sendRedirect", sendRedirect);
    vi.stubGlobal(
      "createError",
      (input: { statusCode?: number; statusMessage?: string }) =>
        Object.assign(new Error(input.statusMessage ?? "error"), input),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("verifies an existing email after lookup, applies the code, updates, and redirects", async () => {
    const handler = await loadHandler();
    const event = {
      path: "/users/profile/action?oobCode=abc&mode=verifyEmail",
    };
    checkActionCode.mockResolvedValue({
      data: { email: "Person@Example.com" },
    });
    applyActionCode.mockResolvedValue(undefined);
    prisma.user.findFirst.mockResolvedValue({
      id: "user-1",
      email: "Person@Example.com",
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      emailVerified: true,
    });

    await handler(event);

    expect(checkActionCode).toHaveBeenCalledWith(authMock, "abc");
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { email: { equals: "person@example.com", mode: "insensitive" } },
    });
    expect(applyActionCode).toHaveBeenCalledWith(authMock, "abc");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { emailVerified: true },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(sendRedirect).toHaveBeenCalledWith(
      event,
      "/email-verified?email=person%40example.com",
    );

    const checkOrder = checkActionCode.mock.invocationCallOrder[0];
    const findOrder = prisma.user.findFirst.mock.invocationCallOrder[0];
    const applyOrder = applyActionCode.mock.invocationCallOrder[0];
    const updateOrder = prisma.user.update.mock.invocationCallOrder[0];
    expect(checkOrder).toBeLessThan(findOrder);
    expect(findOrder).toBeLessThan(applyOrder);
    expect(applyOrder).toBeLessThan(updateOrder);
  });

  it("escapes wildcard emails and rejects mismatched lookup rows", async () => {
    const handler = await loadHandler();
    const event = {
      path: "/users/profile/action?oobCode=abc&mode=verifyEmail",
    };
    checkActionCode.mockResolvedValue({
      data: { email: "A_b@Example.com" },
    });
    prisma.user.findFirst.mockResolvedValue({
      id: "user-2",
      email: "axb@example.com",
    });

    await handler(event);

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: {
          equals: "a\\_b@example.com",
          mode: "insensitive",
        },
      },
    });
    expect(applyActionCode).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(sendRedirect).toHaveBeenCalledWith(
      event,
      "/sign-in?error=InviteRequired",
    );
  });

  it("redirects invite-required without applying or creating when user is missing", async () => {
    const handler = await loadHandler();
    const event = {
      path: "/users/profile/action?oobCode=abc&mode=verifyEmail",
    };
    checkActionCode.mockResolvedValue({
      data: { email: "missing@example.com" },
    });
    prisma.user.findFirst.mockResolvedValue(null);

    await handler(event);

    expect(applyActionCode).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(sendRedirect).toHaveBeenCalledWith(
      event,
      "/sign-in?error=InviteRequired",
    );
  });

  it("redirects invite-required without applying or looking up when action has no email", async () => {
    const handler = await loadHandler();
    const event = {
      path: "/users/profile/action?oobCode=abc&mode=verifyEmail",
    };
    checkActionCode.mockResolvedValue({ data: {} });

    await handler(event);

    expect(applyActionCode).not.toHaveBeenCalled();
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(sendRedirect).toHaveBeenCalledWith(
      event,
      "/sign-in?error=InviteRequired",
    );
  });

  it("keeps invalid action code error mapping and signIn redirect behavior", async () => {
    const handler = await loadHandler();
    const verifyEvent = {
      path: "/users/profile/action?oobCode=bad&mode=verifyEmail",
    };
    checkActionCode.mockRejectedValue(
      new MockFirebaseError("auth/invalid-action-code", "invalid"),
    );
    getErrorMessage.mockReturnValue("Invalid action code");

    await expect(handler(verifyEvent)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Invalid action code",
    });
    expect(applyActionCode).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();

    const signInEvent = {
      path: "/users/profile/action?oobCode=xyz&mode=signIn",
    };
    await handler(signInEvent);
    expect(sendRedirect).toHaveBeenCalledWith(
      signInEvent,
      "/sign-in-with-email?oobCode=xyz&mode=signIn",
    );
    expect(checkActionCode).toHaveBeenCalledTimes(1);
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
});
