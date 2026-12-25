import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type HandlerEvent = { context: { user: { id: string } } };
type Handler = (event: HandlerEvent) => Promise<unknown>;

const VALID_ID = "11111111-1111-4111-8111-111111111111";

const prisma = vi.hoisted(() => ({
  movieViewing: {
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));
const getRouterParam = vi.hoisted(() => vi.fn());
const readBody = vi.hoisted(() => vi.fn());

async function loadHandler(path: string): Promise<Handler> {
  const module = await import(path);
  return module.default as unknown as Handler;
}

describe("movie-viewing mutation guards", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.doMock("~/services/prisma.server", () => ({ prisma }));
    vi.stubGlobal("defineEventHandler", (handler: Handler) => handler);
    vi.stubGlobal(
      "defineValidatedEventHandler",
      (_schema: unknown, handler: Handler) => handler,
    );
    vi.stubGlobal("getRouterParam", getRouterParam);
    vi.stubGlobal("readBody", readBody);
    vi.stubGlobal(
      "createError",
      (input: {
        statusCode?: number;
        status?: number;
        statusMessage?: string;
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

  it("PATCH rejects malformed ids, missing viewings, and locked events", async () => {
    const handler = await loadHandler("~/server/api/movie-viewings/[id].patch");

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expect(prisma.movieViewing.findFirst).not.toHaveBeenCalled();

    getRouterParam.mockReturnValue(VALID_ID);
    readBody.mockResolvedValue({ viewingTime: "2026-12-24T12:00:00.000Z" });
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: "Not Found",
    });
    expect(prisma.movieViewing.update).not.toHaveBeenCalled();

    prisma.movieViewing.findFirst.mockResolvedValue({
      id: VALID_ID,
      event: { isLocked: true },
    });
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Forbidden",
    });
    expect(prisma.movieViewing.update).not.toHaveBeenCalled();
  });

  it("PATCH updates an unlocked viewing", async () => {
    const handler = await loadHandler("~/server/api/movie-viewings/[id].patch");
    const body = { viewingTime: "2026-12-24T12:00:00.000Z" };
    getRouterParam.mockReturnValue(VALID_ID);
    readBody.mockResolvedValue(body);
    prisma.movieViewing.findFirst.mockResolvedValue({
      id: VALID_ID,
      event: { isLocked: false },
    });
    prisma.movieViewing.update.mockResolvedValue({ id: VALID_ID, ...body });

    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).resolves.toEqual({ id: VALID_ID, ...body });
    expect(prisma.movieViewing.update).toHaveBeenCalledWith({
      where: { id: VALID_ID },
      data: body,
    });
  });

  it("DELETE rejects malformed ids, missing viewings, and locked events", async () => {
    const handler = await loadHandler(
      "~/server/api/movie-viewings/[id].delete",
    );

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expect(prisma.movieViewing.findFirst).not.toHaveBeenCalled();

    getRouterParam.mockReturnValue(VALID_ID);
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: "Not Found",
    });
    expect(prisma.movieViewing.delete).not.toHaveBeenCalled();

    prisma.movieViewing.findFirst.mockResolvedValue({
      id: VALID_ID,
      event: { isLocked: true },
    });
    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Forbidden",
    });
    expect(prisma.movieViewing.delete).not.toHaveBeenCalled();
  });

  it("DELETE removes an unlocked viewing", async () => {
    const handler = await loadHandler(
      "~/server/api/movie-viewings/[id].delete",
    );
    getRouterParam.mockReturnValue(VALID_ID);
    prisma.movieViewing.findFirst.mockResolvedValue({
      id: VALID_ID,
      event: { isLocked: false },
    });
    prisma.movieViewing.delete.mockResolvedValue({ id: VALID_ID });

    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).resolves.toEqual({ id: VALID_ID });
    expect(prisma.movieViewing.delete).toHaveBeenCalledWith({
      where: { id: VALID_ID },
    });
  });
});
