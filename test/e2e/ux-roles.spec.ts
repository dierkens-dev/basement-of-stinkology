import type { Page } from "@playwright/test";
import { loadRuntime } from "./support/runtime";
import { expect, test, waitForHydration } from "./support/test";
import { writeUxChecks } from "./ux/report";
import type { UxViolation } from "./ux/types";

const viewport = { width: 1280, height: 800 };

async function goto(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page);
}

async function checkVisible(
  page: Page,
  role: string,
  selector: string,
  violations: UxViolation[],
  timeout = 5000,
) {
  try {
    await page.locator(selector).first().waitFor({ state: "visible", timeout });
  } catch {
    violations.push({
      entryId: `role-${role}`,
      viewportId: "1280x800",
      invariant: "role-visibility",
      target: selector,
      message: `expected visible: ${selector}`,
    });
  }
}

async function checkAbsent(
  page: Page,
  role: string,
  selector: string,
  violations: UxViolation[],
) {
  if ((await page.locator(selector).count()) > 0) {
    violations.push({
      entryId: `role-${role}`,
      viewportId: "1280x800",
      invariant: "role-visibility",
      target: selector,
      message: `expected absent: ${selector}`,
    });
  }
}

async function checkText(
  page: Page,
  role: string,
  selector: string,
  text: string,
  violations: UxViolation[],
) {
  try {
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: "visible", timeout: 5000 });
    const actual = await locator.innerText();
    if (!actual.includes(text)) {
      violations.push({
        entryId: `role-${role}`,
        viewportId: "1280x800",
        invariant: "role-visibility",
        target: selector,
        message: `expected text "${text}" in ${selector}`,
      });
    }
  } catch {
    violations.push({
      entryId: `role-${role}`,
      viewportId: "1280x800",
      invariant: "role-visibility",
      target: selector,
      message: `expected text "${text}" in visible ${selector}`,
    });
  }
}

async function checkAdminDenied(
  context: import("@playwright/test").BrowserContext,
  role: string,
  violations: UxViolation[],
) {
  const baseURL = loadRuntime().baseURL;
  const apiResponse = await context.request.get(`${baseURL}/api/admin/users`);
  if (apiResponse.status() !== 400) {
    violations.push({
      entryId: `role-${role}`,
      viewportId: "1280x800",
      invariant: "role-visibility",
      target: "/api/admin/users",
      message: `expected 400 for /api/admin/users, got ${apiResponse.status()}`,
    });
  }
  const pageResponse = await context.request.get(`${baseURL}/admin/users`, {
    maxRedirects: 0,
  });
  const location = pageResponse.headers()["location"];
  if (
    pageResponse.status() !== 302 ||
    location !== "/api/auth/signin?callbackUrl=%2Fadmin%2Fusers"
  ) {
    violations.push({
      entryId: `role-${role}`,
      viewportId: "1280x800",
      invariant: "role-visibility",
      target: "/admin/users",
      message: `expected 302 to /api/auth/signin?callbackUrl=%2Fadmin%2Fusers for /admin/users, got ${pageResponse.status()} location=${location ?? "none"}`,
    });
  }
}

test("role visibility: guest", async ({ harness }, testInfo) => {
  const role = "guest";
  const { page } = await harness.guest({
    contextOptions: { viewport, hasTouch: false },
  });
  const violations: UxViolation[] = [];
  try {
    await goto(page, "/");
    await checkVisible(page, role, '[data-cy="public-landing"]', violations);
    await checkVisible(page, role, '[data-cy="public-sign-in"]', violations);
    await checkAbsent(page, role, '[data-cy="signed-in-brand"]', violations);
    await page.goto("/users/me/profile");
    await waitForHydration(page);
    const url = new URL(page.url());
    if (
      url.pathname !== "/sign-in" ||
      !url.searchParams.get("callbackUrl")?.includes("/users/me/profile")
    ) {
      violations.push({
        entryId: `role-${role}`,
        viewportId: "1280x800",
        invariant: "role-visibility",
        target: "/users/me/profile",
        message: `expected redirect to sign-in callback for profile, got ${url.pathname}${url.search}`,
      });
    }
  } finally {
    writeUxChecks(testInfo, [
      { entryId: `role-${role}`, viewportId: "1280x800", violations },
    ]);
  }
  expect(violations).toEqual([]);
});

test("role visibility: viewer", async ({ harness }, testInfo) => {
  const role = "viewer";
  const { context, page } = await harness.asUser("viewer", {
    contextOptions: { viewport, hasTouch: false },
  });
  const violations: UxViolation[] = [];
  try {
    await goto(page, "/");
    await checkVisible(page, role, '[data-cy="home-hub"]', violations);
    await checkVisible(
      page,
      role,
      '[data-cy="home-readonly-note"]',
      violations,
    );
    await checkAbsent(page, role, '[data-cy="home-add-movie"]', violations);
    await checkAbsent(
      page,
      role,
      '[data-cy="home-your-watch-list"]',
      violations,
    );
    await checkAbsent(page, role, 'a[href="/admin/users"]', violations);

    await goto(page, "/users/me/profile");
    await checkVisible(page, role, '[data-cy="profile-edit-link"]', violations);
    await checkVisible(
      page,
      role,
      '[data-cy="profile-upload-avatar-link"]',
      violations,
    );
    await checkAbsent(page, role, 'a[href="/admin/users"]', violations);

    await goto(page, "/movies/what-to-watch");
    await checkVisible(
      page,
      role,
      '[data-cy="what-to-watch-readonly-note"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      'a[href="/movies/what-to-watch/add-movie"]',
      violations,
    );
    await checkAbsent(page, role, '[data-cy="what-to-watch-add"]', violations);

    await goto(page, "/users/me/watch-list");
    await checkVisible(page, role, "[data-ux-card]", violations);
    await checkAbsent(
      page,
      role,
      'a[href="/users/me/watch-list/add-movie"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      'a[href^="/users/me/watch-list/remove-movie"]',
      violations,
    );

    await goto(page, "/events/stinkfest-25");
    await checkAbsent(
      page,
      role,
      'a[href="/events/stinkfest-25/log-movie"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      'a[href*="/events/stinkfest-25/edit-movie"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      'a[href*="/events/stinkfest-25/remove-movie"]',
      violations,
    );
    await checkAdminDenied(context, role, violations);
  } finally {
    writeUxChecks(testInfo, [
      { entryId: `role-${role}`, viewportId: "1280x800", violations },
    ]);
  }
  expect(violations).toEqual([]);
});

test("role visibility: editor", async ({ harness }, testInfo) => {
  const role = "editor";
  const { context, page } = await harness.asUser("editor", {
    contextOptions: { viewport, hasTouch: false },
  });
  const violations: UxViolation[] = [];
  try {
    await goto(page, "/");
    await checkVisible(page, role, '[data-cy="home-hub"]', violations);
    await checkVisible(page, role, '[data-cy="home-add-movie"]', violations);
    await checkVisible(
      page,
      role,
      '[data-cy="home-your-watch-list"]',
      violations,
    );
    await checkAbsent(page, role, 'a[href="/admin/users"]', violations);

    await goto(page, "/events");
    await checkVisible(page, role, '[data-cy="events-list"]', violations);
    await checkVisible(page, role, 'a[href="/events/add-event"]', violations);

    await goto(page, "/users/me/watch-list");
    await checkText(
      page,
      role,
      "h3",
      "No movies in your watch list",
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href="/users/me/watch-list/add-movie"]',
      violations,
    );

    await goto(page, "/movies/what-to-watch");
    await checkVisible(
      page,
      role,
      'a[href="/movies/what-to-watch/add-movie"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      '[data-cy="what-to-watch-readonly-note"]',
      violations,
    );

    await goto(page, "/events/stinkfest-25");
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-25/log-movie"]',
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-25/upload-backdrop"]',
      violations,
    );
    const card = page.locator('[data-ux-card][tabindex="0"]').first();
    await card.focus();
    await checkVisible(
      page,
      role,
      'a[href*="/events/stinkfest-25/edit-movie"]',
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href*="/events/stinkfest-25/remove-movie"]',
      violations,
    );
    await checkAbsent(
      page,
      role,
      'a[href="/events/stinkfest-25/lock-event"]',
      violations,
    );
    await goto(page, "/events/stinkfest-23");
    await checkAbsent(
      page,
      role,
      'a[href="/events/stinkfest-23/set-event-active"]',
      violations,
    );
    await goto(page, "/events/stinkfest-24");
    await checkAbsent(
      page,
      role,
      'a[href="/events/stinkfest-24/unlock-event"]',
      violations,
    );
    await checkAbsent(page, role, 'a[href="/admin/users"]', violations);
    await checkAdminDenied(context, role, violations);
  } finally {
    writeUxChecks(testInfo, [
      { entryId: `role-${role}`, viewportId: "1280x800", violations },
    ]);
  }
  expect(violations).toEqual([]);
});

test("role visibility: admin", async ({ harness }, testInfo) => {
  const role = "admin";
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport, hasTouch: false },
  });
  const violations: UxViolation[] = [];
  try {
    await goto(page, "/");
    await page.locator('[data-cy="avatar-menu-trigger"]').click();
    await checkVisible(
      page,
      role,
      '[data-cy="avatar-menu"] a[href="/admin/users"]',
      violations,
    );

    await goto(page, "/admin/users");
    await checkText(page, role, "table", "admin@example.test", violations);
    await checkVisible(
      page,
      role,
      'a[href="/admin/users/invite-user"]',
      violations,
    );

    await goto(page, "/events/stinkfest-23");
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-23/set-event-active"]',
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-23/lock-event"]',
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-23/upload-backdrop"]',
      violations,
    );
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-23/log-movie"]',
      violations,
    );

    await goto(page, "/events/stinkfest-24");
    await checkVisible(
      page,
      role,
      'a[href="/events/stinkfest-24/unlock-event"]',
      violations,
    );
  } finally {
    writeUxChecks(testInfo, [
      { entryId: `role-${role}`, viewportId: "1280x800", violations },
    ]);
  }
  expect(violations).toEqual([]);
});

test("role visibility: unverified", async ({ harness }, testInfo) => {
  const role = "unverified";
  const { page } = await harness.asUser("unverified", {
    contextOptions: { viewport, hasTouch: false },
  });
  const violations: UxViolation[] = [];
  try {
    await goto(page, "/");
    await checkText(
      page,
      role,
      ".alert-warning",
      "Verify your email to use the site",
      violations,
    );
    await checkVisible(page, role, '[data-cy="home-error"]', violations);
    await checkAbsent(page, role, '[data-cy="home-hub"]', violations);
    await checkAbsent(page, role, '[data-cy="home-add-movie"]', violations);
    await checkAbsent(
      page,
      role,
      '[data-cy="home-your-watch-list"]',
      violations,
    );
    await checkAbsent(page, role, 'a[href="/admin/users"]', violations);

    await goto(page, "/users/me/profile");
    await checkVisible(
      page,
      role,
      '[data-cy="profile-verify-email-note"]',
      violations,
    );
    await checkAbsent(page, role, '[data-cy="profile-edit-link"]', violations);
    await checkAbsent(
      page,
      role,
      '[data-cy="profile-upload-avatar-link"]',
      violations,
    );
  } finally {
    writeUxChecks(testInfo, [
      { entryId: `role-${role}`, viewportId: "1280x800", violations },
    ]);
  }
  expect(violations).toEqual([]);
});
