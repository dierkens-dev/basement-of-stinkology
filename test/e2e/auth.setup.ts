import {
  CREDENTIAL_USER_KEYS,
  E2E_PASSWORD,
  TEST_USERS,
} from "./support/fixtures-data";
import { authStorageStatePath, loadRuntime } from "./support/runtime";
import { expect, test, waitForHydration } from "./support/test";

test("authenticate seeded users", async ({ harness }) => {
  const runtime = loadRuntime();

  for (const key of CREDENTIAL_USER_KEYS) {
    const user = TEST_USERS[key];
    const { context, page } = await harness.guest();
    await page.goto("/sign-in?callbackUrl=/");
    await waitForHydration(page);
    await page.locator('input[name="email"]').fill(user.email);
    await page.locator('input[name="password"]').fill(E2E_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(
      page.locator('[data-cy="signed-in-brand"]').first(),
    ).toBeVisible();
    await context.storageState({ path: authStorageStatePath(key) });
    expect(runtime.baseURL).toContain("http://127.0.0.1");
    await context.close();
  }
});
