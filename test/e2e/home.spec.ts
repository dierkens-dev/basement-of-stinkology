import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { waitForMailjetMessage } from "./support/email";
import {
  FIXED_DETAILS_FETCHED_AT,
  TEST_EVENTS,
  TEST_USERS,
} from "./support/fixtures-data";
import {
  createGate,
  fulfillJson,
  mockJsonRoute,
  trackRequests,
} from "./support/routes";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";
import { extractActionLink } from "./support/wiremock";

const VIEWPORT = { width: 1280, height: 800 };

type VerifyHarness = {
  asUser: (
    key: "admin",
    options?: {
      contextOptions?: { viewport?: { width: number; height: number } };
    },
  ) => Promise<{ page: Page }>;
  guest: () => Promise<{ page: Page }>;
};

const activeEventRouteFixture = {
  data: {
    name: "Stinkfest 26",
    slug: "stinkfest-26",
    year: 2026,
    isLocked: false,
    _count: { movieViewing: 3 },
    _sum: { runtime: 330 },
  },
};

const previewRouteFixture = {
  results: {
    m1: {
      movieId: "m1",
      users: [
        { id: "u1", email: "hidden1@example.com", role: "ADMIN" },
        { id: "u2", email: "hidden2@example.com", role: "EDITOR" },
      ],
      movie: {
        id: "m1",
        title: "Movie One",
        poster: "https://image.tmdb.org/t/p/w342/m1.jpg",
        releaseDate: "2020-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m2: {
      movieId: "m2",
      users: [{ id: "u3", email: "hidden3@example.com", role: "VIEWER" }],
      movie: {
        id: "m2",
        title: "Movie Two",
        poster: "https://image.tmdb.org/t/p/w342/m2.jpg",
        releaseDate: "2021-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m3: {
      movieId: "m3",
      users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }],
      movie: {
        id: "m3",
        title: "Movie Three",
        poster: "https://image.tmdb.org/t/p/w342/m3.jpg",
        releaseDate: "2022-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m4: {
      movieId: "m4",
      users: [{ id: "u4", email: "hidden4@example.com", role: "VIEWER" }],
      movie: {
        id: "m4",
        title: "Movie Four",
        poster: "https://image.tmdb.org/t/p/w342/m4.jpg",
        releaseDate: "2023-01-01",
        _count: { movieViewing: 0 },
      },
    },
    watched: {
      movieId: "watched",
      users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }],
      movie: {
        id: "watched",
        title: "Watched Movie",
        poster: "https://image.tmdb.org/t/p/w342/w.jpg",
        releaseDate: "2019-01-01",
        _count: { movieViewing: 2 },
      },
    },
  },
};

const HOME_EDITOR_SESSION = {
  user: {
    id: "home-e2e-editor",
    email: "editor@example.test",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
  expires: "2099-01-01T00:00:00.000Z",
};

const UNVERIFIED_EDITOR_SESSION = {
  user: {
    id: TEST_USERS.unverifiedEditor.id,
    email: TEST_USERS.unverifiedEditor.email,
    name: "unverified-editor",
    role: "EDITOR",
    emailVerified: false,
    avatar: null,
  },
  expires: "2099-01-01T00:00:00.000Z",
};

async function triggerVisibilityRefresh(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function assertSeededEditor() {
  const db = getDb();
  const result = await db.query(
    'select id, email, role, "emailVerified" from "User" where id = $1',
    [TEST_USERS.editor.id],
  );
  expect(result.rows[0]).toMatchObject({
    id: TEST_USERS.editor.id,
    email: TEST_USERS.editor.email,
    role: "EDITOR",
    emailVerified: true,
  });
  const emulatorUser = await getEmulatorUser(TEST_USERS.editor.email);
  expect(emulatorUser.email).toBe(TEST_USERS.editor.email);
  expect(emulatorUser.emailVerified).toBe(true);
}

async function verifyUserEmail(
  harness: VerifyHarness,
  email: string,
  userId: string,
) {
  const { page: adminPage } = await harness.asUser("admin", {
    contextOptions: { viewport: VIEWPORT },
  });
  await adminPage.goto("/admin/users");
  await waitForHydration(adminPage);
  await adminPage
    .locator(
      `a[href^="/admin/users/send-verification-email"][href*="${userId}"]`,
    )
    .click();
  await adminPage.waitForURL((url) =>
    url.pathname.startsWith("/admin/users/send-verification-email"),
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/admin/users");

  const message = await waitForMailjetMessage(email);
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
  expect(new URL(guestPage.url()).searchParams.get("email")).toBe(email);

  const db = getDb();
  const verified = await db.query(
    'select "emailVerified" from "User" where id = $1',
    [userId],
  );
  expect(
    (verified.rows[0] as { emailVerified: boolean } | undefined)?.emailVerified,
  ).toBe(true);
  const emulatorUser = await getEmulatorUser(email);
  expect(emulatorUser.emailVerified).toBe(true);
}

type SeededMovie = {
  themoviedbId: number;
  title: string;
  posterPath: string | null;
  releaseDate: string | null;
  runtime: number | null;
  voteAverage: number | null;
  userIds: string[];
  viewingCount?: number;
};

async function updateActiveEvent(
  options: { locked: boolean } = { locked: false },
) {
  const db = getDb();
  await db.query(
    'update "Event" set name = $1, slug = $2, year = $3, "isLocked" = $4 where id = $5',
    [
      "Stinkfest 26",
      "stinkfest-26",
      2026,
      options.locked,
      TEST_EVENTS.active.id,
    ],
  );
}

async function clearActiveEventRows() {
  const db = getDb();
  await db.query('delete from "UserWatchListMovie" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
  await db.query('delete from "MovieViewing" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
}

async function seedMovie(movie: SeededMovie) {
  const db = getDb();
  const movieId = randomUUID();
  await db.query(
    `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      movieId,
      FIXED_DETAILS_FETCHED_AT,
      FIXED_DETAILS_FETCHED_AT,
      movie.themoviedbId,
      movie.title,
      null,
      null,
      movie.releaseDate,
      movie.runtime,
      movie.posterPath,
      null,
      movie.voteAverage,
      [],
      FIXED_DETAILS_FETCHED_AT,
    ],
  );
  for (const userId of movie.userIds) {
    await db.query(
      `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
      [randomUUID(), userId, movieId, TEST_EVENTS.active.id],
    );
  }
  for (let index = 0; index < (movie.viewingCount ?? 0); index += 1) {
    await db.query(
      `insert into "MovieViewing" (id, "createdAt", "updatedAt", "viewingTime", "eventId", "movieId") values ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        FIXED_DETAILS_FETCHED_AT,
        FIXED_DETAILS_FETCHED_AT,
        new Date("2026-01-02T00:00:00.000Z"),
        TEST_EVENTS.active.id,
        movieId,
      ],
    );
  }
}

async function seedHubData(options: { locked?: boolean } = {}) {
  await updateActiveEvent({ locked: options.locked ?? false });
  await clearActiveEventRows();
  await seedMovie({
    themoviedbId: 990101,
    title: "Movie One",
    posterPath: "/m1.jpg",
    releaseDate: "2020-01-01",
    runtime: 120,
    voteAverage: 9,
    userIds: [TEST_USERS.admin.id, TEST_USERS.editor.id],
  });
  await seedMovie({
    themoviedbId: 990102,
    title: "Movie Two",
    posterPath: "/m2.jpg",
    releaseDate: "2021-01-01",
    runtime: 110,
    voteAverage: 8,
    userIds: [TEST_USERS.viewer.id],
  });
  await seedMovie({
    themoviedbId: 990103,
    title: "Movie Three",
    posterPath: "/m3.jpg",
    releaseDate: "2022-01-01",
    runtime: 100,
    voteAverage: 7,
    userIds: [TEST_USERS.admin.id],
  });
  await seedMovie({
    themoviedbId: 990104,
    title: "Movie Four",
    posterPath: "/m4.jpg",
    releaseDate: "2023-01-01",
    runtime: 90,
    voteAverage: 6,
    userIds: [TEST_USERS.viewer.id],
  });
  await seedMovie({
    themoviedbId: 990105,
    title: "Watched Movie",
    posterPath: "/w.jpg",
    releaseDate: "2019-01-01",
    runtime: 110,
    voteAverage: 5,
    userIds: [TEST_USERS.admin.id],
    viewingCount: 2,
  });
  await seedMovie({
    themoviedbId: 990106,
    title: "Extra Watched Movie",
    posterPath: null,
    releaseDate: null,
    runtime: 110,
    voteAverage: null,
    userIds: [],
    viewingCount: 1,
  });
}

async function startEditorOnEvents(harness: {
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
  await assertSeededEditor();
  await page.goto("/events");
  await waitForHydration(page);
  return page;
}

async function registerHomeSession(page: Page) {
  await mockJsonRoute(page, /\/api\/auth\/session(?:\?|$)/, {
    body: HOME_EDITOR_SESSION,
  });
}

async function waitForSessionRefresh(page: Page) {
  const sessionResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/session",
  );
  await triggerVisibilityRefresh(page);
  await sessionResponse;
}

test("shows the editor hub with preview and links", async ({ harness }) => {
  await seedHubData();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const archiveRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events",
  );
  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "Stinkfest 26",
  );
  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "2026",
  );
  await expect(page.locator('[data-cy="home-watched-count"]')).toHaveText("3");
  await expect(page.locator('[data-cy="home-hours-watched"]')).toHaveText("6");
  await expect(page.locator('[data-cy="home-event-locked"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-what-to-watch"]')).toHaveAttribute(
    "href",
    "/movies/what-to-watch",
  );
  await expect(page.locator('[data-cy="home-add-movie"]')).toHaveAttribute(
    "href",
    "/users/me/watch-list/add-movie",
  );
  await expect(
    page.locator('[data-cy="home-your-watch-list"]'),
  ).toHaveAttribute("href", "/users/me/watch-list");
  await expect(page.locator('[data-cy="home-events"]')).toHaveAttribute(
    "href",
    "/events",
  );
  await expect(page.locator('[data-cy="home-event-detail"]')).toHaveAttribute(
    "href",
    "/events/stinkfest-26",
  );
  await expect(page.locator('[data-cy="home-readonly-note"]')).toHaveCount(0);
  expect(archiveRequests.count()).toBe(0);
  await expect(page.locator('iframe[title="Stinkfest Playlist"]')).toHaveCount(
    0,
  );
});

test("shows the preview contents and limit", async ({ harness }) => {
  await seedHubData();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  const movies = page.locator('[data-cy="home-preview-movie"]');
  await expect(movies).toHaveCount(3);
  await expect(movies.nth(0)).toContainText("Movie One");
  await expect(movies.nth(1)).toContainText("Movie Two");
  await expect(movies.nth(2)).toContainText("Movie Three");
  await expect(page.locator('[data-cy="home-preview-list"]')).not.toContainText(
    "Movie Four",
  );
  await expect(page.locator('[data-cy="home-preview-list"]')).not.toContainText(
    "Watched Movie",
  );
  const contributors = page.locator('[data-cy="home-preview-contributors"]');
  await expect(contributors.nth(0)).toHaveText("2 interested");
  await expect(contributors.nth(1)).toHaveText("1 interested");
  await expect(contributors.nth(2)).toHaveText("1 interested");

  await expect(movies.nth(0).locator("img")).toHaveAttribute(
    "alt",
    "Movie One",
  );
  await expect(movies.nth(0).locator("img")).toHaveAttribute(
    "src",
    /\/m1\.jpg/,
  );
  await expect(movies.nth(1).locator("img")).toHaveAttribute(
    "alt",
    "Movie Two",
  );
  await expect(movies.nth(1).locator("img")).toHaveAttribute(
    "src",
    /\/m2\.jpg/,
  );
  await expect(movies.nth(2).locator("img")).toHaveAttribute(
    "alt",
    "Movie Three",
  );
  await expect(movies.nth(2).locator("img")).toHaveAttribute(
    "src",
    /\/m3\.jpg/,
  );

  await expect(movies.nth(0).locator("p")).toHaveText("2020 2 interested");
  await expect(movies.nth(1).locator("p")).toHaveText("2021 1 interested");
  await expect(movies.nth(2).locator("p")).toHaveText("2022 1 interested");
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-empty"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-preview-link"]')).toHaveAttribute(
    "href",
    "/movies/what-to-watch",
  );
  await expect(page.locator('[data-cy="home-preview-link"]')).toContainText(
    "Open What to Watch",
  );
});

test("renders metadata without a release year and no leading space", async ({
  harness,
}) => {
  await updateActiveEvent();
  await clearActiveEventRows();
  await seedMovie({
    themoviedbId: 990201,
    title: "Bare Movie",
    posterPath: null,
    releaseDate: null,
    runtime: 100,
    voteAverage: null,
    userIds: [TEST_USERS.admin.id],
  });
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  await expect(
    page.locator('[data-cy="home-preview-movie"] p').first(),
  ).toHaveText("1 interested");
  await expect(page.locator('[data-cy="home-preview-year"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="home-preview-contributors"]').first(),
  ).toHaveText("1 interested");
});

test("shows the locked event indicator", async ({ harness }) => {
  await seedHubData({ locked: true });
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-event-locked"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-event-locked"] svg')).toHaveCount(
    1,
  );
});

test("shows the active-event loading state", async ({ harness }) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await assertSeededEditor();
  const activeRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events/active",
  );
  await page.goto("/events");
  await waitForHydration(page);

  const gate = createGate();
  await registerHomeSession(page);
  const activeResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/events/active",
  );
  await mockJsonRoute(page, /\/api\/events\/active(?:\?|$)/, {
    body: activeEventRouteFixture,
    gate: gate.wait,
  });
  await mockJsonRoute(page, /\/api\/watch-lists\/movies(?:\?|$)/, {
    body: previewRouteFixture,
  });

  await waitForSessionRefresh(page);
  await expect.poll(() => activeRequests.count()).toBe(1);
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-loading"]')).toBeVisible();
  gate.release();
  await activeResponse;
  await expect(page.locator('[data-cy="home-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "Stinkfest 26",
  );
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
});

test("shows the preview loading state", async ({ harness }) => {
  const page = await startEditorOnEvents(harness);
  const gate = createGate();
  await registerHomeSession(page);
  const activeResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/events/active",
  );
  await mockJsonRoute(page, /\/api\/events\/active(?:\?|$)/, {
    body: activeEventRouteFixture,
  });
  await mockJsonRoute(page, /\/api\/watch-lists\/movies(?:\?|$)/, {
    body: previewRouteFixture,
    gate: gate.wait,
  });

  await waitForSessionRefresh(page);
  await activeResponse;
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-loading"]')).toBeVisible();
  gate.release();
  await expect(page.locator('[data-cy="home-preview-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
});

test("gates actions for a viewer using the session override", async ({
  harness,
}) => {
  const { page } = await harness.asUser("viewer", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-what-to-watch"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-events"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-readonly-note"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-readonly-note"]')).toContainText(
    "can't add or vote",
  );
  await expect(page.locator('[data-cy="home-add-movie"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-your-watch-list"]')).toHaveCount(0);
});

test("gates actions for an unverified editor using the session override", async ({
  harness,
}) => {
  await verifyUserEmail(
    harness,
    TEST_USERS.unverifiedEditor.email,
    TEST_USERS.unverifiedEditor.id,
  );
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);

  await mockJsonRoute(page, /\/api\/auth\/session(?:\?|$)/, {
    body: UNVERIFIED_EDITOR_SESSION,
  });
  await waitForSessionRefresh(page);
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-readonly-note"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-add-movie"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-your-watch-list"]')).toHaveCount(0);
});

test("shows the no-active-event state without requesting the preview", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await assertSeededEditor();
  const previewRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/watch-lists/movies",
  );
  await page.goto("/events");
  await waitForHydration(page);

  await registerHomeSession(page);
  const activeResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/events/active",
  );
  await mockJsonRoute(page, /\/api\/events\/active(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(page, /\/api\/watch-lists\/movies(?:\?|$)/, {
    body: previewRouteFixture,
  });

  await waitForSessionRefresh(page);
  await activeResponse;
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-no-active-event"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-no-active-event"]')).toContainText(
    "No active event yet",
  );
  await expect(
    page.locator('[data-cy="home-no-active-events-link"]'),
  ).toHaveAttribute("href", "/events");
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(0);
  expect(previewRequests.count()).toBe(0);
});

test("shows an active-event error and retries", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/active/i,
    "Expected 500 active-event error during retry coverage",
  );
  const page = await startEditorOnEvents(harness);
  let failActiveEvent = true;
  await registerHomeSession(page);
  await page.route(/\/api\/events\/active(?:\?|$)/, async (route) => {
    if (failActiveEvent) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
      return;
    }
    await fulfillJson(route, 200, activeEventRouteFixture);
  });
  await mockJsonRoute(page, /\/api\/watch-lists\/movies(?:\?|$)/, {
    body: previewRouteFixture,
  });
  const activeResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/events/active",
  );

  await waitForSessionRefresh(page);
  await activeResponse;
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-error"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-error"]')).toContainText(
    "Couldn't load the active event.",
  );
  failActiveEvent = false;
  await page.locator('[data-cy="home-error-retry"]').click();
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "Stinkfest 26",
  );
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
});

test("shows a preview error and retries", async ({ harness }, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/watch-lists\/movies/i,
    "Expected 500 preview error during retry coverage",
  );
  const page = await startEditorOnEvents(harness);
  let failPreview = true;
  await registerHomeSession(page);
  await mockJsonRoute(page, /\/api\/events\/active(?:\?|$)/, {
    body: activeEventRouteFixture,
  });
  await page.route(/\/api\/watch-lists\/movies(?:\?|$)/, async (route) => {
    if (failPreview) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
      return;
    }
    await fulfillJson(route, 200, previewRouteFixture);
  });
  const activeResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/events/active",
  );

  await waitForSessionRefresh(page);
  await activeResponse;
  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-error"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-error"]')).toContainText(
    "Couldn't load What to Watch right now.",
  );
  failPreview = false;
  await page.locator('[data-cy="home-preview-error-retry"]').click();
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-movie"]')).toHaveCount(3);
});

test("shows the preview empty state for an empty list", async ({ harness }) => {
  await updateActiveEvent();
  await clearActiveEventRows();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-preview-empty"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-movie"]')).toHaveCount(0);
});

test("shows the preview empty state when every movie is watched", async ({
  harness,
}) => {
  await updateActiveEvent();
  await clearActiveEventRows();
  await seedMovie({
    themoviedbId: 990301,
    title: "Watched Movie",
    posterPath: "/w.jpg",
    releaseDate: "2019-01-01",
    runtime: 110,
    voteAverage: 5,
    userIds: [TEST_USERS.admin.id],
    viewingCount: 1,
  });
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-preview-empty"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-preview-list"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-preview"]')).not.toContainText(
    "Watched Movie",
  );
});

test("renders the editor home through client navigation without hydration warnings", async ({
  harness,
}) => {
  await seedHubData();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);

  await page.locator('a[href="/"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
});

test("hydrates a direct / load with a required active event without mismatch", async ({
  harness,
}) => {
  await seedHubData();
  const { context, page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const activeResponse = await context.request.get("/api/events/active");
  expect(activeResponse.status()).toBe(200);
  const activeBody = (await activeResponse.json()) as { data: unknown };
  expect(activeBody.data).not.toBeNull();

  await page.goto("/");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-landing"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="public-footer"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-preview-loading"]')).toHaveCount(0);
  await expect(
    page.locator(
      '[data-cy="home-preview-list"], [data-cy="home-preview-empty"]',
    ),
  ).toHaveCount(1);
});
