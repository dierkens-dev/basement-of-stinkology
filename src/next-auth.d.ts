import type { User } from "./generated/prisma/browser";

declare module "next-auth" {
  interface Session {
    user: User;
  }
}
