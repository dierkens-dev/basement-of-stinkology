import type { Page } from "@playwright/test";
import { TEST_USERS } from "./support/fixtures-data";
import { mockJsonRoute } from "./support/routes";
import {
  pushClientRoute,
  refreshSessionOnVisibility,
  verifyUserEmail,
} from "./support/session";
import { expect, test, waitForHydration } from "./support/test";

async function visitInstall(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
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

  await verifyUserEmail(harness, {
    email: TEST_USERS.unverified.email,
    userId: TEST_USERS.unverified.id,
  });
  await refreshSessionOnVisibility(page);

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

  await verifyUserEmail(harness, {
    email: TEST_USERS.unverified.email,
    userId: TEST_USERS.unverified.id,
  });
  await refreshSessionOnVisibility(page);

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

  await verifyUserEmail(harness, {
    email: TEST_USERS.unverified.email,
    userId: TEST_USERS.unverified.id,
  });
  await refreshSessionOnVisibility(page);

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
