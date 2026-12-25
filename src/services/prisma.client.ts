import type { Role, User } from "../generated/prisma/browser";

export type { Role };

export const RoleLevel: Record<Role, number> = {
  VIEWER: 100,
  EDITOR: 200,
  ADMIN: 300,
};

export type VerifiedRoleUser = {
  role: Role;
  emailVerified: boolean;
};

export function isRoleLevel(user: Pick<User, "role">, role: Role) {
  return RoleLevel[user.role] >= RoleLevel[role];
}

export function isVerifiedRole(
  user: VerifiedRoleUser | null | undefined,
  role: Role,
) {
  return Boolean(
    user && user.emailVerified && RoleLevel[user.role] >= RoleLevel[role],
  );
}

export function isAdmin(user?: User) {
  return isVerifiedRole(user, "ADMIN");
}

export function isEditor(user?: User) {
  return isVerifiedRole(user, "EDITOR");
}

export function isViewer(user?: User) {
  return user && isRoleLevel(user, "VIEWER");
}
