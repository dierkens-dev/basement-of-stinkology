import { FirebaseError } from "firebase-admin/app";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type HandlerEvent = {
  context: { user: { id: string } };
};

type Handler = (event: HandlerEvent) => Promise<unknown>;

const prisma = vi.hoisted(() => ({
  user: {
    create: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
    findFirstOrThrow: vi.fn(),
    delete: vi.fn(),
  },
  userWatchListMovie: {
    deleteMany: vi.fn(),
  },
  $transaction: vi.fn(),
}));

const adminAuth = vi.hoisted(() => ({
  getUserByEmail: vi.fn(),
  deleteUser: vi.fn(),
}));

const sendEmailInvitation = vi.hoisted(() => vi.fn());
const sendEmailVerification = vi.hoisted(() => vi.fn());
const getErrorMessage = vi.hoisted(() => vi.fn());
const readBody = vi.hoisted(() => vi.fn());
const getRouterParam = vi.hoisted(() => vi.fn());

async function loadHandler(path: string): Promise<Handler> {
  const module = await import(path);
  return module.default as unknown as Handler;
}

describe("admin user handlers", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.doMock("~/services/prisma.server", () => ({ prisma }));
    vi.doMock("~/services/firebase-admin.server", () => ({ adminAuth }));
    vi.doMock("~/utils/email.util", () => ({
      sendEmailInvitation,
      sendEmailVerification,
    }));
    vi.doMock("~/features/auth", () => ({ getErrorMessage }));

    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal(
      "defineValidatedEventHandler",
      (_schema: unknown, handler: Handler) => handler,
    );
    vi.stubGlobal("readBody", readBody);
    vi.stubGlobal("getRouterParam", getRouterParam);
    vi.stubGlobal("getRequestHost", () => "localhost:3000");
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

  it("invites a user with normalized email", async () => {
    const handler = await loadHandler("~/server/api/admin/users/index.post");
    const created = { id: "user-1", email: "person@example.com" };
    prisma.user.create.mockResolvedValue(created);
    sendEmailInvitation.mockResolvedValue(undefined);
    readBody.mockResolvedValue({
      email: " Person@Example.com ",
      role: "VIEWER",
    });

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).resolves.toEqual(created);
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: { email: "person@example.com", role: "VIEWER" },
    });
    expect(sendEmailInvitation).toHaveBeenCalledWith(
      "person@example.com",
      "localhost:3000",
    );
  });

  it("returns 400 form error for duplicate invite emails without sending or rollback", async () => {
    const handler = await loadHandler("~/server/api/admin/users/index.post");
    readBody.mockResolvedValue({
      email: "existing@example.com",
      role: "VIEWER",
    });

    for (const duplicateError of [
      { code: "P2002" },
      { cause: { code: "P2002" } },
    ]) {
      prisma.user.create.mockRejectedValueOnce(duplicateError);

      await expect(
        handler({ context: { user: { id: "admin-1" } } }),
      ).rejects.toMatchObject({
        statusCode: 400,
        statusMessage: "Bad Request",
        data: {
          fieldErrors: {},
          formErrors: ["Couldn't invite this user. Try again."],
        },
      });
    }

    expect(sendEmailInvitation).not.toHaveBeenCalled();
    expect(prisma.user.deleteMany).not.toHaveBeenCalled();
  });

  it("rolls back and returns 502 on generic invitation failure", async () => {
    const handler = await loadHandler("~/server/api/admin/users/index.post");
    const created = { id: "user-1", email: "person@example.com" };
    prisma.user.create.mockResolvedValue(created);
    prisma.user.deleteMany.mockResolvedValue({ count: 1 });
    sendEmailInvitation.mockRejectedValue(new Error("smtp down"));
    readBody.mockResolvedValue({ email: "person@example.com" });

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 502,
      data: {
        formErrors: ["Couldn't send the invitation email. Try again."],
      },
    });
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
    });
  });

  it("rolls back and returns 400 on Firebase Admin invitation error", async () => {
    const handler = await loadHandler("~/server/api/admin/users/index.post");
    const created = { id: "user-1", email: "person@example.com" };
    prisma.user.create.mockResolvedValue(created);
    prisma.user.deleteMany.mockResolvedValue({ count: 1 });
    getErrorMessage.mockReturnValue("mapped Firebase error");
    sendEmailInvitation.mockRejectedValue(
      new FirebaseError({ code: "auth/x", message: "firebase failure" }),
    );
    readBody.mockResolvedValue({ email: "person@example.com" });

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 400,
      data: { formErrors: ["mapped Firebase error"] },
    });
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
    });
  });

  it("updates an admin target user by id", async () => {
    const handler = await loadHandler("~/server/api/admin/users/[id].patch");
    getRouterParam.mockReturnValue("user-2");
    readBody.mockResolvedValue({ role: "EDITOR" });
    prisma.user.update.mockResolvedValue({
      id: "user-2",
      role: "EDITOR",
    });

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).resolves.toEqual({ id: "user-2", role: "EDITOR" });
    expect(getRouterParam).toHaveBeenCalledWith(expect.anything(), "id");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-2" },
      data: { role: "EDITOR" },
    });
  });

  it("deletes another user and their Firebase account, but rejects self-delete", async () => {
    const handler = await loadHandler("~/server/api/admin/users/[id].delete");
    prisma.user.findFirstOrThrow.mockResolvedValue({ id: "admin-1" });
    getRouterParam.mockReturnValue("admin-1");

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();

    prisma.user.findFirstOrThrow.mockResolvedValue({
      id: "user-2",
      email: "person@example.com",
    });
    getRouterParam.mockReturnValue("user-2");
    prisma.userWatchListMovie.deleteMany.mockResolvedValue({ count: 0 });
    prisma.user.delete.mockResolvedValue({ id: "user-2" });
    prisma.$transaction.mockResolvedValue([]);
    adminAuth.getUserByEmail.mockResolvedValue({ uid: "uid-1" });
    adminAuth.deleteUser.mockResolvedValue(undefined);

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).resolves.toBeUndefined();
    expect(prisma.userWatchListMovie.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-2" },
    });
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-2" },
    });
    expect(adminAuth.getUserByEmail).toHaveBeenCalledWith("person@example.com");
    expect(adminAuth.deleteUser).toHaveBeenCalledWith("uid-1");
  });

  it("deletes a pending invite row when the Firebase user does not exist", async () => {
    const handler = await loadHandler("~/server/api/admin/users/[id].delete");
    prisma.user.findFirstOrThrow.mockResolvedValue({
      id: "user-2",
      email: "person@example.com",
    });
    getRouterParam.mockReturnValue("user-2");
    prisma.userWatchListMovie.deleteMany.mockResolvedValue({ count: 0 });
    prisma.user.delete.mockResolvedValue({ id: "user-2" });
    prisma.$transaction.mockResolvedValue([]);
    adminAuth.getUserByEmail.mockRejectedValue(
      new FirebaseError({
        code: "auth/user-not-found",
        message: "missing",
      }),
    );

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).resolves.toBeUndefined();
    expect(prisma.userWatchListMovie.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user-2" },
    });
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: "user-2" },
    });
    expect(adminAuth.getUserByEmail).toHaveBeenCalledWith("person@example.com");
    expect(adminAuth.deleteUser).not.toHaveBeenCalled();
  });

  it("propagates other Firebase errors during admin delete", async () => {
    const handler = await loadHandler("~/server/api/admin/users/[id].delete");
    prisma.user.findFirstOrThrow.mockResolvedValue({
      id: "user-2",
      email: "person@example.com",
    });
    getRouterParam.mockReturnValue("user-2");
    prisma.userWatchListMovie.deleteMany.mockResolvedValue({ count: 0 });
    prisma.user.delete.mockResolvedValue({ id: "user-2" });
    prisma.$transaction.mockResolvedValue([]);
    adminAuth.getUserByEmail.mockRejectedValue(
      new FirebaseError({
        code: "auth/internal-error",
        message: "boom",
      }),
    );

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).rejects.toMatchObject({ code: "auth/internal-error", message: "boom" });
    expect(adminAuth.deleteUser).not.toHaveBeenCalled();
  });

  it("sends verification to another user and rejects self-send", async () => {
    const handler = await loadHandler(
      "~/server/api/admin/users/[id]/send-verification-email.post",
    );
    prisma.user.findFirstOrThrow.mockResolvedValue({ id: "admin-1" });
    getRouterParam.mockReturnValue("admin-1");

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(sendEmailVerification).not.toHaveBeenCalled();

    prisma.user.findFirstOrThrow.mockResolvedValue({
      id: "user-2",
      email: "person@example.com",
    });
    getRouterParam.mockReturnValue("user-2");
    sendEmailVerification.mockResolvedValue(undefined);

    await expect(
      handler({ context: { user: { id: "admin-1" } } }),
    ).resolves.toBeUndefined();
    expect(sendEmailVerification).toHaveBeenCalledWith(
      "person@example.com",
      "localhost:3000",
    );
  });
});
