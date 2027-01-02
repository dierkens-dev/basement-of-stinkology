import type { Page } from "@playwright/test";
import { createGate, fulfillJson, trackRequests } from "./support/routes";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

async function visitAdminHome(page: Page, options: { desktop?: boolean } = {}) {
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  if (options.desktop) {
    await page.locator(".dropdown-end > label").click();
    await expect(page.locator('[data-cy="refresh-movie-json"]')).toBeVisible();
    return;
  }
  await page.locator('[data-cy="main-nav-drawer"]').click();
  const side = page.locator(".drawer-side");
  await expect(side).toHaveCSS("visibility", "visible");
  await expect(side).toHaveCSS("opacity", "1");
}

test("posts a bounded refresh, disables the button while pending, and shows success", async ({
  harness,
}) => {
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 375, height: 812 } },
  });
  const gate = createGate();
  let requestBody: unknown;
  await page.route("**/api/admin/movies/refresh", async (route) => {
    requestBody = route.request().postDataJSON();
    await gate.wait;
    await fulfillJson(route, 200, {
      checked: 2,
      updated: 2,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 1,
        updated: 1,
        failed: [],
        deferred: 0,
      },
    });
  });
  const oldSync = trackRequests(
    page,
    (url) => url.pathname === "/api/admin/sync/sync",
  );
  await visitAdminHome(page);

  const button = page.locator('[data-cy="refresh-movie-json-mobile"]');
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toBeDisabled();
  gate.release();

  await expect(page.getByText("Movie data refreshed")).toBeVisible();
  await expect(page.getByText("2 movies updated.")).toBeVisible();
  await expect(
    page.getByText("Streaming availability: 1 updated."),
  ).toBeVisible();
  await expect(button).toBeEnabled();
  expect(requestBody).toEqual({});
  expect(oldSync.count()).toBe(0);
});

test("shows the up-to-date toast when no stale movies exist (legacy response without watchProviders)", async ({
  harness,
}) => {
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 375, height: 812 } },
  });
  let requestBody: unknown;
  await page.route("**/api/admin/movies/refresh", async (route) => {
    requestBody = route.request().postDataJSON();
    await fulfillJson(route, 200, {
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 0,
    });
  });
  const oldSync = trackRequests(
    page,
    (url) => url.pathname === "/api/admin/sync/sync",
  );
  await visitAdminHome(page);

  await page.locator('[data-cy="refresh-movie-json-mobile"]').click();
  await expect(page.getByText("Movie data is up to date")).toBeVisible();
  await expect(page.getByText("No stale movies to refresh.")).toBeVisible();
  expect(requestBody).toEqual({});
  expect(oldSync.count()).toBe(0);
});

test("shows partial failure and deferred counts without leaking failure reasons", async ({
  harness,
}) => {
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 375, height: 812 } },
  });
  await page.route("**/api/admin/movies/refresh", async (route) => {
    await fulfillJson(route, 200, {
      checked: 3,
      updated: 1,
      failed: [{ tmdbId: 2, reason: "unavailable" }],
      deferred: 1,
      watchProviders: {
        checked: 1,
        updated: 0,
        failed: [{ tmdbId: 9, reason: "invalid_response" }],
        deferred: 0,
      },
    });
  });
  await visitAdminHome(page);

  await page.locator('[data-cy="refresh-movie-json-mobile"]').click();
  await expect(page.getByText("Movie refresh finished")).toBeVisible();
  await expect(
    page.getByText(
      "1 updated, 1 failed, 1 deferred. Refresh again to continue. Streaming availability: 0 updated, 1 failed.",
    ),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("unavailable");
  await expect(page.locator("body")).not.toContainText("invalid_response");
});

test("shows a request failure toast and re-enables the button", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 502.*\/api\/admin\/movies\/refresh/i,
    "Expected 502 movie refresh request failure",
  );
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 375, height: 812 } },
  });
  await page.route("**/api/admin/movies/refresh", async (route) => {
    await fulfillJson(route, 502, {
      statusCode: 502,
      statusMessage: "Movie data unavailable",
    });
  });
  await visitAdminHome(page);

  const button = page.locator('[data-cy="refresh-movie-json-mobile"]');
  await button.click();
  await expect(page.getByText("Couldn't refresh movie data")).toBeVisible();
  await expect(page.getByText("Try again in a moment.")).toBeVisible();
  await expect(button).toBeEnabled();
});

test("shows provider-only success when core data is up to date", async ({
  harness,
}) => {
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 375, height: 812 } },
  });
  await page.route("**/api/admin/movies/refresh", async (route) => {
    await fulfillJson(route, 200, {
      checked: 0,
      updated: 0,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 2,
        updated: 2,
        failed: [],
        deferred: 0,
      },
    });
  });
  const oldSync = trackRequests(
    page,
    (url) => url.pathname === "/api/admin/sync/sync",
  );
  await visitAdminHome(page);

  const button = page.locator('[data-cy="refresh-movie-json-mobile"]');
  await button.click();
  await expect(
    page.getByText("Streaming availability refreshed"),
  ).toBeVisible();
  await expect(page.getByText("2 updated.")).toBeVisible();
  await expect(button).toBeEnabled();
  expect(oldSync.count()).toBe(0);
});

test("works from the desktop admin dropdown", async ({ harness }) => {
  const { page } = await harness.asUser("admin", {
    contextOptions: { viewport: { width: 1280, height: 800 } },
  });
  const gate = createGate();
  let requestBody: unknown;
  await page.route("**/api/admin/movies/refresh", async (route) => {
    requestBody = route.request().postDataJSON();
    await gate.wait;
    await fulfillJson(route, 200, {
      checked: 1,
      updated: 1,
      failed: [],
      deferred: 0,
      watchProviders: {
        checked: 0,
        updated: 0,
        failed: [],
        deferred: 0,
      },
    });
  });
  const oldSync = trackRequests(
    page,
    (url) => url.pathname === "/api/admin/sync/sync",
  );
  await visitAdminHome(page, { desktop: true });

  const button = page.locator('[data-cy="refresh-movie-json"]');
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toBeDisabled();
  gate.release();

  await expect(page.getByText("Movie data refreshed")).toBeVisible();
  await expect(page.getByText("1 movie updated.")).toBeVisible();
  await expect(button).toBeEnabled();
  expect(requestBody).toEqual({});
  expect(oldSync.count()).toBe(0);
});
