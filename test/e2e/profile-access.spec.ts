import type { Page } from "@playwright/test";
import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { waitForMailjetMessage } from "./support/email";
import { TEST_USERS } from "./support/fixtures-data";
import { mockJsonRoute } from "./support/routes";
import { expect, test, waitForHydration } from "./support/test";
import { extractActionLink } from "./support/wiremock";

type SessionHarness = {
  asUser: (key: "admin" | "unverified") => Promise<{ page: Page }>;
  guest: () => Promise<{ page: Page }>;
};

async function pushClientRoute(page: Page, path: string) {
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
    if (!app) {
      throw new Error("Nuxt app is not mounted");
    }
    await app.config.globalProperties.$router.push(target);
  }, path);
  await expect.poll(() => new URL(page.url()).pathname).toBe(path);
}

async function visitInstall(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
}

async function refreshSession(page: Page) {
  const responsePromise = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/session",
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
}

async function verifyUnverifiedViewer(harness: SessionHarness) {
  const { page: adminPage } = await harness.asUser("admin");
  await adminPage.goto("/admin/users");
  await waitForHydration(adminPage);
  await adminPage
    .locator(
      `[data-cy="admin-user-send-verification-${TEST_USERS.unverified.id}"]`,
    )
    .click();
  await adminPage.waitForURL(
    (url) => url.pathname === "/admin/users/send-verification-email",
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/admin/users");

  const message = await waitForMailjetMessage(TEST_USERS.unverified.email);
  const link = extractActionLink(message.text);
  const { page: guestPage } = await harness.guest();
  await guestPage.goto(link);
  await waitForHydration(guestPage);
  await guestPage.waitForURL((url) => url.pathname === "/email-verified");

  const db = getDb();
  const verified = await db.query(
    'select "emailVerified" from "User" where id = $1',
    [TEST_USERS.unverified.id],
  );
  expect(verified.rows[0]?.emailVerified).toBe(true);
  expect(
    (await getEmulatorUser(TEST_USERS.unverified.email)).emailVerified,
  ).toBe(true);
}

async function expectUnverifiedBannerBelowNavbar(page: Page) {
  const banner = page.locator(".alert.alert-warning");
  await expect(banner).toBeVisible();
  const metrics = await banner.evaluate((element) => {
    const navbar = element.ownerDocument.querySelector(".navbar");
    return {
      hasNavbar: Boolean(navbar),
      bannerTop: element.getBoundingClientRect().top,
      navbarBottom: navbar?.getBoundingClientRect().bottom ?? 0,
    };
  });
  expect(metrics.hasNavbar).toBe(true);
  await expect
    .poll(async () => {
      const current = await banner.evaluate((element) => {
        const navbar = element.ownerDocument.querySelector(".navbar");
        return {
          bannerTop: element.getBoundingClientRect().top,
          navbarBottom: navbar?.getBoundingClientRect().bottom ?? 0,
        };
      });
      return current.bannerTop >= current.navbarBottom;
    })
    .toBe(true);
}

test("hides profile edit and avatar controls for an unverified viewer", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverified");
  await visitInstall(page);

  await pushClientRoute(page, "/users/me/profile");
  await expect(
    page.locator('[data-cy="profile-verify-email-note"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-verify-email-note"]'),
  ).toContainText(
    "Verify your email to edit your profile or upload an avatar.",
  );
  await expect(page.locator('[data-cy="profile-edit-link"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="profile-upload-avatar-link"]'),
  ).toHaveCount(0);

  await pushClientRoute(page, "/users/me/profile/edit");
  await expect(
    page.locator('[data-cy="profile-edit-verify-message"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-edit-verify-message"]'),
  ).toContainText(
    "Verify your email to edit your profile or upload an avatar.",
  );
  await expect(page.locator('input[name="name"]')).toHaveCount(0);

  await pushClientRoute(page, "/users/me/profile/upload-avatar");
  await expect(
    page.locator('[data-cy="profile-avatar-verify-message"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-avatar-verify-message"]'),
  ).toContainText(
    "Verify your email to edit your profile or upload an avatar.",
  );
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test("updates profile controls and card icon when an unverified viewer verifies in place", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverified");
  await visitInstall(page);
  await pushClientRoute(page, "/users/me/profile");
  await expect(
    page.locator('[data-cy="profile-verify-email-note"]'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="profile-unverified-icon"]')).toHaveCount(
    1,
  );
  await expect(page.locator('[data-cy="profile-verified-icon"]')).toHaveCount(
    0,
  );
  await expect(page.locator('[data-cy="profile-edit-link"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="profile-upload-avatar-link"]'),
  ).toHaveCount(0);

  await verifyUnverifiedViewer(harness);
  await refreshSession(page);

  await expect(page.locator('[data-cy="profile-edit-link"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-upload-avatar-link"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-verify-email-note"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="profile-unverified-icon"]')).toHaveCount(
    0,
  );
  await expect(page.locator('[data-cy="profile-verified-icon"]')).toBeVisible();
});

test("updates a mounted guarded profile route when an unverified viewer verifies in place", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverified");
  await visitInstall(page);
  await pushClientRoute(page, "/users/me/profile/edit");
  await expect(
    page.locator('[data-cy="profile-edit-verify-message"]'),
  ).toBeVisible();
  await expect(page.locator('input[name="name"]')).toHaveCount(0);

  await verifyUnverifiedViewer(harness);
  await refreshSession(page);

  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(
    page.locator('[data-cy="profile-edit-verify-message"]'),
  ).toHaveCount(0);
});

test("updates a mounted upload-avatar route when an unverified viewer verifies in place", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverified");
  await visitInstall(page);
  await pushClientRoute(page, "/users/me/profile/upload-avatar");
  await expect(
    page.locator('[data-cy="profile-avatar-verify-message"]'),
  ).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);

  await verifyUnverifiedViewer(harness);
  await refreshSession(page);

  await expect(page.locator('input[type="file"]')).toHaveCount(1);
  await expect(
    page.locator('[data-cy="profile-avatar-verify-message"]'),
  ).toHaveCount(0);
});

test("keeps the unverified banner and resend button below the fixed navbar and clickable", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverified");
  await mockJsonRoute(page, /\/api\/users\/me\/resend-verification/, {
    body: { sent: true },
  });
  await visitInstall(page);

  await expectUnverifiedBannerBelowNavbar(page);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/users/me/resend-verification") &&
      response.request().method() === "POST",
  );
  await page.locator('[data-cy="resend-verification"]').click();
  await responsePromise;
  await expect(page.getByText("Verification email sent")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expectUnverifiedBannerBelowNavbar(page);
});

test("keeps profile edit and avatar controls for a verified viewer", async ({
  harness,
}) => {
  const { page } = await harness.asUser("viewer");
  await visitInstall(page);

  await pushClientRoute(page, "/users/me/profile");
  await expect(page.locator('[data-cy="profile-edit-link"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-upload-avatar-link"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="profile-verify-email-note"]'),
  ).toHaveCount(0);

  await pushClientRoute(page, "/users/me/profile/edit");
  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(
    page.locator('[data-cy="profile-edit-verify-message"]'),
  ).toHaveCount(0);

  await pushClientRoute(page, "/users/me/profile/upload-avatar");
  await expect(page.locator('input[type="file"]')).toHaveCount(1);
  await expect(
    page.locator('[data-cy="profile-avatar-verify-message"]'),
  ).toHaveCount(0);
});
