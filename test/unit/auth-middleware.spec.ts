import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getServerSession } from "./stubs/auth";

type MiddlewareEvent = {
  path: string;
  method: string;
  context: { user?: unknown };
};

type Middleware = (event: MiddlewareEvent) => Promise<void>;

const sessionUser = (
  role: "VIEWER" | "EDITOR" | "ADMIN",
  emailVerified = true,
) => ({
  user: {
    id: "user-1",
    email: "person@example.com",
    role,
    emailVerified,
  },
});

async function loadMiddleware(): Promise<Middleware> {
  const module = await import("~/server/middleware/auth");
  return module.default as unknown as Middleware;
}

describe("auth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getServerSession).mockReset();

    vi.stubGlobal("defineEventHandler", (handler: Middleware) => handler);
    vi.stubGlobal(
      "createError",
      (input: { statusCode: number; statusMessage: string }) =>
        Object.assign(new Error(input.statusMessage), input),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("skips non-api and /api/auth paths without calling getServerSession", async () => {
    const middleware = await loadMiddleware();

    await expect(
      middleware({ path: "/privacy", method: "GET", context: {} }),
    ).resolves.toBeUndefined();
    await expect(
      middleware({ path: "/api/auth/providers", method: "GET", context: {} }),
    ).resolves.toBeUndefined();
    expect(getServerSession).not.toHaveBeenCalled();
  });

  it("denies protected requests without a session or unauthorized roles", async () => {
    const middleware = await loadMiddleware();

    vi.mocked(getServerSession).mockResolvedValueOnce(null);
    const noSession: MiddlewareEvent = {
      path: "/api/events/active",
      method: "GET",
      context: {},
    };
    await expect(middleware(noSession)).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Unauthenticated",
    });
    expect(noSession.context.user).toBeUndefined();

    vi.mocked(getServerSession).mockResolvedValueOnce(
      sessionUser("VIEWER", false) as never,
    );
    const unverifiedGet: MiddlewareEvent = {
      path: "/api/watch-lists/movies",
      method: "GET",
      context: {},
    };
    await expect(middleware(unverifiedGet)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Unauthorized",
    });
    expect(unverifiedGet.context.user).toBeUndefined();

    vi.mocked(getServerSession).mockResolvedValueOnce(
      sessionUser("VIEWER") as never,
    );
    const viewerPatch: MiddlewareEvent = {
      path: "/api/movie-viewings/x",
      method: "PATCH",
      context: {},
    };
    await expect(middleware(viewerPatch)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Unauthorized",
    });
    expect(viewerPatch.context.user).toBeUndefined();
  });

  it("allows exceptions and sets event.context.user", async () => {
    const middleware = await loadMiddleware();

    const unverified = sessionUser("VIEWER", false);
    vi.mocked(getServerSession).mockResolvedValue(unverified as never);
    const selfGet: MiddlewareEvent = {
      path: "/api/users/me?x=1",
      method: "GET",
      context: {},
    };
    await middleware(selfGet);
    expect(selfGet.context.user).toBe(unverified.user);

    const resend: MiddlewareEvent = {
      path: "/api/users/me/resend-verification",
      method: "POST",
      context: {},
    };
    await middleware(resend);
    expect(resend.context.user).toBe(unverified.user);

    const viewer = sessionUser("VIEWER");
    vi.mocked(getServerSession).mockResolvedValue(viewer as never);
    const profilePatch: MiddlewareEvent = {
      path: "/api/users/me/",
      method: "PATCH",
      context: {},
    };
    await middleware(profilePatch);
    expect(profilePatch.context.user).toBe(viewer.user);

    const avatar: MiddlewareEvent = {
      path: "/api/users/me/avatar",
      method: "POST",
      context: {},
    };
    await middleware(avatar);
    expect(avatar.context.user).toBe(viewer.user);

    const watchList: MiddlewareEvent = {
      path: "/api/users/me/watch-list",
      method: "GET",
      context: {},
    };
    await middleware(watchList);
    expect(watchList.context.user).toBe(viewer.user);

    const editor = sessionUser("EDITOR");
    vi.mocked(getServerSession).mockResolvedValue(editor as never);
    for (const method of ["PATCH", "DELETE"]) {
      const event: MiddlewareEvent = {
        path: "/api/movie-viewings/x",
        method,
        context: {},
      };
      await middleware(event);
      expect(event.context.user).toBe(editor.user);
    }

    const admin = sessionUser("ADMIN");
    vi.mocked(getServerSession).mockResolvedValue(admin as never);
    for (const event of [
      { path: "/api/users/abc?x=1/", method: "GET", context: {} },
      { path: "/admin/users", method: "GET", context: {} },
    ]) {
      await middleware(event);
      expect(event.context.user).toBe(admin.user);
    }

    vi.mocked(getServerSession).mockResolvedValue(
      sessionUser("ADMIN", false) as never,
    );
    await expect(
      middleware({ path: "/admin/users", method: "GET", context: {} }),
    ).rejects.toMatchObject({ statusCode: 400, statusMessage: "Unauthorized" });
  });

  it("admin-gates decoded hash and double-slash user lookups", async () => {
    const middleware = await loadMiddleware();
    const viewer = sessionUser("VIEWER");
    vi.mocked(getServerSession).mockResolvedValue(viewer as never);

    for (const path of [
      "/api/users/#foo",
      "/api/users/me#foo",
      "/api/users//",
    ]) {
      const event: MiddlewareEvent = {
        path,
        method: "GET",
        context: {},
      };
      await expect(middleware(event)).rejects.toMatchObject({
        statusCode: 400,
        statusMessage: "Unauthorized",
      });
      expect(event.context.user).toBeUndefined();
    }

    const unverified = sessionUser("VIEWER", false);
    vi.mocked(getServerSession).mockResolvedValue(unverified as never);
    for (const path of ["/api/users/me", "/api/users/me/"]) {
      const event: MiddlewareEvent = { path, method: "GET", context: {} };
      await middleware(event);
      expect(event.context.user).toBe(unverified.user);
    }
    await expect(
      middleware({
        path: "/api/users/me/watch-list",
        method: "GET",
        context: {},
      }),
    ).rejects.toMatchObject({ statusCode: 400, statusMessage: "Unauthorized" });

    const admin = sessionUser("ADMIN");
    vi.mocked(getServerSession).mockResolvedValue(admin as never);
    const adminLookup: MiddlewareEvent = {
      path: "/api/users/#foo",
      method: "GET",
      context: {},
    };
    await middleware(adminLookup);
    expect(adminLookup.context.user).toBe(admin.user);
  });
});
