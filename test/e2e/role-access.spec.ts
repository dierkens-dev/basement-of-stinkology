import type { Page } from "@playwright/test";
import { PIXEL_PNG } from "./fixtures/pixel";
import { getDb } from "./support/db";
import {
  TEST_EVENTS,
  TEST_MOVIES,
  TEST_USERS,
  TEST_VIEWING_ROW,
} from "./support/fixtures-data";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

async function pushClientRoute(page: Page, path: string) {
  await page.evaluate((target) => {
    const nuxt = document.querySelector("#__nuxt") as
      | (HTMLElement & {
          __vue_app__?: {
            config: {
              globalProperties: {
                $router: { push: (path: string) => Promise<unknown> };
              };
            };
          };
        })
      | null;
    const router = nuxt?.__vue_app__?.config.globalProperties.$router;
    if (!router) throw new Error("Vue router is not available");
    return router.push(target);
  }, path);
  await page.waitForURL((url) => url.pathname === path);
}

async function verifyAdminRouteDenied(page: Page) {
  await page.goto("/");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();

  const responsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      response.url().endsWith("/api/admin/users"),
  );
  await pushClientRoute(page, "/admin/users");
  const response = await responsePromise;
  expect(response.status()).toBe(400);
  await expect(page.locator("table")).toHaveCount(0);
  await expect(page.locator(".alert-error")).toBeVisible();
}

test("viewer can modify only profile and avatar", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/admin\/users/i,
    "Expected 400 admin users denial for viewer and editor",
  );
  const { context, page } = await harness.asUser("viewer");
  const db = getDb();

  await page.goto("/users/me/profile/edit");
  await waitForHydration(page);
  await page.locator('input[name="name"]').fill("Updated Viewer");
  await page.locator('input[name="nickname"]').fill("ViewerNick");
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL((url) => url.pathname === "/users/me/profile");
  await expect(page.locator("body")).toContainText("Updated Viewer");
  await expect(page.locator("body")).toContainText("ViewerNick");

  let userRow = (
    await db.query('select name, nickname, avatar from "User" where id = $1', [
      TEST_USERS.viewer.id,
    ])
  ).rows[0] as {
    name: string | null;
    nickname: string | null;
    avatar: string | null;
  };
  expect(userRow.name).toBe("Updated Viewer");
  expect(userRow.nickname).toBe("ViewerNick");

  const patchResponse = await context.request.patch("/api/users/me", {
    data: { name: "API Viewer", nickname: "APIViewerNick" },
  });
  expect(patchResponse.status()).toBe(200);
  const patchedBody = (await patchResponse.json()) as {
    name?: string;
    nickname?: string;
  };
  expect(patchedBody.name).toBe("API Viewer");
  expect(patchedBody.nickname).toBe("APIViewerNick");
  userRow = (
    await db.query('select name, nickname, avatar from "User" where id = $1', [
      TEST_USERS.viewer.id,
    ])
  ).rows[0] as {
    name: string | null;
    nickname: string | null;
    avatar: string | null;
  };
  expect(userRow.name).toBe("API Viewer");
  expect(userRow.nickname).toBe("APIViewerNick");

  const uploadResponse = await context.request.post("/api/users/me/avatar", {
    multipart: {
      file: {
        name: "avatar.png",
        mimeType: "image/png",
        buffer: PIXEL_PNG,
      },
    },
  });
  expect(uploadResponse.ok()).toBe(true);
  userRow = (
    await db.query('select name, nickname, avatar from "User" where id = $1', [
      TEST_USERS.viewer.id,
    ])
  ).rows[0] as {
    name: string | null;
    nickname: string | null;
    avatar: string | null;
  };
  expect(userRow.avatar).toContain(`users/${TEST_USERS.viewer.id}/`);

  const watchListPost = await context.request.post("/api/users/me/watch-list", {
    data: { moviedbId: 101 },
  });
  expect(watchListPost.status()).toBe(400);
  const createEvent = await context.request.post("/api/events", {
    data: { name: "Viewer Event", slug: "viewer-event", year: 2026 },
  });
  expect(createEvent.status()).toBe(400);
  const logMovie = await context.request.post("/api/movies/log", {
    data: {
      moviedbId: TEST_MOVIES.heat.themoviedbId,
      eventSlug: TEST_EVENTS.active.slug,
    },
  });
  expect(logMovie.status()).toBe(400);
  const patchViewing = await context.request.patch(
    `/api/movie-viewings/${TEST_VIEWING_ROW.id}`,
    { data: { viewingTime: "2026-02-03T04:05:00.000Z" } },
  );
  expect(patchViewing.status()).toBe(400);
  const deleteViewing = await context.request.delete(
    `/api/movie-viewings/${TEST_VIEWING_ROW.id}`,
  );
  expect(deleteViewing.status()).toBe(400);
  const inviteUser = await context.request.post("/api/admin/users", {
    data: { email: "blocked-viewer@example.test", role: "VIEWER" },
  });
  expect(inviteUser.status()).toBe(400);
  const adminUsers = await context.request.get("/api/admin/users");
  expect(adminUsers.status()).toBe(400);

  const viewingRows = await db.query(
    'select id from "MovieViewing" where id = $1',
    [TEST_VIEWING_ROW.id],
  );
  expect(viewingRows.rows).toHaveLength(1);
  const eventRows = await db.query('select id from "Event" where slug = $1', [
    "viewer-event",
  ]);
  expect(eventRows.rows).toHaveLength(0);
  const watchListRows = await db.query(
    'select id from "UserWatchListMovie" where "userId" = $1 and "movieId" = $2',
    [TEST_USERS.viewer.id, TEST_MOVIES.matrix.id],
  );
  expect(watchListRows.rows).toHaveLength(0);
  const blockedAdminRows = await db.query(
    'select id from "User" where email = $1',
    ["blocked-viewer@example.test"],
  );
  expect(blockedAdminRows.rows).toHaveLength(0);
  const heatViewingRows = await db.query(
    'select id from "MovieViewing" where "eventId" = $1 and "movieId" = $2',
    [TEST_EVENTS.active.id, TEST_MOVIES.heat.id],
  );
  expect(heatViewingRows.rows).toHaveLength(0);

  const slug = TEST_EVENTS.active.slug;
  await page.goto(`/events/${slug}`);
  await waitForHydration(page);
  for (const selector of [
    `a[href="/events/${slug}/log-movie"]`,
    `a[href="/events/${slug}/upload-backdrop"]`,
    `a[href="/events/${slug}/lock-event"]`,
    `a[href="/events/${slug}/unlock-event"]`,
    `a[href="/events/${slug}/set-event-active"]`,
    `a[href^="/events/${slug}/edit-movie"]`,
    `a[href^="/events/${slug}/remove-movie"]`,
    `a[href="/events/add-event"]`,
    `a[href="/movies/what-to-watch/add-movie"]`,
    `a[href^="/admin"]`,
  ]) {
    await expect(page.locator(selector)).toHaveCount(0);
  }

  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="what-to-watch-readonly-note"]'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);
  await expect(
    page.locator(
      'a[href="/events/add-event"], a[href="/movies/what-to-watch/add-movie"], a[href*="/log-movie"], a[href*="/lock-event"], a[href*="/upload-backdrop"], a[href*="/remove-movie"], a[href^="/admin"]',
    ),
  ).toHaveCount(0);

  await verifyAdminRouteDenied(page);
});

test("editor can modify events but cannot manage users", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/admin\/users/i,
    "Expected 400 admin users denial for viewer and editor",
  );
  const { context, page } = await harness.asUser("editor");
  const db = getDb();

  await page.goto("/events/add-event");
  await waitForHydration(page);
  await page.locator('input[name="name"]').fill("Editor Created Event");
  await page.locator('input[name="slug"]').fill("editor-created-event");
  await page.locator('input[name="year"]').fill("2026");
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL((url) => url.pathname === "/events");

  const createdEvents = await db.query(
    'select id, name, slug, year, "isLocked" from "Event" where slug = $1',
    ["editor-created-event"],
  );
  expect(createdEvents.rows).toHaveLength(1);
  expect(createdEvents.rows[0]).toMatchObject({
    name: "Editor Created Event",
    slug: "editor-created-event",
    year: 2026,
    isLocked: false,
  });
  const eventCard = page.locator('a[href="/events/editor-created-event"]');
  await expect(eventCard).toBeVisible();
  await expect(eventCard).toContainText("Editor Created Event");

  const slug = TEST_EVENTS.active.slug;
  await page.goto(`/events/${slug}`);
  await waitForHydration(page);
  await expect(
    page.locator(`a[href="/events/${slug}/log-movie"]`),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="/events/${slug}/upload-backdrop"]`),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="/events/${slug}/lock-event"]`),
  ).toHaveCount(0);

  const adminUsersGet = await context.request.get("/api/admin/users");
  expect(adminUsersGet.status()).toBe(400);
  const adminUsersPost = await context.request.post("/api/admin/users", {
    data: { email: "blocked-editor@example.test", role: "VIEWER" },
  });
  expect(adminUsersPost.status()).toBe(400);
  const blockedAdminRows = await db.query(
    'select id from "User" where email = $1',
    ["blocked-editor@example.test"],
  );
  expect(blockedAdminRows.rows).toHaveLength(0);

  await verifyAdminRouteDenied(page);
});

test("admin can modify events and manage users", async ({ harness }) => {
  const { context, page } = await harness.asUser("admin");
  const db = getDb();

  const adminUsersResponse = await context.request.get("/api/admin/users");
  expect(adminUsersResponse.status()).toBe(200);
  const adminUsers = (await adminUsersResponse.json()) as Array<{
    email: string;
  }>;
  expect(adminUsers.map((user) => user.email)).toEqual(
    expect.arrayContaining([
      TEST_USERS.admin.email,
      TEST_USERS.editor.email,
      TEST_USERS.viewer.email,
    ]),
  );

  await page.goto("/admin/users");
  await waitForHydration(page);
  const adminTable = page.locator("table");
  await expect(adminTable).toBeVisible();
  await expect(adminTable).toContainText(TEST_USERS.admin.email);
  await expect(adminTable).toContainText(TEST_USERS.editor.email);
  await expect(adminTable).toContainText(TEST_USERS.viewer.email);

  const slug = TEST_EVENTS.active.slug;
  await page.goto(`/events/${slug}`);
  await waitForHydration(page);
  await expect(
    page.locator(`a[href="/events/${slug}/lock-event"]`),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="/events/${slug}/log-movie"]`),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="/events/${slug}/upload-backdrop"]`),
  ).toBeVisible();

  await page.locator(`a[href="/events/${slug}/lock-event"]`).click();
  await page.waitForURL((url) => url.pathname === `/events/${slug}/lock-event`);
  await waitForHydration(page);
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL((url) => url.pathname === `/events/${slug}`);

  const lockedEvents = await db.query(
    'select "isLocked" from "Event" where id = $1',
    [TEST_EVENTS.active.id],
  );
  expect(lockedEvents.rows[0]?.isLocked).toBe(true);

  await page.goto(`/events/${slug}`);
  await waitForHydration(page);
  await expect(
    page.locator(`a[href="/events/${slug}/unlock-event"]`),
  ).toBeVisible();
  await expect(page.locator(`a[href="/events/${slug}/log-movie"]`)).toHaveCount(
    0,
  );
});
