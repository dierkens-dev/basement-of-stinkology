import type { Page } from "@playwright/test";
import { getDb } from "./support/db";
import {
  TEST_EVENTS,
  TEST_MOVIES,
  TEST_USERS,
  TEST_VIEWING_ROW,
} from "./support/fixtures-data";
import { mockJsonRoute } from "./support/routes";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

const VIEWPORT = { width: 1280, height: 800 };
const EDITOR_WATCHLIST_ROW_ID = "77777777-7777-4777-8777-777777777772";

async function insertEditorWatchListRow() {
  const db = getDb();
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [
      EDITOR_WATCHLIST_ROW_ID,
      TEST_USERS.editor.id,
      TEST_MOVIES.heat.id,
      TEST_EVENTS.active.id,
    ],
  );
}

async function clickGroupActionLink(page: Page, href: string) {
  const link = page.locator(`a[href="${href}"]`);
  await expect(link).toHaveCount(1);
  await link
    .locator(
      "xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' group ')][1]",
    )
    .focus();
  await expect(link).toBeVisible();
  await link.click();
}

test("event Remove Movie backdrop and Cancel point to the event page, and the backdrop navigates there", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25");
  await waitForHydration(page);
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await clickGroupActionLink(
    page,
    `/events/stinkfest-25/remove-movie?id=${TEST_VIEWING_ROW.id}`,
  );
  await page.waitForURL(
    (url) => url.pathname === "/events/stinkfest-25/remove-movie",
  );
  await waitForHydration(page);

  const dialog = page.locator("dialog[open]");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator(".modal-box")).toHaveCount(1);
  const backdropLink = dialog.locator(".modal-backdrop a");
  await expect(backdropLink).toContainText("Close Modal");
  await expect(backdropLink).toHaveAttribute("href", "/events/stinkfest-25");
  await expect(
    dialog.locator('.modal-action a[href="/events/stinkfest-25"]'),
  ).toContainText("Cancel");
  await expect(dialog.locator('a[href^="/admin"]')).toHaveCount(0);

  await backdropLink.evaluate((element) => (element as HTMLElement).click());
  await page.waitForURL((url) => url.pathname === "/events/stinkfest-25");
});

test("watch-list Remove Movie backdrop and Cancel point to the watch list, and the backdrop navigates there", async ({
  harness,
}) => {
  await insertEditorWatchListRow();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  await clickGroupActionLink(
    page,
    `/users/me/watch-list/remove-movie?id=${EDITOR_WATCHLIST_ROW_ID}`,
  );
  await page.waitForURL(
    (url) => url.pathname === "/users/me/watch-list/remove-movie",
  );
  await waitForHydration(page);

  const dialog = page.locator("dialog[open]");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator(".modal-box")).toHaveCount(1);
  const backdropLink = dialog.locator(".modal-backdrop a");
  await expect(backdropLink).toContainText("Close Modal");
  await expect(backdropLink).toHaveAttribute("href", "/users/me/watch-list");
  await expect(
    dialog.locator('.modal-action a[href="/users/me/watch-list"]'),
  ).toContainText("Cancel");
  await expect(dialog.locator('a[href^="/admin"]')).toHaveCount(0);

  await backdropLink.evaluate((element) => (element as HTMLElement).click());
  await page.waitForURL((url) => url.pathname === "/users/me/watch-list");
});

test("event Remove Movie backdrop stays correct when modal data is missing or fails", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/api\/movie-viewings\/88888888-8888-4888-8888-888888888881/i,
    "Expected 404 viewing lookup for missing modal data",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25");
  await waitForHydration(page);
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await mockJsonRoute(
    page,
    /\/api\/movie-viewings\/88888888-8888-4888-8888-888888888881(?:\?|$)/,
    { status: 404, body: { statusCode: 404, statusMessage: "Not Found" } },
  );
  await clickGroupActionLink(
    page,
    `/events/stinkfest-25/remove-movie?id=${TEST_VIEWING_ROW.id}`,
  );
  await page.waitForURL(
    (url) => url.pathname === "/events/stinkfest-25/remove-movie",
  );
  await waitForHydration(page);

  const dialog = page.locator("dialog[open]");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator(".modal-box")).toHaveCount(0);
  const backdropLink = dialog.locator(".modal-backdrop a");
  await expect(backdropLink).toContainText("Close Modal");
  await expect(backdropLink).toHaveAttribute("href", "/events/stinkfest-25");
  await expect(dialog.locator('a[href^="/admin"]')).toHaveCount(0);

  await backdropLink.evaluate((element) => (element as HTMLElement).click());
  await page.waitForURL((url) => url.pathname === "/events/stinkfest-25");
});

test("watch-list Remove Movie backdrop stays correct when modal data is missing or fails", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/api\/users\/me\/watch-list\/movies\/[^/]+/i,
    "Expected 404 watch-list movie lookup for missing modal data",
  );
  await insertEditorWatchListRow();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  await mockJsonRoute(
    page,
    new RegExp(
      `/api/users/me/watch-list/movies/${EDITOR_WATCHLIST_ROW_ID}(?:\\?|$)`,
    ),
    { status: 404, body: { statusCode: 404, statusMessage: "Not Found" } },
  );
  await clickGroupActionLink(
    page,
    `/users/me/watch-list/remove-movie?id=${EDITOR_WATCHLIST_ROW_ID}`,
  );
  await page.waitForURL(
    (url) => url.pathname === "/users/me/watch-list/remove-movie",
  );
  await waitForHydration(page);

  const dialog = page.locator("dialog[open]");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator(".modal-box")).toHaveCount(0);
  const backdropLink = dialog.locator(".modal-backdrop a");
  await expect(backdropLink).toContainText("Close Modal");
  await expect(backdropLink).toHaveAttribute("href", "/users/me/watch-list");
  await expect(dialog.locator('a[href^="/admin"]')).toHaveCount(0);

  await backdropLink.evaluate((element) => (element as HTMLElement).click());
  await page.waitForURL((url) => url.pathname === "/users/me/watch-list");
});
