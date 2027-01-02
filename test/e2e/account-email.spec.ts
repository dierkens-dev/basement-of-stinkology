import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { waitForMailjetMessage } from "./support/email";
import { E2E_PASSWORD, TEST_USERS } from "./support/fixtures-data";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";
import { extractActionLink } from "./support/wiremock";

test("admin invite email-link sign-in", async ({ harness }) => {
  const { context, page } = await harness.asUser("admin");
  const inviteEmail = "new-invitee@example.test";
  await page.goto("/admin/users/invite-user");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(inviteEmail);
  await page.locator('select[name="role"]').selectOption("EDITOR");
  await page.getByRole("button", { name: "Invite" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/users");

  const db = getDb();
  const invited = await db.query(
    'select "emailVerified", role from "User" where email = $1',
    [inviteEmail],
  );
  expect(invited.rows[0]?.emailVerified).toBe(false);
  expect(invited.rows[0]?.role).toBe("EDITOR");

  const adminUsersResponse = await context.request.get("/api/admin/users");
  const adminUsers = (await adminUsersResponse.json()) as Array<{
    email: string;
    isRegistered: boolean;
    role: string;
  }>;
  const invitedUser = adminUsers.find((user) => user.email === inviteEmail);
  expect(invitedUser?.isRegistered).toBe(false);
  expect(invitedUser?.role).toBe("EDITOR");

  const message = await waitForMailjetMessage(inviteEmail);
  expect(message.subject).toBe(
    "You've been invited to the Basement of Stinkology",
  );
  const link = extractActionLink(message.text);
  expect(link).toMatch(/\/users\/profile\/action\?/);
  expect(link).toContain("mode=signIn");
  expect(link).toContain("oobCode=");

  const { page: guestPage } = await harness.guest();
  await guestPage.goto(link);
  await waitForHydration(guestPage);
  await guestPage.waitForURL((url) => url.pathname === "/");
  await expect(
    guestPage.locator('[data-cy="signed-in-brand"]').first(),
  ).toBeVisible();

  const verified = await db.query(
    'select "emailVerified", role from "User" where email = $1',
    [inviteEmail],
  );
  expect(verified.rows[0]?.emailVerified).toBe(true);
  expect(verified.rows[0]?.role).toBe("EDITOR");
  const refreshedAdminUsers = (await (
    await context.request.get("/api/admin/users")
  ).json()) as Array<{
    email: string;
    isRegistered: boolean;
    role: string;
  }>;
  const refreshedInvitedUser = refreshedAdminUsers.find(
    (user) => user.email === inviteEmail,
  );
  expect(refreshedInvitedUser?.isRegistered).toBe(true);
  expect(refreshedInvitedUser?.role).toBe("EDITOR");
});

test("password reset and new-password sign-in", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  await page.goto("/password-reset");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(TEST_USERS.viewer.email);
  await page.getByRole("button", { name: "Reset Password" }).click();
  await expect(page.getByText("If an account exists")).toBeVisible();

  const message = await waitForMailjetMessage(TEST_USERS.viewer.email);
  expect(message.subject).toBe(
    "Reset your password for Basement of Stinkology",
  );
  const link = extractActionLink(message.text);
  expect(link).toMatch(/\/users\/profile\/action\?/);
  expect(link).toContain("mode=resetPassword");

  await page.goto(link);
  await waitForHydration(page);
  await page.waitForURL((url) => url.pathname === "/password-update");
  const newPassword = "New-E2e-Password-456!";
  await page.locator('input[name="password"]').fill(newPassword);
  await page.getByRole("button", { name: "Update Password" }).click();
  await page.waitForURL((url) => url.pathname === "/sign-in");

  const { page: newLoginPage } = await harness.guest();
  await newLoginPage.goto("/sign-in");
  await waitForHydration(newLoginPage);
  await newLoginPage
    .locator('input[name="email"]')
    .fill(TEST_USERS.viewer.email);
  await newLoginPage.locator('input[name="password"]').fill(newPassword);
  await newLoginPage.locator('button[type="submit"]').click();
  await newLoginPage.waitForURL((url) => url.pathname === "/");
  await expect(
    newLoginPage.locator('[data-cy="signed-in-brand"]').first(),
  ).toBeVisible();

  const { page: rejectedPage } = await harness.guest();
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 401/i,
    "Expected 401 from rejected old-password sign-in",
  );
  await rejectedPage.goto("/sign-in");
  await waitForHydration(rejectedPage);
  await rejectedPage
    .locator('input[name="email"]')
    .fill(TEST_USERS.viewer.email);
  await rejectedPage.locator('input[name="password"]').fill(E2E_PASSWORD);
  await rejectedPage.locator('button[type="submit"]').click();
  await expect(
    rejectedPage.getByText("Incorrect sign in credentials."),
  ).toBeVisible();
  expect(new URL(rejectedPage.url()).pathname).toBe("/sign-in");
});

test("email verification action link", async ({ harness }) => {
  const { context, page } = await harness.asUser("admin");
  await page.goto("/admin/users");
  await waitForHydration(page);
  await page
    .locator(
      `a[href^="/admin/users/send-verification-email"][href*="${TEST_USERS.unverified.id}"]`,
    )
    .click();
  await page.waitForURL((url) =>
    url.pathname.startsWith("/admin/users/send-verification-email"),
  );
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/users");

  const message = await waitForMailjetMessage(TEST_USERS.unverified.email);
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
  expect(new URL(guestPage.url()).searchParams.get("email")).toBe(
    TEST_USERS.unverified.email,
  );

  const db = getDb();
  const verified = await db.query(
    'select "emailVerified", role from "User" where id = $1',
    [TEST_USERS.unverified.id],
  );
  expect(verified.rows[0]?.emailVerified).toBe(true);
  expect(verified.rows[0]?.role).toBe("VIEWER");
  expect(
    (await getEmulatorUser(TEST_USERS.unverified.email)).emailVerified,
  ).toBe(true);
  const adminUsers = (await (
    await context.request.get("/api/admin/users")
  ).json()) as Array<{ email: string; isRegistered: boolean; role: string }>;
  const verifiedUser = adminUsers.find(
    (user) => user.email === TEST_USERS.unverified.email,
  );
  expect(verifiedUser?.isRegistered).toBe(true);
  expect(verifiedUser?.role).toBe("VIEWER");

  const { page: viewerPage } = await harness.asUser("unverified");
  await viewerPage.goto("/");
  await waitForHydration(viewerPage);
  await expect(viewerPage.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(
    viewerPage.locator(".alert-warning", { hasText: "Verify your email" }),
  ).toHaveCount(0);
  await expect(
    viewerPage.locator('[data-cy="resend-verification"]'),
  ).toHaveCount(0);
});
