import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    upsert: vi.fn(),
  },
}));

vi.mock("~/services/prisma.server", () => ({ prisma }));

async function loadHelper() {
  const module = await import("~/server/utils/existing-user.server");
  return module.findExistingUserForSignIn;
}

describe("findExistingUserForSignIn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates and returns an existing user without creating or upserting", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
    });

    const result = await findExistingUserForSignIn("person@example.com", true);

    expect(result).toEqual({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: "person@example.com" },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { emailVerified: true },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it("returns null for a missing user without any write", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      findExistingUserForSignIn("missing@example.com", true),
    ).resolves.toBeNull();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });
});
