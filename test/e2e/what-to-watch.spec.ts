import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { clearActiveEventRows, insertMovie } from "./support/data";
import { getDb } from "./support/db";
import {
  FIXED_DETAILS_FETCHED_AT,
  TEST_EVENTS,
  TEST_MOVIES,
  TEST_USERS,
} from "./support/fixtures-data";
import { createGate, fulfillJson, mockJsonRoute } from "./support/routes";
import {
  refreshSessionOnVisibility,
  unverifiedEditorSessionPayload,
  verifyUserEmail,
} from "./support/session";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

const VIEWPORT = { width: 1280, height: 800 };

const matrixMovieFixture = {
  id: TEST_MOVIES.matrix.id,
  movieId: TEST_MOVIES.matrix.id,
  themoviedbId: 101,
  title: "The Matrix",
  poster: "https://image.tmdb.org/t/p/w342/m.jpg",
  backdrop: "https://image.tmdb.org/t/p/w780/b.jpg",
  genres: ["Action", "Science Fiction"],
  runtime: 136,
  releaseDate: "1999-03-31",
  tagline: "Welcome to the Real World",
  overview: "A hacker learns the truth about reality.",
  voteAverage: 8.7,
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2025-01-01T00:00:00.000Z",
  _count: { movieViewing: 0, watchListMovies: 1 },
};

const whatToWatchSuccessFixture = {
  results: {
    [TEST_MOVIES.matrix.id]: {
      movieId: TEST_MOVIES.matrix.id,
      users: [],
      movie: matrixMovieFixture,
    },
  },
  hasActiveEvent: true,
};

async function seedSingleMatrix() {
  await clearActiveEventRows();
  const db = getDb();
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [
      randomUUID(),
      TEST_USERS.viewer.id,
      TEST_MOVIES.matrix.id,
      TEST_EVENTS.active.id,
    ],
  );
}

async function startEditorOnInstall(harness: {
  asUser: (
    key: "editor",
    options?: {
      contextOptions?: { viewport?: { width: number; height: number } };
    },
  ) => Promise<{ page: Page }>;
}) {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  return page;
}

async function clickWhatToWatchNav(page: Page) {
  await page.locator('a[href="/movies/what-to-watch"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/movies/what-to-watch");
}

async function openAddMovieModal(page: Page) {
  const link = page.locator(
    'a[href="/movies/what-to-watch/add-movie"]:visible',
  );
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL(
    (url) => url.pathname === "/movies/what-to-watch/add-movie",
  );
  await expect(page.locator("dialog")).toHaveCount(1);
  const idle = page.locator('[data-cy="add-movie-idle"]');
  await expect(idle).toBeVisible();
  await expect(idle).toContainText("Search by title to add a movie.");
  await expect(page.locator('input[name="search"]')).toHaveCount(1);
}

test("renders null poster and backdrop cards without broken images", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const db = getDb();
  const movieId = await insertMovie({
    themoviedbId: 990501,
    title: "No Poster Movie",
    posterPath: null,
    backdropPath: null,
    releaseDate: null,
    runtime: 100,
    voteAverage: null,
  });
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [randomUUID(), TEST_USERS.viewer.id, movieId, TEST_EVENTS.active.id],
  );

  const { page } = await harness.asUser("viewer", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText("No Poster Movie");
  await expect(card.locator("figure img")).toHaveCount(0);
  await expect(
    card.locator('img[src*="undefined"], img[src*="null"]'),
  ).toHaveCount(0);
});

test("shows loading and keeps Add Movie modal while loading", async ({
  harness,
}) => {
  await seedSingleMatrix();
  const page = await startEditorOnInstall(harness);
  const gate = createGate();
  await mockJsonRoute(page, /\/api\/watch-lists\/movies(?:\?|$)/, {
    body: whatToWatchSuccessFixture,
    gate: gate.wait,
  });
  await clickWhatToWatchNav(page);

  await expect(page.locator('[data-cy="what-to-watch-loading"]')).toBeVisible();
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]:visible'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-no-active-event"]'),
  ).toHaveCount(0);

  await openAddMovieModal(page);
  await expect(page.locator('[data-cy="what-to-watch-loading"]')).toBeVisible();
  gate.release();
  await page
    .locator("dialog .modal-backdrop a")
    .evaluate((element) => (element as HTMLElement).click());
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/movies/what-to-watch");
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toContainText(
    "The Matrix",
  );
});

test("renders cards for an active event with picks", async ({ harness }) => {
  await seedSingleMatrix();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="what-to-watch-loading"]')).toHaveCount(
    0,
  );
  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("The Matrix");
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-no-active-event"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-all-watched"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-readonly-note"]'),
  ).toHaveCount(0);
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]:visible'),
  ).toBeVisible();
});

test("shows active-event empty state and keeps Add Movie modal", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toContainText(
    "No movies on the watch list yet.",
  );
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-no-active-event"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
  await openAddMovieModal(page);
});

test("shows no-active-event state and keeps Add Movie modal", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const db = getDb();
  await db.query('delete from "ActiveEvent"');
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const state = page.locator('[data-cy="what-to-watch-no-active-event"]');
  await expect(state).toBeVisible();
  await expect(state).toContainText("No active event yet.");
  await expect(state).toContainText(
    "An admin can set an active event from an event page.",
  );
  await expect(
    page.locator('[data-cy="what-to-watch-no-active-event-link"]'),
  ).toHaveAttribute("href", "/events");
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
  await openAddMovieModal(page);
});

test("shows all-watched guidance with Show Watched off and cards when on", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const db = getDb();
  await db.query(
    `insert into "MovieViewing" (id, "createdAt", "updatedAt", "viewingTime", "eventId", "movieId") values ($1, $2, $3, $4, $5, $6)`,
    [
      randomUUID(),
      FIXED_DETAILS_FETCHED_AT,
      FIXED_DETAILS_FETCHED_AT,
      new Date("2026-01-02T00:00:00.000Z"),
      TEST_EVENTS.active.id,
      TEST_MOVIES.matrix.id,
    ],
  );
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [
      randomUUID(),
      TEST_USERS.viewer.id,
      TEST_MOVIES.matrix.id,
      TEST_EVENTS.active.id,
    ],
  );

  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  await expect(
    page.locator('[data-cy="what-to-watch-all-watched"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="what-to-watch-all-watched"]'),
  ).toContainText(
    "All picks have been watched. Turn on Show Watched to see them.",
  );
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(0);
  const addMovieLink = page.locator(
    'a[href="/movies/what-to-watch/add-movie"]:visible',
  );
  await expect(addMovieLink).toBeVisible();
  await openAddMovieModal(page);
  await page
    .locator("dialog .modal-backdrop a")
    .evaluate((element) => (element as HTMLElement).click());
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/movies/what-to-watch");
  await page.locator('[data-cy="what-to-watch-show-watched"]').click();
  await page.waitForURL(
    (url) => url.searchParams.get("showWatched") === "true",
  );
  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toBeVisible();
  await expect(card).toHaveClass(/grayscale/);
  await expect(card).toContainText("Watched");
  await expect(
    page.locator('[data-cy="what-to-watch-all-watched"]'),
  ).toHaveCount(0);
});

test("shows request error, keeps Add Movie modal, and retries successfully", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/watch-lists\/movies/i,
    "Expected 500 watch-list error during retry coverage",
  );
  await seedSingleMatrix();
  const page = await startEditorOnInstall(harness);
  let failRequest = true;
  await page.route(/\/api\/watch-lists\/movies(?:\?|$)/, async (route) => {
    if (failRequest) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
      return;
    }
    await fulfillJson(route, 200, whatToWatchSuccessFixture);
  });
  await clickWhatToWatchNav(page);

  await expect(page.locator('[data-cy="what-to-watch-error"]')).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toContainText(
    "Couldn't load What to Watch right now.",
  );
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]:visible'),
  ).toBeVisible();
  await openAddMovieModal(page);
  await page
    .locator("dialog .modal-backdrop a")
    .evaluate((element) => (element as HTMLElement).click());
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/movies/what-to-watch");
  failRequest = false;
  await page.locator('[data-cy="what-to-watch-retry"]').click();
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toContainText(
    "The Matrix",
  );
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
});

test("shows inline alert on failed add and allows retry", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/users\/me\/watch-list/i,
    "Expected 500 watch-list add failure",
  );
  await seedSingleMatrix();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(1);

  let failAdd = true;
  await page.route(/\/api\/users\/me\/watch-list(?:\?|$)/, async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    if (failAdd) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
      return;
    }
    await route.fallback();
  });

  const addButton = page.locator('[data-cy="what-to-watch-add"]');
  await addButton.click();
  const actionError = page.locator('[data-cy="what-to-watch-action-error"]');
  await expect(actionError).toBeVisible();
  await expect(actionError).toContainText(
    "Couldn't add this movie. Try again.",
  );
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(1);
  await expect(addButton).toBeEnabled();

  failAdd = false;
  const retryResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/users/me/watch-list" &&
      response.request().method() === "POST",
  );
  await addButton.click();
  const response = await retryResponse;
  expect(response.status()).toBe(200);
  const db = getDb();
  await expect
    .poll(async () => {
      const rows = await db.query(
        `select uw.id
         from "UserWatchListMovie" uw
         where uw."userId" = $1 and uw."movieId" = $2 and uw."eventId" = $3`,
        [TEST_USERS.editor.id, TEST_MOVIES.matrix.id, TEST_EVENTS.active.id],
      );
      return rows.rows.length;
    })
    .toBe(1);
  await expect(actionError).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="what-to-watch-card"] [data-tip="editor"]'),
  ).toBeVisible();
});

test("shows read-only note and no add button for a viewer", async ({
  harness,
}) => {
  await seedSingleMatrix();
  const { page } = await harness.asUser("viewer", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
  await clickWhatToWatchNav(page);

  const note = page.locator('[data-cy="what-to-watch-readonly-note"]');
  await expect(note).toBeVisible();
  await expect(note).toContainText("can't add or vote");
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(1);
});

test("shows read-only note and no add button for an unverified editor", async ({
  harness,
}) => {
  await seedSingleMatrix();
  await verifyUserEmail(harness, {
    email: TEST_USERS.unverifiedEditor.email,
    userId: TEST_USERS.unverifiedEditor.id,
  });
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);

  await mockJsonRoute(page, /\/api\/auth\/session(?:\?|$)/, {
    body: unverifiedEditorSessionPayload,
  });
  await refreshSessionOnVisibility(page);
  await clickWhatToWatchNav(page);

  const note = page.locator('[data-cy="what-to-watch-readonly-note"]');
  await expect(note).toBeVisible();
  await expect(note).toContainText("can't add or vote");
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toHaveCount(1);
});

test("renders contributor labels and avatars without email", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const db = getDb();
  const contributors = [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      email: "member1@example.test",
      name: null,
      nickname: null,
      avatar: null,
    },
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
      email: "member2@example.test",
      name: null,
      nickname: "Nick",
      avatar: null,
    },
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
      email: "member3@example.test",
      name: "Alice",
      nickname: null,
      avatar: null,
    },
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
      email: "member4@example.test",
      name: null,
      nickname: "Ava",
      avatar:
        "https://storage.googleapis.com/bos-e2e-assets/users/u4/avatar.png",
    },
  ];
  for (const user of contributors) {
    await db.query(
      `insert into "User" (id, email, name, nickname, avatar) values ($1, $2, $3, $4, $5)`,
      [user.id, user.email, user.name, user.nickname, user.avatar],
    );
    await db.query(
      `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
      [randomUUID(), user.id, TEST_MOVIES.heat.id, TEST_EVENTS.active.id],
    );
  }

  const { page } = await harness.asUser("viewer", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toHaveCount(1);
  await expect(card).toBeVisible();
  const tooltips = card.locator(".tooltip");
  await expect(tooltips).toHaveCount(4);
  const labels = await tooltips.evaluateAll((elements) =>
    elements.map((element) => ({
      title: element.getAttribute("title"),
      dataTip: element.getAttribute("data-tip"),
    })),
  );
  const labelPairs = labels
    .map(({ title, dataTip }) => `${title}|${dataTip}`)
    .sort();
  expect(labelPairs).toEqual(
    ["Alice|Alice", "Ava|Ava", "Member|Member", "Nick|Nick"].sort(),
  );
  const initials = await card
    .locator(".avatar-placeholder span")
    .evaluateAll((elements) =>
      elements.map((element) => element.textContent?.trim() ?? ""),
    );
  expect(initials).toHaveLength(3);
  expect([...initials].sort()).toEqual(["A", "M", "N"]);
  await expect(card.locator(".avatar-placeholder span")).toHaveCount(3);
  const avatar = card.locator(
    'img[src="https://storage.googleapis.com/bos-e2e-assets/users/u4/avatar.png"]',
  );
  await expect(avatar).toHaveCount(1);
  await expect(avatar).toBeVisible();
  expect(await card.innerText()).not.toContain("@");
});

test("refreshes unverified session on visibility and recovers What to Watch on retry", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/watch-lists\/movies/i,
    "Expected 400 watch-list request for unverified editor before real verification",
  );
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
  await refreshSessionOnVisibility(page);
  await clickWhatToWatchNav(page);

  const banner = page.getByText(
    "Verify your email to use the site. Check your email for a verification link.",
  );
  await expect(banner).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toBeVisible();
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]:visible'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);

  await verifyUserEmail(harness, {
    email: TEST_USERS.unverifiedEditor.email,
    userId: TEST_USERS.unverifiedEditor.id,
  });
  await refreshSessionOnVisibility(page);

  await expect(banner).toHaveCount(0);
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toBeVisible();
  await expect(
    page.locator('a[href="/movies/what-to-watch/add-movie"]:visible'),
  ).toBeVisible();

  await page.locator('[data-cy="what-to-watch-retry"]').click();
  await expect(page.locator('[data-cy="what-to-watch-card"]')).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-add"]')).toBeVisible();
  await expect(page.locator('[data-cy="what-to-watch-error"]')).toHaveCount(0);
});

test("matches the live API contract to active-event state", async ({
  harness,
}) => {
  const { context, page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);

  const activeResponse = await context.request.get("/api/events/active");
  expect(activeResponse.status()).toBe(200);
  const activeBody = (await activeResponse.json()) as { data: unknown };
  const watchListResponse = await context.request.get(
    "/api/watch-lists/movies",
  );
  expect(watchListResponse.status()).toBe(200);
  const watchListBody = (await watchListResponse.json()) as {
    results: Record<string, unknown>;
    hasActiveEvent: boolean;
  };
  expect(typeof watchListBody.results).toBe("object");
  expect(watchListBody.results).not.toBeNull();
  expect(typeof watchListBody.hasActiveEvent).toBe("boolean");
  expect(watchListBody.hasActiveEvent).toBe(activeBody.data !== null);
  if (!watchListBody.hasActiveEvent) {
    expect(watchListBody.results).toEqual({});
  }
});

test("removing a watch-list movie deletes it", async ({ harness }) => {
  const { context, page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const addResponse = await context.request.post("/api/users/me/watch-list", {
    data: { moviedbId: 103 },
  });
  expect(addResponse.status()).toBe(200);

  const db = getDb();
  const rowResult = await db.query(
    `select uw.id
     from "UserWatchListMovie" uw
     join "Movie" m on m.id = uw."movieId"
     where uw."userId" = $1 and uw."eventId" = $2 and m."themoviedbId" = 103`,
    [TEST_USERS.editor.id, TEST_EVENTS.active.id],
  );
  expect(rowResult.rows).toHaveLength(1);
  const watchListRowId = (rowResult.rows[0] as { id: string }).id;

  await page.goto("/users/me/watch-list");
  await waitForHydration(page);
  const removeLink = page.locator(
    `a[href="/users/me/watch-list/remove-movie?id=${watchListRowId}"]`,
  );
  await expect(removeLink).toHaveCount(1);
  await removeLink
    .locator(
      "xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' group ')][1]",
    )
    .focus();
  await expect(removeLink).toBeVisible();
  await removeLink.click();
  await page.waitForURL(
    (url) => url.pathname === "/users/me/watch-list/remove-movie",
  );
  await waitForHydration(page);
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL((url) => url.pathname === "/users/me/watch-list");

  const remaining = await db.query(
    `select uw.id
     from "UserWatchListMovie" uw
     join "Movie" m on m.id = uw."movieId"
     where uw."userId" = $1 and uw."eventId" = $2 and m."themoviedbId" = 103`,
    [TEST_USERS.editor.id, TEST_EVENTS.active.id],
  );
  expect(remaining.rows).toHaveLength(0);
  await expect(page.getByText("No movies in your watch list")).toBeVisible();

  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);
  const cards = page.locator('[data-cy="what-to-watch-card"]');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Heat");
  await expect(cards.filter({ hasText: "Fake Search Movie" })).toHaveCount(0);
});
