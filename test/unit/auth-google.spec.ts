import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ProviderConfig = {
  id?: string;
  [key: string]: unknown;
};

type AuthConfig = {
  providers: ProviderConfig[];
  callbacks: {
    signIn: (input: {
      account?: { provider?: string };
      profile?: Record<string, unknown>;
      user?: { id?: string };
    }) => Promise<boolean | string>;
    jwt: (input: {
      token: { sub?: string };
      user?: { id?: string };
      account?: { provider?: string };
    }) => Promise<{ sub?: string }>;
  };
};

const googleProvider = vi.hoisted(() =>
  vi.fn((config: ProviderConfig) => ({ id: "google", ...config })),
);
const credentialsProvider = vi.hoisted(() =>
  vi.fn((config: ProviderConfig) => config),
);
const findUserByEmail = vi.hoisted(() => vi.fn());
const findExistingUserForSignIn = vi.hoisted(() => vi.fn());
const prisma = vi.hoisted(() => ({
  user: {
    update: vi.fn(),
  },
}));

async function loadConfig(): Promise<AuthConfig> {
  vi.doMock("next-auth/providers/google", () => ({
    default: { default: googleProvider },
  }));
  vi.doMock("next-auth/providers/credentials", () => ({
    default: { default: credentialsProvider },
  }));
  vi.doMock("firebase/auth", () => ({
    signInWithEmailAndPassword: vi.fn(),
    signInWithEmailLink: vi.fn(),
  }));
  vi.doMock("~/features/auth", () => ({ auth: {} }));
  vi.doMock("~/server/utils/existing-user.server", () => ({
    findExistingUserForSignIn,
    findUserByEmail,
  }));
  vi.doMock("~/services/prisma.server", () => ({ prisma }));

  const module = await import("~/server/api/auth/[...]");
  return module.default as unknown as AuthConfig;
}

describe("Google sign-in configuration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("BOS_GOOGLE_CLIENT_ID", "google-client-id");
    vi.stubEnv("BOS_GOOGLE_CLIENT_SECRET", "google-client-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("registers the Google provider when secrets are configured", async () => {
    const config = await loadConfig();

    expect(googleProvider).toHaveBeenCalledWith({
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
    });
    expect(config.providers.some((provider) => provider.id === "google")).toBe(
      true,
    );
  });

  it("omits the Google provider when secrets are missing", async () => {
    vi.stubEnv("BOS_GOOGLE_CLIENT_ID", "");
    vi.stubEnv("BOS_GOOGLE_CLIENT_SECRET", "");

    const config = await loadConfig();

    expect(googleProvider).not.toHaveBeenCalled();
    expect(config.providers.some((provider) => provider.id === "google")).toBe(
      false,
    );
  });

  it("omits the Google provider when only one secret is configured", async () => {
    vi.stubEnv("BOS_GOOGLE_CLIENT_SECRET", "");

    const config = await loadConfig();

    expect(googleProvider).not.toHaveBeenCalled();
    expect(config.providers.some((provider) => provider.id === "google")).toBe(
      false,
    );
  });

  it("rejects Google profiles that are not verified without reading or writing users", async () => {
    const config = await loadConfig();

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: { email: "person@example.com", email_verified: false },
        user: {},
      }),
    ).resolves.toBe("/sign-in?error=GoogleNoAccount");
    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ["missing email_verified", { email: "person@example.com" }],
    ["missing email", { email_verified: true }],
    ["non-string email", { email: 42, email_verified: true }],
  ])(
    "rejects Google profiles with %s without reading or writing users",
    async (_label, profile) => {
      const config = await loadConfig();

      await expect(
        config.callbacks.signIn({
          account: { provider: "google" },
          profile,
          user: {},
        }),
      ).resolves.toBe("/sign-in?error=GoogleNoAccount");
      expect(findUserByEmail).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    },
  );

  it("rejects unknown Google emails without creating a user", async () => {
    const config = await loadConfig();
    findUserByEmail.mockResolvedValue(null);

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: { email: "missing@example.com", email_verified: true },
        user: {},
      }),
    ).resolves.toBe("/sign-in?error=GoogleNoAccount");
    expect(findUserByEmail).toHaveBeenCalledWith("missing@example.com");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a lookup row whose normalized email differs from the Google email", async () => {
    const config = await loadConfig();
    findUserByEmail.mockResolvedValue({
      id: "user-2",
      email: "other@example.com",
      emailVerified: true,
      name: null,
      avatar: null,
    });
    const user = { id: "next-auth-user" };

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: { email: "person@example.com", email_verified: true },
        user,
      }),
    ).resolves.toBe("/sign-in?error=GoogleNoAccount");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(user.id).toBe("next-auth-user");
  });

  it("fills missing names and avatars without touching already-verified status", async () => {
    const config = await loadConfig();
    findUserByEmail.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
      name: null,
      avatar: null,
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
      name: "Person",
      avatar: "https://example.com/avatar.png",
    });
    const user = { id: "next-auth-user" };

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: {
          email: "person@example.com",
          email_verified: true,
          name: "Person",
          picture: "https://example.com/avatar.png",
        },
        user,
      }),
    ).resolves.toBe(true);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        name: "Person",
        avatar: "https://example.com/avatar.png",
      },
    });
    expect(prisma.user.update.mock.calls[0][0].data).not.toHaveProperty(
      "emailVerified",
    );
  });

  it("skips the update when Google profile strings are empty", async () => {
    const config = await loadConfig();
    findUserByEmail.mockResolvedValue({
      id: "user-1",
      email: "person@example.com",
      emailVerified: true,
      name: null,
      avatar: null,
    });
    const user = { id: "next-auth-user" };

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: {
          email: "person@example.com",
          email_verified: true,
          name: "",
          picture: "",
        },
        user,
      }),
    ).resolves.toBe(true);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(user.id).toBe("user-1");
  });

  it("verifies an existing Google user and fills only missing profile fields", async () => {
    const config = await loadConfig();
    findUserByEmail.mockResolvedValue({
      id: "user-1",
      email: "Person@Example.com",
      emailVerified: false,
      name: null,
      avatar: null,
      role: "EDITOR",
      nickname: "person",
    });
    prisma.user.update.mockResolvedValue({
      id: "user-1",
      email: "Person@Example.com",
      emailVerified: true,
      name: "Person",
      avatar: "https://example.com/avatar.png",
    });
    const user = { id: "next-auth-user" };

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: {
          email: "PERSON@example.com",
          email_verified: true,
          name: "Person",
          picture: "https://example.com/avatar.png",
        },
        user,
      }),
    ).resolves.toBe(true);

    expect(findUserByEmail).toHaveBeenCalledWith("person@example.com");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        emailVerified: true,
        name: "Person",
        avatar: "https://example.com/avatar.png",
      },
    });
    const updateData = prisma.user.update.mock.calls[0][0].data;
    expect(updateData).not.toHaveProperty("email");
    expect(updateData).not.toHaveProperty("role");
    expect(updateData).not.toHaveProperty("nickname");
    expect(user.id).toBe("user-1");
  });

  it("preserves existing names and avatars and skips the update when nothing changes", async () => {
    const config = await loadConfig();
    const existing = {
      id: "user-1",
      email: "Person@Example.com",
      emailVerified: true,
      name: "Existing Name",
      avatar: "https://example.com/existing.png",
      role: "ADMIN",
    };
    findUserByEmail.mockResolvedValue(existing);
    const user = { id: "next-auth-user" };

    await expect(
      config.callbacks.signIn({
        account: { provider: "google" },
        profile: {
          email: "person@example.com",
          email_verified: true,
          name: "Ignored Name",
          picture: "https://example.com/ignored.png",
        },
        user,
      }),
    ).resolves.toBe(true);

    expect(findUserByEmail).toHaveBeenCalledWith("person@example.com");
    expect(existing.email).toBe("Person@Example.com");
    expect(existing.role).toBe("ADMIN");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(user.id).toBe("user-1");
  });

  it("passes non-Google sign-ins through untouched", async () => {
    const config = await loadConfig();

    await expect(
      config.callbacks.signIn({
        account: { provider: "credentials" },
        profile: {},
        user: {},
      }),
    ).resolves.toBe(true);
    expect(findUserByEmail).not.toHaveBeenCalled();
  });

  it("sets the JWT subject to the Prisma user id for Google sign-ins", async () => {
    const config = await loadConfig();

    await expect(
      config.callbacks.jwt({
        token: { sub: "firebase-id" },
        user: { id: "prisma-user-id" },
        account: { provider: "google" },
      }),
    ).resolves.toEqual({ sub: "prisma-user-id" });

    await expect(
      config.callbacks.jwt({
        token: { sub: "existing-id" },
        user: { id: "prisma-user-id" },
        account: { provider: "credentials" },
      }),
    ).resolves.toEqual({ sub: "existing-id" });
  });
});
