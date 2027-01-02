import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { waitForMailjetMessage } from "./support/email";
import { TEST_USERS } from "./support/fixtures-data";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";
import { addWiremockStub, getMailjetMessages } from "./support/wiremock";

test("admin edits another user from the manage users table", async ({
  harness,
}) => {
  const { page } = await harness.asUser("admin");
  await page.goto("/admin/users");
  await waitForHydration(page);
  await page
    .locator(`[data-cy="admin-user-edit-${TEST_USERS.viewer.id}"]`)
    .click();
  await page.waitForURL((url) => url.pathname === "/admin/users/edit");
  const nameInput = page.locator('input[name="name"]');
  await expect(nameInput).toBeVisible();
  await nameInput.fill("Updated Viewer");
  await page.locator('select[name="role"]').selectOption("EDITOR");
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/users");

  const row = page.locator("tbody tr", { hasText: TEST_USERS.viewer.email });
  await expect(row).toContainText("Updated Viewer");
  await expect(row).toContainText("EDITOR");

  const db = getDb();
  const updated = await db.query(
    'select name, role from "User" where id = $1',
    [TEST_USERS.viewer.id],
  );
  expect(updated.rows[0]).toEqual({ name: "Updated Viewer", role: "EDITOR" });
});

test("duplicate invite shows an inline error without adding a user or sending email", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.asUser("admin");
  await page.goto("/admin/users/invite-user");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(TEST_USERS.editor.email);
  await page.locator('select[name="role"]').selectOption("VIEWER");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/admin\/users/i,
    "Expected 400 duplicate-invite validation response",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/admin/users" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Invite" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(400);
  await expect(
    page.getByText("Couldn't invite this user. Try again."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/users\/invite-user/);
  await expect(
    page.getByRole("heading", { name: "Invite User" }),
  ).toBeVisible();

  const db = getDb();
  const rows = await db.query(
    'select count(*)::int as count from "User" where email = $1',
    [TEST_USERS.editor.email],
  );
  expect(rows.rows[0]?.count).toBe(1);
  const messages = (await getMailjetMessages()).filter(
    (message) => message.to === TEST_USERS.editor.email,
  );
  expect(messages).toHaveLength(0);
});

test("failed Mailjet invite rolls back Prisma and leaves no emulator user", async ({
  harness,
}, testInfo) => {
  await addWiremockStub({
    request: { method: "POST", urlPath: "/v3.1/send" },
    response: {
      status: 502,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ErrorMessage: "simulated Mailjet failure" }),
    },
    priority: 1,
  });
  const email = "failed-invite@example.test";
  const { page } = await harness.asUser("admin");
  await page.goto("/admin/users/invite-user");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('select[name="role"]').selectOption("VIEWER");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 502.*\/api\/admin\/users/i,
    "Expected 502 failed-invite response",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/admin/users" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Invite" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(502);
  await expect(
    page.getByText("Couldn't send the invitation email. Try again."),
  ).toBeVisible();

  const db = getDb();
  const users = await db.query('select id from "User" where email = $1', [
    email,
  ]);
  expect(users.rows).toHaveLength(0);
  const message = await waitForMailjetMessage(email, { status: 502 });
  expect(message.status).toBe(502);
  const messages = (await getMailjetMessages()).filter(
    (entry) => entry.to === email,
  );
  expect(messages).toHaveLength(1);
  expect(messages[0]?.status).toBe(502);
  await expect(getEmulatorUser(email)).rejects.toThrow();
});

test("admin deletes another user and the table updates", async ({
  harness,
}) => {
  const { page: adminPage } = await harness.asUser("admin");
  const { page: editorPage } = await harness.asUser("editor");
  await Promise.all([
    adminPage.goto("/admin/users"),
    editorPage.goto("/movies/what-to-watch"),
  ]);
  await Promise.all([
    waitForHydration(adminPage),
    waitForHydration(editorPage),
  ]);

  const editorCard = editorPage.locator('[data-cy="what-to-watch-card"]');
  await expect(editorCard).toContainText("Heat");
  await expect(adminPage.locator("table")).toContainText(
    TEST_USERS.viewer.email,
  );

  await adminPage
    .locator(`[data-cy="admin-user-delete-${TEST_USERS.viewer.id}"]`)
    .click();
  await adminPage.waitForURL((url) => url.pathname === "/admin/users/delete");
  await expect(adminPage.getByRole("dialog")).toContainText(
    TEST_USERS.viewer.email,
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/admin/users");
  await expect(adminPage.locator("table")).not.toContainText(
    TEST_USERS.viewer.email,
  );

  const db = getDb();
  const users = await db.query('select id from "User" where id = $1', [
    TEST_USERS.viewer.id,
  ]);
  expect(users.rows).toHaveLength(0);
  const watchListRows = await db.query(
    'select id from "UserWatchListMovie" where "userId" = $1',
    [TEST_USERS.viewer.id],
  );
  expect(watchListRows.rows).toHaveLength(0);
  await expect(getEmulatorUser(TEST_USERS.viewer.email)).rejects.toThrow();

  await editorPage.reload();
  await waitForHydration(editorPage);
  await expect(
    editorPage.locator('[data-cy="what-to-watch-card"]'),
  ).toHaveCount(0);
  await expect(
    editorPage.locator('[data-cy="what-to-watch-empty"]'),
  ).toBeVisible();
});

test("self-delete is disabled and rejected", async ({ harness }) => {
  const { context, page } = await harness.asUser("admin");
  await page.goto("/admin/users");
  await waitForHydration(page);
  await expect(
    page.locator(`[data-cy="admin-user-delete-${TEST_USERS.admin.id}"]`),
  ).toBeDisabled();

  const response = await context.request.delete(
    `/api/admin/users/${TEST_USERS.admin.id}`,
  );
  expect(response.status()).toBe(400);

  await expect(page.locator("table")).toContainText(TEST_USERS.admin.email);
  const db = getDb();
  const users = await db.query('select id from "User" where id = $1', [
    TEST_USERS.admin.id,
  ]);
  expect(users.rows).toHaveLength(1);
  expect((await getEmulatorUser(TEST_USERS.admin.email)).email).toBe(
    TEST_USERS.admin.email,
  );
});
