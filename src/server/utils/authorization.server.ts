import { isVerifiedRole, type Role } from "~/services/prisma.client";

export type AuthorizationUser = {
  role: Role;
  emailVerified: boolean;
};

export type AuthorizationDecision =
  | { allowed: true }
  | {
      allowed: false;
      statusCode: 400 | 403;
      statusMessage: "Unauthenticated" | "Unauthorized";
    };

export function normalizeAuthorizationPath(path: string): string {
  const withoutQuery = path.split("?")[0] ?? "";
  const normalized = withoutQuery.replace(/\/+$/, "");

  return normalized || "/";
}

function deny(
  statusCode: 400 | 403,
  statusMessage: "Unauthenticated" | "Unauthorized",
): AuthorizationDecision {
  return { allowed: false, statusCode, statusMessage };
}

function allowIf(condition: boolean): AuthorizationDecision {
  return condition ? { allowed: true } : deny(400, "Unauthorized");
}

export function authorizeApiRequest(input: {
  path: string;
  method: string;
  user: AuthorizationUser | null;
}): AuthorizationDecision {
  const pathname = normalizeAuthorizationPath(input.path);

  if (!pathname.startsWith("/api") && !pathname.startsWith("/admin")) {
    return { allowed: true };
  }

  if (pathname.startsWith("/api/auth")) {
    return { allowed: true };
  }

  const user = input.user;
  if (!user) {
    return deny(403, "Unauthenticated");
  }

  const method = input.method.toUpperCase();
  const isAdminPath =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/api/admin" ||
    pathname.startsWith("/api/admin/");

  if (isAdminPath) {
    return allowIf(isVerifiedRole(user, "ADMIN"));
  }

  const isSelfUsersPath =
    pathname === "/api/users/me" || pathname.startsWith("/api/users/me/");
  const isAdminUserLookup =
    method === "GET" &&
    (pathname === "/api/users" ||
      (pathname.startsWith("/api/users/") && !isSelfUsersPath));

  if (isAdminUserLookup) {
    return allowIf(isVerifiedRole(user, "ADMIN"));
  }

  const isMe = pathname === "/api/users/me";

  if (method === "GET") {
    if (isMe) {
      return { allowed: true };
    }

    return allowIf(isVerifiedRole(user, "VIEWER"));
  }

  if (method === "POST") {
    if (pathname === "/api/users/me/resend-verification") {
      return { allowed: true };
    }

    if (pathname === "/api/users/me/avatar") {
      return allowIf(isVerifiedRole(user, "VIEWER"));
    }

    return allowIf(isVerifiedRole(user, "EDITOR"));
  }

  if (method === "PATCH" && isMe) {
    return allowIf(isVerifiedRole(user, "VIEWER"));
  }

  return allowIf(isVerifiedRole(user, "EDITOR"));
}
