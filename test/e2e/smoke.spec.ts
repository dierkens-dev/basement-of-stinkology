import { E2E_PASSWORD, TEST_USERS } from "./support/fixtures-data";
import { expect, test, waitForHydration } from "./support/test";

test("admin smoke", async ({ harness }) => {
  const { context, page } = await harness.asUser("admin");
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-landing"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="signed-in-brand"]').first(),
  ).toBeVisible();

  const usersResponse = await context.request.get("/api/admin/users");
  expect(usersResponse.status()).toBe(200);
  const users = (await usersResponse.json()) as Array<{
    email: string;
    isRegistered: boolean;
  }>;
  for (const email of [
    TEST_USERS.admin.email,
    TEST_USERS.editor.email,
    TEST_USERS.viewer.email,
    TEST_USERS.unverified.email,
    TEST_USERS.unverifiedEditor.email,
  ]) {
    expect(users.find((user) => user.email === email)?.isRegistered).toBe(true);
  }
  expect(
    users.find((user) => user.email === TEST_USERS.invited.email)?.isRegistered,
  ).toBe(false);

  await page.goto("/admin/users");
  await waitForHydration(page);
  await expect(page.locator("table")).toContainText(TEST_USERS.admin.email);
  await expect(page.locator("table")).toContainText(TEST_USERS.invited.email);
});

test("editor smoke", async ({ harness }) => {
  const { context, page } = await harness.asUser("editor");
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  const adminResponse = await context.request.get("/api/admin/users");
  expect(adminResponse.status()).toBe(400);
  expect((await adminResponse.json()).statusMessage).toBe("Unauthorized");

  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  await expect(
    page.locator('a[href="/users/me/watch-list/add-movie"]'),
  ).toBeVisible();
  await expect(page.locator('a[href="/admin/users"]')).toHaveCount(0);
});

test("viewer smoke", async ({ harness }) => {
  const { context, page } = await harness.asUser("viewer");
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  const adminResponse = await context.request.get("/api/admin/users");
  expect(adminResponse.status()).toBe(400);
  const watchListResponse = await context.request.get(
    "/api/users/me/watch-list",
  );
  expect(watchListResponse.status()).toBe(200);
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  await expect(
    page.locator('a[href="/users/me/watch-list/add-movie"]'),
  ).toHaveCount(0);
});

test("protected URL redirects to sign-in and returns after login", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/events");
  await page.waitForURL((url) => url.pathname === "/sign-in");
  const callbackUrl = new URL(page.url()).searchParams.get("callbackUrl");
  expect(callbackUrl).not.toBeNull();
  expect(new URL(callbackUrl ?? "", page.url()).pathname).toBe("/events");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(TEST_USERS.admin.email);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/events");
  await expect(
    page.locator('[data-cy="signed-in-brand"]').first(),
  ).toBeVisible();
});

test("fresh login and sign-out callback redirect", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in?callbackUrl=/events");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(TEST_USERS.admin.email);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/events");
  await expect(
    page.locator('[data-cy="signed-in-brand"]').first(),
  ).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('[data-cy="main-nav-drawer"]').click();
  await page.locator('[data-cy="sign-out-mobile"]').click();
  await page.locator("#submitButton").click();
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=.*events/);
  await waitForHydration(page);

  await page.locator('input[name="email"]').fill(TEST_USERS.admin.email);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/events");
});
