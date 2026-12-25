import { RoleLevel, type Role } from "~/services/prisma.client";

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
  const withoutHash = withoutQuery.split("#")[0] ?? "";
  const normalized = withoutHash.replace(/\/+$/, "");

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
    return allowIf(user.role === "ADMIN" && user.emailVerified);
  }

  const isGetUserById =
    method === "GET" && /^\/api\/users\/(?!me(?:\/|$))[^/]+$/.test(pathname);

  if (isGetUserById) {
    return allowIf(user.role === "ADMIN" && user.emailVerified);
  }

  const isMe = pathname === "/api/users/me";

  if (method === "GET") {
    if (isMe) {
      return { allowed: true };
    }

    return allowIf(
      RoleLevel[user.role] >= RoleLevel["VIEWER"] && user.emailVerified,
    );
  }

  if (method === "POST") {
    if (pathname === "/api/users/me/resend-verification") {
      return { allowed: true };
    }

    if (pathname === "/api/users/me/avatar") {
      return allowIf(
        RoleLevel[user.role] >= RoleLevel["VIEWER"] && user.emailVerified,
      );
    }

    return allowIf(
      RoleLevel[user.role] >= RoleLevel["EDITOR"] && user.emailVerified,
    );
  }

  if (method === "PATCH" && isMe) {
    return allowIf(
      RoleLevel[user.role] >= RoleLevel["VIEWER"] && user.emailVerified,
    );
  }

  return allowIf(
    RoleLevel[user.role] >= RoleLevel["EDITOR"] && user.emailVerified,
  );
}
