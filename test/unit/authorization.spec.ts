import { describe, expect, it } from "vitest";
import {
  authorizeApiRequest,
  normalizeAuthorizationPath,
  type AuthorizationUser,
} from "~/server/utils/authorization.server";

const user = (
  role: AuthorizationUser["role"],
  emailVerified = true,
): AuthorizationUser => ({ role, emailVerified });

describe("normalizeAuthorizationPath", () => {
  it("strips query strings and trailing slashes but preserves path data", () => {
    expect(normalizeAuthorizationPath("/api/users/me/?x=1#h")).toBe(
      "/api/users/me",
    );
    expect(normalizeAuthorizationPath("/api/users/me/")).toBe("/api/users/me");
    expect(normalizeAuthorizationPath("/api/users/#foo")).toBe(
      "/api/users/#foo",
    );
    expect(normalizeAuthorizationPath("/")).toBe("/");
  });
});

describe("authorizeApiRequest", () => {
  it("allows non-api, non-admin, and auth paths without a user", () => {
    for (const path of [
      "/health",
      "/api/auth/session",
      "/api/auth/providers",
    ]) {
      expect(authorizeApiRequest({ path, method: "GET", user: null })).toEqual({
        allowed: true,
      });
    }
  });

  it("denies protected paths without a user with 403 Unauthenticated", () => {
    const paths = [
      "/api/events/active",
      "/api/watch-lists/movies",
      "/api/users/me",
      "/admin/users",
      "/api/movie-viewings/abc",
    ];

    for (const path of paths) {
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        expect(authorizeApiRequest({ path, method, user: null })).toEqual({
          allowed: false,
          statusCode: 403,
          statusMessage: "Unauthenticated",
        });
      }
    }
  });

  it("requires a verified admin for admin paths", () => {
    for (const path of [
      "/api/admin/users",
      "/api/admin/users/x",
      "/admin",
      "/admin/users",
    ]) {
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("ADMIN"),
          }),
        ).toEqual({ allowed: true });
        expect(
          authorizeApiRequest({ path, method, user: user("EDITOR") }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
        expect(
          authorizeApiRequest({ path, method, user: user("VIEWER") }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("ADMIN", false),
          }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
      }
    }
  });

  it("restricts the admin user lookup and allows the self profile exception", () => {
    expect(
      authorizeApiRequest({
        path: "/api/users/abc",
        method: "GET",
        user: user("ADMIN"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/abc?x=1/",
        method: "GET",
        user: user("ADMIN"),
      }),
    ).toEqual({ allowed: true });

    for (const subject of [
      user("EDITOR"),
      user("VIEWER"),
      user("ADMIN", false),
    ]) {
      expect(
        authorizeApiRequest({
          path: "/api/users/abc",
          method: "GET",
          user: subject,
        }),
      ).toMatchObject({ allowed: false, statusCode: 400 });
    }

    for (const subject of [
      user("VIEWER"),
      user("EDITOR"),
      user("ADMIN"),
      user("VIEWER", false),
      user("EDITOR", false),
      user("ADMIN", false),
    ]) {
      expect(
        authorizeApiRequest({
          path: "/api/users/me",
          method: "GET",
          user: subject,
        }),
      ).toEqual({ allowed: true });
      expect(
        authorizeApiRequest({
          path: "/api/users/me/",
          method: "GET",
          user: subject,
        }),
      ).toEqual({ allowed: true });
    }

    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "GET",
        user: user("VIEWER"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "GET",
        user: user("VIEWER", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
  });

  it("admin-gates decoded hash and double-slash user lookup variants", () => {
    for (const path of [
      "/api/users/#foo",
      "/api/users/me#foo",
      "/api/users//",
      "/api/users//foo",
      "/api/users/abc",
    ]) {
      expect(
        authorizeApiRequest({
          path,
          method: "GET",
          user: user("ADMIN"),
        }),
      ).toEqual({ allowed: true });
      expect(
        authorizeApiRequest({
          path,
          method: "GET",
          user: user("VIEWER"),
        }),
      ).toMatchObject({ allowed: false, statusCode: 400 });
      expect(
        authorizeApiRequest({
          path,
          method: "GET",
          user: user("EDITOR"),
        }),
      ).toMatchObject({ allowed: false, statusCode: 400 });
    }

    expect(
      authorizeApiRequest({
        path: "/api/users/me",
        method: "GET",
        user: user("VIEWER", false),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/",
        method: "GET",
        user: user("VIEWER", false),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "GET",
        user: user("VIEWER"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "GET",
        user: user("VIEWER", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
  });

  it("requires a verified viewer for data GETs", () => {
    const paths = [
      "/api/events/active",
      "/api/events",
      "/api/watch-lists/movies",
      "/api/movies/search",
      "/api/users/me/watch-list",
    ];

    for (const path of paths) {
      expect(
        authorizeApiRequest({ path, method: "GET", user: user("VIEWER") }),
      ).toEqual({ allowed: true });
      for (const role of ["VIEWER", "EDITOR", "ADMIN"] as const) {
        expect(
          authorizeApiRequest({
            path,
            method: "GET",
            user: user(role, false),
          }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
      }
    }
  });

  it("applies POST exceptions and editor rules", () => {
    expect(
      authorizeApiRequest({
        path: "/api/users/me/resend-verification",
        method: "POST",
        user: user("VIEWER", false),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/avatar",
        method: "POST",
        user: user("VIEWER"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/avatar",
        method: "POST",
        user: user("VIEWER", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "POST",
        user: user("EDITOR"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "POST",
        user: user("ADMIN"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "POST",
        user: user("VIEWER"),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
    expect(
      authorizeApiRequest({
        path: "/api/users/me/watch-list",
        method: "POST",
        user: user("EDITOR", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
  });

  it("allows verified viewer self-profile PATCH and restricts other mutations", () => {
    expect(
      authorizeApiRequest({
        path: "/api/users/me",
        method: "PATCH",
        user: user("VIEWER"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/users/me",
        method: "PATCH",
        user: user("VIEWER", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });

    for (const path of [
      "/api/movie-viewings/abc",
      "/api/movie-viewings/abc?x=1/",
    ]) {
      for (const method of ["PATCH", "DELETE"]) {
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("EDITOR"),
          }),
        ).toEqual({ allowed: true });
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("ADMIN"),
          }),
        ).toEqual({ allowed: true });
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("VIEWER"),
          }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
        expect(
          authorizeApiRequest({
            path,
            method,
            user: user("EDITOR", false),
          }),
        ).toMatchObject({ allowed: false, statusCode: 400 });
      }
    }

    expect(
      authorizeApiRequest({
        path: "/api/events/abc",
        method: "PUT",
        user: user("EDITOR"),
      }),
    ).toEqual({ allowed: true });
    expect(
      authorizeApiRequest({
        path: "/api/events/abc",
        method: "PUT",
        user: user("VIEWER"),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
    expect(
      authorizeApiRequest({
        path: "/api/events/abc",
        method: "PUT",
        user: user("EDITOR", false),
      }),
    ).toMatchObject({ allowed: false, statusCode: 400 });
  });
});
