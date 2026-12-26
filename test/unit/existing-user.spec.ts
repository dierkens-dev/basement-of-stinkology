import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  user: {
    findFirst: vi.fn(),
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

async function loadFindUserByEmail() {
  const module = await import("~/server/utils/existing-user.server");
  return module.findUserByEmail;
}

describe("findExistingUserForSignIn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates and returns an existing user without creating or upserting", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findFirst.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: false,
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
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: {
          equals: "person@example.com",
          mode: "insensitive",
        },
      },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { emailVerified: true },
    });
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it("normalizes the email before the case-insensitive lookup", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findFirst.mockResolvedValue({
      id: "user-1",
      email: "Person@Example.com",
      emailVerified: true,
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      email: "Person@Example.com",
      emailVerified: true,
    });

    await findExistingUserForSignIn("  PERSON@example.COM ", true);

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: {
          equals: "person@example.com",
          mode: "insensitive",
        },
      },
    });
  });

  it("preserves an existing verified state when Firebase reports false", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findFirst.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
    });

    await findExistingUserForSignIn("person@example.com", false);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { emailVerified: true },
    });
  });

  it("returns null for a missing user without any write", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(
      findExistingUserForSignIn("missing@example.com", true),
    ).resolves.toBeNull();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it("rejects a lookup result whose normalized email differs", async () => {
    const findExistingUserForSignIn = await loadHelper();
    prisma.user.findFirst.mockResolvedValue({
      id: "user-2",
      email: "other@example.com",
      emailVerified: true,
    });

    await expect(
      findExistingUserForSignIn("person@example.com", true),
    ).resolves.toBeNull();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("escapes ILIKE wildcard characters before the case-insensitive lookup", async () => {
    const findUserByEmail = await loadFindUserByEmail();
    prisma.user.findFirst.mockResolvedValue(null);

    await findUserByEmail("A_b%c\\d@Example.com");

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        email: {
          equals: "a\\_b\\%c\\\\d@example.com",
          mode: "insensitive",
        },
      },
    });
  });
});
