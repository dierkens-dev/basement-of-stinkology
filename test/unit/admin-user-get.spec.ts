import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type HandlerEvent = { context: Record<string, never> };
type Handler = (event: HandlerEvent) => Promise<unknown>;

const prisma = vi.hoisted(() => ({
  user: { findFirst: vi.fn() },
}));
const getRouterParam = vi.hoisted(() => vi.fn());

describe("GET /api/users/[id]", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("~/services/prisma.server", () => ({ prisma }));
    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal("getRouterParam", getRouterParam);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("selects only the projected admin modal fields", async () => {
    const handler = (await import("~/server/api/users/[id].get"))
      .default as unknown as Handler;
    getRouterParam.mockReturnValue("user-2");
    prisma.user.findFirst.mockResolvedValue({
      id: "user-2",
      email: "person@example.com",
      name: "Person",
      role: "EDITOR",
    });

    await expect(handler({ context: {} })).resolves.toEqual({
      id: "user-2",
      email: "person@example.com",
      name: "Person",
      role: "EDITOR",
    });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: "user-2" },
      select: { id: true, email: true, name: true, role: true },
    });
  });

  it("returns null for a missing user", async () => {
    const handler = (await import("~/server/api/users/[id].get"))
      .default as unknown as Handler;
    getRouterParam.mockReturnValue("missing");
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(handler({ context: {} })).resolves.toBeNull();
  });
});
