import { NuxtAuthHandler } from "#auth";
import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword, signInWithEmailLink } from "firebase/auth";
import type { CredentialsProvider } from "next-auth/providers/credentials";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { auth } from "~/features/auth";
import {
  findExistingUserForSignIn,
  findUserByEmail,
} from "~/server/utils/existing-user.server";
import { normalizeEmail } from "~/utils/email-address.util";
import { prisma } from "../../../services/prisma.server";
import { invariant } from "../../../utils/invariant";

const CredentialsProvider = (
  Credentials as unknown as { default: CredentialsProvider }
).default;

const GoogleProvider = (Google as unknown as { default: typeof Google })
  .default;

const googleClientId = process.env.BOS_GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.BOS_GOOGLE_CLIENT_SECRET;

export default NuxtAuthHandler({
  secret: process.env.BOS_SESSION_STORAGE_SECRET,
  pages: {
    signIn: "/sign-in",
  },
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") {
        return true;
      }

      const googleProfile = profile as
        | {
            email?: unknown;
            email_verified?: unknown;
            name?: unknown;
            picture?: unknown;
          }
        | undefined;

      if (
        googleProfile?.email_verified !== true ||
        typeof googleProfile.email !== "string"
      ) {
        return "/sign-in?error=GoogleNoAccount";
      }

      const normalizedGoogleEmail = normalizeEmail(googleProfile.email);
      const existing = await findUserByEmail(normalizedGoogleEmail);

      if (
        !existing ||
        normalizeEmail(existing.email) !== normalizedGoogleEmail
      ) {
        return "/sign-in?error=GoogleNoAccount";
      }

      const data: {
        emailVerified?: boolean;
        name?: string;
        avatar?: string;
      } = {};

      if (!existing.emailVerified) {
        data.emailVerified = true;
      }

      if (
        !existing.name &&
        typeof googleProfile.name === "string" &&
        googleProfile.name
      ) {
        data.name = googleProfile.name;
      }

      if (
        !existing.avatar &&
        typeof googleProfile.picture === "string" &&
        googleProfile.picture
      ) {
        data.avatar = googleProfile.picture;
      }

      const updated =
        Object.keys(data).length > 0
          ? await prisma.user.update({
              where: { id: existing.id },
              data,
            })
          : existing;

      user.id = updated.id;
      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "google" && user?.id) {
        token.sub = user.id;
      }

      return token;
    },
    session: async ({ session, token }) => {
      session.user = await prisma.user.findFirstOrThrow({
        where: {
          id: token.sub,
        },
      });

      return session;
    },
  },
  providers: [
    ...(googleClientId && googleClientSecret
      ? [
          GoogleProvider({
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          }),
        ]
      : []),
    CredentialsProvider({
      id: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials) {
          throw new Error("No credentials");
        }
        const { email, password } = credentials;
        const normalizedEmail = normalizeEmail(email);

        try {
          const userCredential = await signInWithEmailAndPassword(
            auth,
            normalizedEmail,
            password,
          );

          invariant(
            typeof userCredential.user.email === "string",
            "Email not found on user credential.",
          );

          invariant(
            typeof userCredential.user.tenantId === "string",
            "Tenant not found on user credential.",
          );

          return findExistingUserForSignIn(
            userCredential.user.email,
            userCredential.user.emailVerified,
          );
        } catch (error) {
          if (error instanceof FirebaseError) {
            console.warn("[auth] credentials sign-in rejected", {
              code: error.code,
            });
            return null;
          }

          console.error("[auth] credentials sign-in failed", error);
          throw error;
        }
      },
    }),
    CredentialsProvider({
      id: "email",
      credentials: {
        email: { label: "Email", type: "email" },
        emailLink: { label: "Email Link", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials) {
          throw new Error("No credentials");
        }
        const { email, emailLink } = credentials;
        const normalizedEmail = normalizeEmail(email);

        try {
          const userCredential = await signInWithEmailLink(
            auth,
            normalizedEmail,
            emailLink,
          );

          invariant(
            typeof userCredential.user.email === "string",
            "Email not found on user credential.",
          );

          invariant(
            typeof userCredential.user.tenantId === "string",
            "Tenant not found on user credential.",
          );

          return findExistingUserForSignIn(
            userCredential.user.email,
            userCredential.user.emailVerified,
          );
        } catch (error) {
          if (error instanceof FirebaseError) {
            console.warn("[auth] email-link sign-in rejected", {
              code: error.code,
            });
            return null;
          }

          console.error("[auth] email-link sign-in failed", error);
          throw error;
        }
      },
    }),
  ],
});
