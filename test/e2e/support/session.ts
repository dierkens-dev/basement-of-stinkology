import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { getEmulatorUser } from "./auth-emulator";
import { getDb } from "./db";
import { waitForMailjetMessage } from "./email";
import { TEST_USERS } from "./fixtures-data";
import { waitForHydration } from "./test";
import { extractActionLink } from "./wiremock";

export const SESSION_EXPIRES = "2099-01-01T00:00:00.000Z";

export const editorSessionPayload = {
  user: {
    id: "test-editor",
    email: "editor@example.com",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
  expires: SESSION_EXPIRES,
};

export const editorBSessionPayload = {
  user: {
    ...editorSessionPayload.user,
    id: "test-editor-b",
    email: "editor-b@example.com",
    name: "Editor B",
  },
  expires: SESSION_EXPIRES,
};

export const adminSessionPayload = {
  user: {
    id: "test-admin",
    email: "admin@example.com",
    name: "Admin",
    role: "ADMIN",
    emailVerified: true,
    avatar: null,
  },
  expires: SESSION_EXPIRES,
};

export const unverifiedEditorSessionPayload = {
  user: {
    id: TEST_USERS.unverifiedEditor.id,
    email: TEST_USERS.unverifiedEditor.email,
    name: "unverified-editor",
    role: "EDITOR",
    emailVerified: false,
    avatar: null,
  },
  expires: SESSION_EXPIRES,
};

export async function triggerVisibilityRefresh(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

export function waitForSessionResponse(page: Page) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/session";
  });
}

export async function refreshSessionOnVisibility(page: Page) {
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  const response = await sessionResponse;
  expect(response.ok()).toBe(true);
  return response;
}

export async function pushClientRoute(page: Page, path: string) {
  const expectedPathname = new URL(path, "http://localhost").pathname;
  await page.evaluate(async (target) => {
    const app = (
      document.querySelector("#__nuxt") as unknown as {
        __vue_app__?: {
          config: {
            globalProperties: {
              $router: { push: (path: string) => Promise<unknown> };
            };
          };
        };
      }
    )?.__vue_app__;
    if (!app) throw new Error("Nuxt app not ready");
    await app.config.globalProperties.$router.push(target);
  }, path);
  await page.waitForURL((url) => url.pathname === expectedPathname);
}

type VerifyHarness = {
  asUser: (
    key: "admin",
    options?: {
      contextOptions?: { viewport?: { width: number; height: number } };
    },
  ) => Promise<{ page: Page }>;
  guest: () => Promise<{ page: Page }>;
};

export async function verifyUserEmail(
  harness: VerifyHarness,
  input: { email: string; userId: string },
) {
  const { email, userId } = input;
  const { page: adminPage } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 1280, height: 800 } },
  });
  await adminPage.goto("/admin/users");
  await waitForHydration(adminPage);
  await adminPage
    .locator(`[data-cy="admin-user-send-verification-${userId}"]`)
    .click();
  await adminPage.waitForURL((url) =>
    url.pathname.startsWith("/admin/users/send-verification-email"),
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/admin/users");

  const message = await waitForMailjetMessage(email);
  expect(message.subject).toBe(
    "Verify your email for the Basement of Stinkology",
  );
  const link = extractActionLink(message.text);
  expect(link).toMatch(/\/users\/profile\/action\?/);
  expect(link).toContain("mode=verifyEmail");

  const { page: guestPage } = await harness.guest();
  await guestPage.goto(link);
  await waitForHydration(guestPage);
  await guestPage.waitForURL((url) => url.pathname === "/email-verified");
  expect(new URL(guestPage.url()).searchParams.get("email")).toBe(email);

  const db = getDb();
  const verified = await db.query(
    'select "emailVerified" from "User" where id = $1',
    [userId],
  );
  expect(
    (verified.rows[0] as { emailVerified: boolean } | undefined)?.emailVerified,
  ).toBe(true);
  const emulatorUser = await getEmulatorUser(email);
  expect(emulatorUser.emailVerified).toBe(true);
}
