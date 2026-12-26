import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Provider = {
  id: string;
  authorize: (
    credentials: Record<string, string>,
  ) => Promise<Record<string, unknown> | null>;
};

type AuthConfig = {
  providers: Provider[];
};

const signInWithEmailAndPassword = vi.hoisted(() => vi.fn());
const signInWithEmailLink = vi.hoisted(() => vi.fn());
const findExistingUserForSignIn = vi.hoisted(() => vi.fn());
const authMock = vi.hoisted(() => ({ kind: "firebase-client-auth" }));
const prisma = vi.hoisted(() => ({
  user: {
    create: vi.fn(),
    upsert: vi.fn(),
  },
}));

async function loadProviders(): Promise<Record<string, Provider>> {
  const module = await import("~/server/api/auth/[...]");
  const config = module.default as unknown as AuthConfig;
  return Object.fromEntries(
    config.providers.map((provider) => [provider.id, provider]),
  );
}

describe("auth providers existing-user gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    vi.doMock("firebase/auth", () => ({
      signInWithEmailAndPassword,
      signInWithEmailLink,
    }));
    vi.doMock("next-auth/providers/credentials", () => ({
      default: { default: (config: unknown) => config },
    }));
    vi.doMock("next-auth/providers/google", () => ({
      default: { default: (config: unknown) => ({ id: "google", ...config }) },
    }));
    vi.doMock("~/features/auth", () => ({ auth: authMock }));
    vi.doMock("~/server/utils/existing-user.server", () => ({
      findExistingUserForSignIn,
      findUserByEmail: vi.fn(),
    }));
    vi.doMock("~/services/prisma.server", () => ({ prisma }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns existing credentials user and null for unknown without creating rows", async () => {
    const providers = await loadProviders();
    const existingUser = {
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
    };
    signInWithEmailAndPassword.mockResolvedValue({
      user: {
        email: "person@example.com",
        tenantId: "tenant-1",
        emailVerified: true,
      },
    });
    findExistingUserForSignIn
      .mockResolvedValueOnce(existingUser)
      .mockResolvedValueOnce(null);

    await expect(
      providers.credentials.authorize({
        email: " Person@Example.com ",
        password: "password123",
      }),
    ).resolves.toEqual(existingUser);
    await expect(
      providers.credentials.authorize({
        email: "missing@example.com",
        password: "password123",
      }),
    ).resolves.toBeNull();

    expect(findExistingUserForSignIn).toHaveBeenCalledWith(
      "person@example.com",
      true,
    );
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      authMock,
      "person@example.com",
      "password123",
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });

  it("returns existing email-link user and null for unknown without creating rows", async () => {
    const providers = await loadProviders();
    const existingUser = {
      id: "user-2",
      email: "invitee@example.com",
      emailVerified: true,
    };
    signInWithEmailLink.mockResolvedValue({
      user: {
        email: "invitee@example.com",
        tenantId: "tenant-1",
        emailVerified: true,
      },
    });
    findExistingUserForSignIn
      .mockResolvedValueOnce(existingUser)
      .mockResolvedValueOnce(null);

    const emailLink = "/sign-in-with-email?mode=signIn&oobCode=abc";
    await expect(
      providers.email.authorize({
        email: " Invitee@Example.com ",
        emailLink,
      }),
    ).resolves.toEqual(existingUser);
    await expect(
      providers.email.authorize({
        email: "missing@example.com",
        emailLink,
      }),
    ).resolves.toBeNull();

    expect(findExistingUserForSignIn).toHaveBeenCalledWith(
      "invitee@example.com",
      true,
    );
    expect(signInWithEmailLink).toHaveBeenCalledWith(
      authMock,
      "invitee@example.com",
      emailLink,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });
});
