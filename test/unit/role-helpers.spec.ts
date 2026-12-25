import { describe, expect, it } from "vitest";
import {
  isAdmin,
  isEditor,
  isRoleLevel,
  isVerifiedRole,
  isViewer,
} from "../../src/services/prisma.client";

const user = (role: "VIEWER" | "EDITOR" | "ADMIN", emailVerified: boolean) =>
  ({ role, emailVerified }) as Parameters<typeof isAdmin>[0];

describe("shared role predicates", () => {
  it("requires emailVerified and role level in isVerifiedRole", () => {
    expect(
      isVerifiedRole({ role: "VIEWER", emailVerified: true }, "VIEWER"),
    ).toBe(true);
    expect(
      isVerifiedRole({ role: "EDITOR", emailVerified: true }, "VIEWER"),
    ).toBe(true);
    expect(
      isVerifiedRole({ role: "ADMIN", emailVerified: true }, "ADMIN"),
    ).toBe(true);
    expect(
      isVerifiedRole({ role: "ADMIN", emailVerified: false }, "VIEWER"),
    ).toBe(false);
    expect(
      isVerifiedRole({ role: "EDITOR", emailVerified: false }, "VIEWER"),
    ).toBe(false);
    expect(
      isVerifiedRole({ role: "VIEWER", emailVerified: true }, "EDITOR"),
    ).toBe(false);
    expect(isVerifiedRole(null, "VIEWER")).toBe(false);
    expect(isVerifiedRole(undefined, "VIEWER")).toBe(false);
  });

  it("keeps UI helpers aligned with the shared predicate", () => {
    expect(isAdmin(user("ADMIN", true))).toBe(true);
    expect(isAdmin(user("ADMIN", false))).toBe(false);
    expect(isAdmin(user("EDITOR", true))).toBe(false);
    expect(isEditor(user("EDITOR", true))).toBe(true);
    expect(isEditor(user("EDITOR", false))).toBe(false);
    expect(isEditor(user("VIEWER", true))).toBe(false);
    expect(isRoleLevel(user("EDITOR", true), "VIEWER")).toBe(true);
    expect(isViewer(user("VIEWER", false))).toBe(true);
  });
});
