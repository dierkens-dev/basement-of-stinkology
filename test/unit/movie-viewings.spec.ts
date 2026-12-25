import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type HandlerEvent = { context: { user: { id: string } } };
type Handler = (event: HandlerEvent) => Promise<unknown>;

const VALID_ID = "11111111-1111-4111-8111-111111111111";

const prisma = vi.hoisted(() => ({
  movieViewing: {
    findFirst: vi.fn(),
    updateManyAndReturn: vi.fn(),
    deleteMany: vi.fn(),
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

function expectNoMovieViewingPrismaCalls() {
  for (const method of [
    "findFirst",
    "updateManyAndReturn",
    "deleteMany",
    "update",
    "delete",
  ] as const) {
    expect(prisma.movieViewing[method]).not.toHaveBeenCalled();
  }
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

  it("PATCH uses an atomic locked-event conditional update", async () => {
    const handler = await loadHandler("~/server/api/movie-viewings/[id].patch");
    const body = { viewingTime: "2026-12-24T12:00:00.000Z" };
    getRouterParam.mockReturnValue(VALID_ID);
    readBody.mockResolvedValue(body);
    const updated = { id: VALID_ID, ...body };
    prisma.movieViewing.updateManyAndReturn.mockResolvedValue([updated]);

    await expect(
      handler({ context: { user: { id: "editor-1" } } }),
    ).resolves.toEqual(updated);
    expect(prisma.movieViewing.updateManyAndReturn).toHaveBeenCalledWith({
      where: { id: VALID_ID, event: { isLocked: false } },
      data: body,
    });
    expect(prisma.movieViewing.update).not.toHaveBeenCalled();
    expect(prisma.movieViewing.findFirst).not.toHaveBeenCalled();
  });

  it("PATCH rejects malformed ids, missing viewings, and locked events", async () => {
    const handler = await loadHandler("~/server/api/movie-viewings/[id].patch");
    const event = { context: { user: { id: "editor-1" } } };

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expect(prisma.movieViewing.updateManyAndReturn).not.toHaveBeenCalled();

    getRouterParam.mockReturnValue(VALID_ID);
    readBody.mockResolvedValue({ viewingTime: "2026-12-24T12:00:00.000Z" });
    prisma.movieViewing.updateManyAndReturn.mockResolvedValue([]);
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: "Not Found",
    });

    prisma.movieViewing.findFirst.mockResolvedValue({
      id: VALID_ID,
      event: { isLocked: true },
    });
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Forbidden",
    });
    expect(prisma.movieViewing.update).not.toHaveBeenCalled();
  });

  it("PATCH rejects malformed and missing ids without Prisma calls", async () => {
    const handler = await loadHandler("~/server/api/movie-viewings/[id].patch");
    const event = { context: { user: { id: "editor-1" } } };

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expectNoMovieViewingPrismaCalls();

    getRouterParam.mockReturnValue(undefined);
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expectNoMovieViewingPrismaCalls();
  });

  it("DELETE rejects malformed and missing ids without Prisma calls", async () => {
    const handler = await loadHandler(
      "~/server/api/movie-viewings/[id].delete",
    );
    const event = { context: { user: { id: "editor-1" } } };

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expectNoMovieViewingPrismaCalls();

    getRouterParam.mockReturnValue(undefined);
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 400,
      statusMessage: "Bad Request",
    });
    expectNoMovieViewingPrismaCalls();
  });

  it("DELETE uses a conditional deleteMany and maps missing/locked/concurrent cases", async () => {
    const handler = await loadHandler(
      "~/server/api/movie-viewings/[id].delete",
    );
    const event = { context: { user: { id: "editor-1" } } };
    const viewing = { id: VALID_ID, eventId: "event-1", movieId: "movie-1" };

    getRouterParam.mockReturnValue("not-a-uuid");
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 400 });

    getRouterParam.mockReturnValue(VALID_ID);
    prisma.movieViewing.findFirst.mockResolvedValue(null);
    await expect(handler(event)).rejects.toMatchObject({ statusCode: 404 });
    expect(prisma.movieViewing.deleteMany).not.toHaveBeenCalled();

    prisma.movieViewing.findFirst
      .mockResolvedValueOnce(viewing)
      .mockResolvedValueOnce(null);
    prisma.movieViewing.deleteMany.mockResolvedValue({ count: 0 });
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 404,
      statusMessage: "Not Found",
    });
    expect(prisma.movieViewing.deleteMany).toHaveBeenCalledWith({
      where: { id: VALID_ID, event: { isLocked: false } },
    });

    prisma.movieViewing.findFirst
      .mockResolvedValueOnce(viewing)
      .mockResolvedValueOnce({ id: VALID_ID, event: { isLocked: true } });
    await expect(handler(event)).rejects.toMatchObject({
      statusCode: 403,
      statusMessage: "Forbidden",
    });

    prisma.movieViewing.findFirst.mockResolvedValueOnce(viewing);
    prisma.movieViewing.deleteMany.mockResolvedValue({ count: 1 });
    await expect(handler(event)).resolves.toEqual(viewing);
    expect(prisma.movieViewing.delete).not.toHaveBeenCalled();
  });
});
