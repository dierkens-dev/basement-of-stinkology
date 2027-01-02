import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { waitForMailjetMessage } from "./support/email";
import {
  FIXED_DETAILS_FETCHED_AT,
  TEST_EVENTS,
  TEST_MOVIES,
  TEST_USERS,
  TEST_VIEWING_ROW,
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
const playlistUrl =
  "https://embed.music.apple.com/us/playlist/stinkfest-25/pl.u-kv9lKEVC7e33Dr";
const missingEventId = "99999999-9999-4999-8999-999999999994";

type VerifyHarness = {
  asUser: (
    key: "admin",
    options?: {
      contextOptions?: { viewport?: { width: number; height: number } };
    },
  ) => Promise<{ page: Page }>;
  guest: () => Promise<{ page: Page }>;
};

const archiveEventsFixture = {
  data: [
    {
      id: "e1",
      name: "Stinkfest 25",
      slug: "stinkfest-25",
      year: 2025,
      isLocked: false,
      _count: { movieViewing: 2 },
      _sum: { runtime: 240 },
    },
    {
      id: "e2",
      name: "Missing Event",
      slug: "missing-event",
      year: 2024,
      isLocked: false,
      _count: { movieViewing: 0 },
      _sum: { runtime: 0 },
    },
  ],
};

const eventDetailFixture = {
  data: {
    id: "e1",
    name: "Stinkfest 25",
    slug: "stinkfest-25",
    year: 2025,
    isLocked: false,
    backdropUrl: null,
    activeEvent: null,
    createdAt: "2025-01-01T00:00:00.000Z",
  },
};

const emptyMoviesFixture = { data: { movieViewing: [] } };

const serverErrorBody = {
  statusCode: 500,
  statusMessage: "Internal Server Error",
};

const notFoundBody = {
  statusCode: 404,
  statusMessage: "Not Found",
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

async function waitForSessionRefresh(page: Page) {
  const sessionResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/auth/session",
  );
  await triggerVisibilityRefresh(page);
  await sessionResponse;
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

async function pushClientRoute(page: Page, path: string) {
  const expectedPathname = new URL(path, "http://localhost").pathname;
  await page.evaluate(async (target) => {
    const app = (
      document.querySelector("#__nuxt") as unknown as {
        __vue_app__?: {
          config: {
            globalProperties: {
              $router: { push: (path: string) => Promise<unknown> };
            };
          };
        };
      }
    )?.__vue_app__;
    if (!app) throw new Error("Nuxt app not ready");
    await app.config.globalProperties.$router.push(target);
  }, path);
  await page.waitForURL((url) => url.pathname === expectedPathname);
}

async function clickEventLink(page: Page, slug: string) {
  const link = page.locator(`a[href="/events/${slug}"]`).first();
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL((url) => url.pathname === `/events/${slug}`);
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

async function playlistPrecedingText(page: Page) {
  return page.locator('[data-cy="events-playlist"]').evaluate((element) => {
    const texts: string[] = [];
    let sibling = element.previousElementSibling;
    while (sibling) {
      texts.push(sibling.textContent ?? "");
      sibling = sibling.previousElementSibling;
    }
    return texts.join(" ");
  });
}

async function insertMissingEvent() {
  const db = getDb();
  await db.query(
    `insert into "Event" (id, "createdAt", slug, name, "isLocked", year) values ($1, $2, $3, $4, $5, $6)`,
    [
      missingEventId,
      new Date("2026-01-01T00:00:00.000Z"),
      "missing-event",
      "Missing Event",
      false,
      2024,
    ],
  );
}

async function truncateEventsTables() {
  const db = getDb();
  await db.query(
    `truncate table "MovieViewing", "UserWatchListMovie", "ActiveEvent", "Event" cascade`,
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

async function insertMovie(options: {
  themoviedbId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  runtime: number | null;
  voteAverage: number | null;
}) {
  const db = getDb();
  const movieId = randomUUID();
  await db.query(
    `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      movieId,
      FIXED_DETAILS_FETCHED_AT,
      FIXED_DETAILS_FETCHED_AT,
      options.themoviedbId,
      options.title,
      null,
      null,
      options.releaseDate,
      options.runtime,
      options.posterPath,
      options.backdropPath,
      options.voteAverage,
      [],
      FIXED_DETAILS_FETCHED_AT,
    ],
  );
  return movieId;
}

test("keeps playlist and Add Event link during archive loading and opens Add Event dialog", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  const gate = createGate();
  await mockJsonRoute(page, /\/api\/events(?:\?|$)/, {
    body: archiveEventsFixture,
    gate: gate.wait,
  });

  await page.locator('a[href="/events"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events");
  await expect(page.locator('[data-cy="events-loading"]')).toBeVisible();
  await expect(page.locator('[data-cy="events-playlist"]')).toBeVisible();
  await expect(
    page.locator('a[href="/events/add-event"]:visible'),
  ).toBeVisible();

  gate.release();
  await expect(page.locator('[data-cy="events-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-list"]')).toBeVisible();
  await page.locator('a[href="/events/add-event"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events/add-event");
  await expect(page.locator("dialog h2")).toContainText("Add Event");
  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="events-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-list"]')).toHaveCount(0);
});

test("shows archive success cards and playlist and opens Add Event dialog", async ({
  harness,
}) => {
  await insertMissingEvent();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="events-list"]')).toBeVisible();
  await expect(page.locator('a[href="/events/stinkfest-25"]')).toHaveCount(1);
  await expect(page.locator('a[href="/events/missing-event"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="events-playlist"]')).toBeVisible();
  await expect
    .poll(() => playlistPrecedingText(page))
    .toContain("Stinkfest 25");
  await expect(page.locator('[data-cy="events-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-empty"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-loading"]')).toHaveCount(0);
  await expect(
    page.locator('a[href="/events/add-event"]:visible'),
  ).toBeVisible();
  await page.locator('a[href="/events/add-event"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events/add-event");
  await expect(page.locator("dialog h2")).toContainText("Add Event");
  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="events-playlist"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-list"]')).toHaveCount(0);
});

test("keeps playlist and Add Event link during archive empty state and opens dialog", async ({
  harness,
}) => {
  await truncateEventsTables();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);

  const empty = page.locator('[data-cy="events-empty"]');
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("No events yet.");
  await expect(page.locator('[data-cy="events-list"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-playlist"]')).toBeVisible();
  await expect(
    page.locator('a[href="/events/add-event"]:visible'),
  ).toBeVisible();
  await page.locator('a[href="/events/add-event"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events/add-event");
  await expect(page.locator("dialog h2")).toContainText("Add Event");
  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(empty).toHaveCount(0);
});

test("keeps playlist and Add Event link during archive error state and opens dialog", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events(?:[?\s)])/i,
    "Expected 500 events archive failure during error/retry coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await mockJsonRoute(page, /\/api\/events(?:\?|$)/, {
    status: 500,
    body: serverErrorBody,
  });
  await page.locator('a[href="/events"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events");

  const error = page.locator('[data-cy="events-error"]');
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't load events right now.");
  await expect(page.locator('[data-cy="events-error-retry"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="events-list"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-playlist"]')).toBeVisible();
  await expect(
    page.locator('a[href="/events/add-event"]:visible'),
  ).toBeVisible();
  await page.locator('a[href="/events/add-event"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events/add-event");
  await expect(page.locator("dialog h2")).toContainText("Add Event");
  await expect(page.locator('input[name="name"]')).toHaveCount(1);
  await expect(error).toHaveCount(0);
});

test("retries archive error successfully", async ({ harness }, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events(?:[?\s)])/i,
    "Expected 500 events archive failure during error/retry coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  let failEvents = true;
  await page.route(/\/api\/events(?:\?|$)/, async (route) => {
    if (failEvents) {
      await fulfillJson(route, 500, serverErrorBody);
      return;
    }
    await fulfillJson(route, 200, archiveEventsFixture);
  });
  await page.locator('a[href="/events"]:visible').first().click();
  await page.waitForURL((url) => url.pathname === "/events");

  await expect(page.locator('[data-cy="events-error"]')).toBeVisible();
  failEvents = false;
  await page.locator('[data-cy="events-error-retry"]').click();
  await expect(page.locator('[data-cy="events-list"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="events-list"] a[href="/events/stinkfest-25"]'),
  ).toHaveCount(1);
  await expect(page.locator('[data-cy="events-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="events-playlist"]')).toBeVisible();
});

test("shows event detail loading states and hides controls until event loads", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  const eventGate = createGate();
  const moviesGate = createGate();
  const watchListGate = createGate();
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    body: eventDetailFixture,
    gate: eventGate.wait,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: emptyMoviesFixture,
    gate: moviesGate.wait,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    body: [],
    gate: watchListGate.wait,
  });

  await clickEventLink(page, "stinkfest-25");
  await expect(page.locator('[data-cy="event-loading"]')).toBeVisible();
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="event-not-found"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-movies-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-watch-list-error"]')).toHaveCount(
    0,
  );

  eventGate.release();
  await expect(page.locator('[data-cy="event-loading"]')).toHaveCount(0);
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="event-movies-loading"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="event-watch-list-loading"]'),
  ).toBeVisible();

  moviesGate.release();
  watchListGate.release();
  await expect(page.locator('[data-cy="event-movies-loading"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="event-watch-list-loading"]'),
  ).toHaveCount(0);
  await expect(page.getByText("No movies watched yet")).toBeVisible();
  await expect(page.getByText("No movies in your watch list")).toBeVisible();
});

test("shows not found for a null event response", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/api\/events\/(?:missing-event|stinkfest-25)(?:\/(?:movies|watch-list))?/i,
    "Expected 404 event endpoint responses during not-found coverage",
  );
  await insertMissingEvent();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  await mockJsonRoute(page, /\/api\/events\/missing-event(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(page, /\/api\/events\/missing-event\/movies(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(
    page,
    /\/api\/events\/missing-event\/watch-list(?:\?|$)/,
    {
      status: 404,
      body: { statusCode: 404, statusMessage: "Event not found" },
    },
  );

  await clickEventLink(page, "missing-event");
  const notFound = page.locator('[data-cy="event-not-found"]');
  await expect(notFound).toBeVisible();
  await expect(notFound).toContainText("Event not found");
  await expect(
    page.locator('[data-cy="event-not-found-back"]'),
  ).toHaveAttribute("href", "/events");
  await expect(
    page.locator('a[href="/events/missing-event/log-movie"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="event-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-movies-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-watch-list-error"]')).toHaveCount(
    0,
  );
});

test("shows not found for a 404 event response", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/api\/events\/(?:missing-event|stinkfest-25)(?:\/(?:movies|watch-list))?/i,
    "Expected 404 event endpoint responses during not-found coverage",
  );
  await insertMissingEvent();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  await mockJsonRoute(page, /\/api\/events\/missing-event(?:\?|$)/, {
    status: 404,
    body: notFoundBody,
  });
  await mockJsonRoute(page, /\/api\/events\/missing-event\/movies(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(
    page,
    /\/api\/events\/missing-event\/watch-list(?:\?|$)/,
    {
      status: 404,
      body: { statusCode: 404, statusMessage: "Event not found" },
    },
  );

  await clickEventLink(page, "missing-event");
  const notFound = page.locator('[data-cy="event-not-found"]');
  await expect(notFound).toBeVisible();
  await expect(notFound).toContainText("Event not found");
  await expect(
    page.locator('[data-cy="event-not-found-back"]'),
  ).toHaveAttribute("href", "/events");
  await expect(page.locator('[data-cy="event-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-movies-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="event-watch-list-error"]')).toHaveCount(
    0,
  );
});

test("shows event error, hides controls, and retries all reads", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/stinkfest-25/i,
    "Expected 500 event detail failure during error coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  let failEvent = true;
  const detailRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events/stinkfest-25",
  );
  const moviesRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events/stinkfest-25/movies",
  );
  const watchListRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events/stinkfest-25/watch-list",
  );
  await page.route(/\/api\/events\/stinkfest-25(?:\?|$)/, async (route) => {
    if (failEvent) {
      await fulfillJson(route, 500, serverErrorBody);
      return;
    }
    await fulfillJson(route, 200, eventDetailFixture);
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: emptyMoviesFixture,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    body: [],
  });

  await clickEventLink(page, "stinkfest-25");
  const error = page.locator('[data-cy="event-error"]');
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't load this event.");
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]'),
  ).toHaveCount(0);
  await expect(page.locator("h1")).toHaveCount(0);
  await expect(page.locator('[data-cy="event-error-retry"]')).toHaveCount(1);
  await expect.poll(() => detailRequests.count()).toBe(2);
  await expect.poll(() => moviesRequests.count()).toBe(1);
  await expect.poll(() => watchListRequests.count()).toBe(1);

  failEvent = false;
  await page.locator('[data-cy="event-error-retry"]').click();
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]'),
  ).toBeVisible();
  await expect(error).toHaveCount(0);
  await expect.poll(() => detailRequests.count()).toBe(3);
  await expect.poll(() => moviesRequests.count()).toBe(2);
  await expect.poll(() => watchListRequests.count()).toBe(2);
});

test("shows isolated Movies Watched error and retries", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/stinkfest-25\/movies/i,
    "Expected 500 movies section failure during isolated error coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  let failMovies = true;
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    body: eventDetailFixture,
  });
  await page.route(
    /\/api\/events\/stinkfest-25\/movies(?:\?|$)/,
    async (route) => {
      if (failMovies) {
        await fulfillJson(route, 500, serverErrorBody);
        return;
      }
      await fulfillJson(route, 200, emptyMoviesFixture);
    },
  );
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    body: [],
  });

  await clickEventLink(page, "stinkfest-25");
  const error = page.locator('[data-cy="event-movies-error"]');
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't load watched movies.");
  await expect(
    page.locator('[data-cy="event-movies-error-retry"]'),
  ).toHaveCount(1);
  await expect(page.getByText("No movies in your watch list")).toBeVisible();
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await expect(page.locator('[data-cy="event-watch-list-error"]')).toHaveCount(
    0,
  );

  failMovies = false;
  await page.locator('[data-cy="event-movies-error-retry"]').click();
  await expect(error).toHaveCount(0);
  await expect(page.getByText("No movies watched yet")).toBeVisible();
  await expect(page.getByText("No movies in your watch list")).toBeVisible();
});

test("shows isolated Your Watch List error and retries", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/stinkfest-25\/watch-list/i,
    "Expected 500 watch-list section failure during isolated error coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  let failWatchList = true;
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    body: eventDetailFixture,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: emptyMoviesFixture,
  });
  await page.route(
    /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/,
    async (route) => {
      if (failWatchList) {
        await fulfillJson(route, 500, serverErrorBody);
        return;
      }
      await fulfillJson(route, 200, []);
    },
  );

  await clickEventLink(page, "stinkfest-25");
  const error = page.locator('[data-cy="event-watch-list-error"]');
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't load the watch list.");
  await expect(
    page.locator('[data-cy="event-watch-list-error-retry"]'),
  ).toHaveCount(1);
  await expect(page.getByText("No movies watched yet")).toBeVisible();
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await expect(page.locator('[data-cy="event-movies-error"]')).toHaveCount(0);

  failWatchList = false;
  await page.locator('[data-cy="event-watch-list-error-retry"]').click();
  await expect(error).toHaveCount(0);
  await expect(page.getByText("No movies in your watch list")).toBeVisible();
  await expect(page.getByText("No movies watched yet")).toBeVisible();
});

test("renders child modal while parent event detail is loading", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  const gate = createGate();
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    body: eventDetailFixture,
    gate: gate.wait,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: emptyMoviesFixture,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    body: [],
  });

  await pushClientRoute(page, "/events/stinkfest-25/log-movie");
  await expect(page.locator('[data-cy="event-loading"]')).toBeVisible();
  await expect(page.locator("dialog")).toHaveCount(1);
  await expect(page.locator('[data-cy="log-movie-idle"]')).toBeVisible();
  gate.release();
  await expect(page.locator('[data-cy="event-loading"]')).toHaveCount(0);
  await expect(page.locator("dialog")).toHaveCount(1);
});

test("renders child modal while parent event detail errors", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/stinkfest-25/i,
    "Expected 500 event detail failure during error coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    status: 500,
    body: serverErrorBody,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: emptyMoviesFixture,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    body: [],
  });

  await pushClientRoute(page, "/events/stinkfest-25/log-movie");
  await expect(page.locator('[data-cy="event-error"]')).toBeVisible();
  await expect(page.locator("dialog")).toHaveCount(1);
  await expect(page.locator('[data-cy="log-movie-idle"]')).toBeVisible();
});

test("renders child modal when parent event detail is not found", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/api\/events\/(?:missing-event|stinkfest-25)(?:\/(?:movies|watch-list))?/i,
    "Expected 404 event endpoint responses during not-found coverage",
  );
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25(?:\?|$)/, {
    status: 404,
    body: notFoundBody,
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/movies(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(page, /\/api\/events\/stinkfest-25\/watch-list(?:\?|$)/, {
    status: 404,
    body: { statusCode: 404, statusMessage: "Event not found" },
  });

  await pushClientRoute(page, "/events/stinkfest-25/log-movie");
  await expect(page.locator('[data-cy="event-not-found"]')).toBeVisible();
  await expect(page.locator("dialog")).toHaveCount(1);
  await expect(page.locator('[data-cy="log-movie-idle"]')).toBeVisible();
});

test("refreshes layout active event after an unverified editor verifies in place", async ({
  harness,
}) => {
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const activeRequests = trackRequests(
    page,
    (url) => url.pathname === "/api/events/active",
  );
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
  await waitForSessionRefresh(page);
  expect(activeRequests.count()).toBe(0);
  await expect(page.locator("summary", { hasText: "Watch Lists" })).toHaveCount(
    0,
  );

  await verifyUserEmail(
    harness,
    TEST_USERS.unverifiedEditor.email,
    TEST_USERS.unverifiedEditor.id,
  );
  await waitForSessionRefresh(page);
  await expect.poll(() => activeRequests.count()).toBe(1);

  await page.locator("summary", { hasText: "Watch Lists" }).click();
  const dropdown = page.locator(".dropdown-content", {
    hasText: "Stinkfest 25",
  });
  await expect(dropdown).toBeVisible();
  await pushClientRoute(page, "/");
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="home-preview-list"]')).toBeVisible();
});

test("reveals Add Event after an unverified editor refreshes to verified", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/events(?:[?\s)])/i,
    "Expected 400 unverified-editor archive response before real verification",
  );
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
  await waitForSessionRefresh(page);
  await pushClientRoute(page, "/events");

  await expect(page.locator('[data-cy="events-error"]')).toBeVisible();
  await expect(page.locator('a[href="/events/add-event"]:visible')).toHaveCount(
    0,
  );

  await verifyUserEmail(
    harness,
    TEST_USERS.unverifiedEditor.email,
    TEST_USERS.unverifiedEditor.id,
  );
  await waitForSessionRefresh(page);
  await expect(
    page.locator('a[href="/events/add-event"]:visible'),
  ).toBeVisible();
});

test("reveals event editor controls after an unverified editor refreshes to verified", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/events\/stinkfest-25(?:\/(?:movies|watch-list))?(?:[?\s)])/i,
    "Expected 400 unverified-editor event detail responses before real verification",
  );
  const { page } = await harness.asUser("unverifiedEditor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/install");
  await waitForHydration(page);
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
  await waitForSessionRefresh(page);
  await pushClientRoute(page, "/events/stinkfest-25");

  await expect(page.locator('[data-cy="event-error"]')).toBeVisible();
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]:visible'),
  ).toHaveCount(0);

  await verifyUserEmail(
    harness,
    TEST_USERS.unverifiedEditor.email,
    TEST_USERS.unverifiedEditor.id,
  );
  await waitForSessionRefresh(page);
  await page.locator('[data-cy="event-error-retry"]').click();
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  await expect(
    page.locator('a[href="/events/stinkfest-25/log-movie"]:visible'),
  ).toBeVisible();
  await expect(
    page.locator('a[href="/events/stinkfest-25/upload-backdrop"]:visible'),
  ).toBeVisible();
});

test("renders populated Movies Watched and Your Watch List cards", async ({
  harness,
}) => {
  const db = getDb();
  await db.query('delete from "UserWatchListMovie" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
  await db.query('update "Movie" set "posterPath" = $1 where id = $2', [
    "/p.jpg",
    TEST_MOVIES.heat.id,
  ]);
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [
      randomUUID(),
      TEST_USERS.editor.id,
      TEST_MOVIES.heat.id,
      TEST_EVENTS.active.id,
    ],
  );

  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25");
  await waitForHydration(page);

  await expect(
    page.locator("span.sr-only", { hasText: "Edit The Matrix." }),
  ).toHaveCount(1);
  await expect(
    page.locator("span.sr-only", { hasText: "Remove The Matrix." }),
  ).toHaveCount(1);
  await expect
    .poll(async () => {
      const sources = await page
        .locator("img")
        .evaluateAll((images) =>
          images.map((image) => image.getAttribute("src") ?? ""),
        );
      return [
        sources.some((src) => src.includes("/m.jpg")),
        sources.some((src) => src.includes("/p.jpg")),
      ];
    })
    .toEqual([true, true]);
  await expect(page.getByText("No movies watched yet")).toHaveCount(0);
  await expect(page.getByText("No movies in your watch list")).toHaveCount(0);
});

test("renders MovieCard null-poster entries without broken images", async ({
  harness,
}) => {
  await clearActiveEventRows();
  const db = getDb();
  const movieId = await insertMovie({
    themoviedbId: 990002,
    title: "No Poster Movie",
    posterPath: null,
    backdropPath: null,
    releaseDate: null,
    runtime: 100,
    voteAverage: null,
  });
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
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [randomUUID(), TEST_USERS.editor.id, movieId, TEST_EVENTS.active.id],
  );

  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25");
  await waitForHydration(page);

  await expect
    .poll(async () => page.getByText(/No Poster Movie/).count())
    .toBeGreaterThan(0);
  await expect(
    page.locator(
      'img[src*="undefined"], img[src*="null"], img[src="/null"], img[src="/undefined"]',
    ),
  ).toHaveCount(0);
});

test("renders the playlist below event cards", async ({ harness }) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);

  const playlist = page.locator('[data-cy="events-playlist"]');
  await expect(playlist).toBeVisible();
  await expect(playlist.locator("h2")).toContainText("Playlist");
  await expect
    .poll(() => playlistPrecedingText(page))
    .toContain("Stinkfest 25");
  const iframe = page.locator('iframe[title="Stinkfest Playlist"]');
  await expect(iframe).toHaveCount(1);
  await expect(iframe).toHaveAttribute("src", playlistUrl);
  await expect(iframe).toHaveClass(/h-\[450px\]/);
});

test("renders the playlist when there are no events", async ({ harness }) => {
  await truncateEventsTables();
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="events-playlist"] h2')).toContainText(
    "Playlist",
  );
  const iframe = page.locator('iframe[title="Stinkfest Playlist"]');
  await expect(iframe).toHaveCount(1);
  await expect(iframe).toHaveAttribute("src", playlistUrl);
  await expect(page.locator('[data-cy="events-list"]')).toHaveCount(0);
});

test("locked event hides modify controls", async ({ harness }) => {
  const { page: editorPage } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await editorPage.goto("/events/stinkfest-24");
  await waitForHydration(editorPage);
  await expect(editorPage.locator("h1")).toContainText("Stinkfest 24");
  for (const selector of [
    'a[href^="/events/stinkfest-24/log-movie"]',
    'a[href^="/events/stinkfest-24/upload-backdrop"]',
    'a[href^="/events/stinkfest-24/lock-event"]',
    'a[href^="/events/stinkfest-24/edit-movie"]',
    'a[href^="/events/stinkfest-24/remove-movie"]',
  ]) {
    await expect(editorPage.locator(selector)).toHaveCount(0);
  }

  const { page: adminPage } = await harness.asUser("admin", {
    contextOptions: { viewport: VIEWPORT },
  });
  await adminPage.goto("/events/stinkfest-24");
  await waitForHydration(adminPage);
  await expect(adminPage.locator("h1")).toContainText("Stinkfest 24");
  for (const selector of [
    'a[href^="/events/stinkfest-24/log-movie"]',
    'a[href^="/events/stinkfest-24/upload-backdrop"]',
    'a[href^="/events/stinkfest-24/lock-event"]',
    'a[href^="/events/stinkfest-24/edit-movie"]',
    'a[href^="/events/stinkfest-24/remove-movie"]',
  ]) {
    await expect(adminPage.locator(selector)).toHaveCount(0);
  }
  const adminControls = adminPage.locator("[data-ux-fixed-actions] a");
  await expect(adminControls).toHaveCount(1);
  await expect(adminControls.first()).toHaveAttribute(
    "href",
    "/events/stinkfest-24/unlock-event",
  );
});

test("duplicate movie log shows inline error and adds no row", async ({
  harness,
}, testInfo) => {
  const { context, page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const seedResponse = await context.request.post("/api/movies/log", {
    data: { moviedbId: 103, eventSlug: TEST_EVENTS.active.slug },
  });
  expect(seedResponse.status()).toBe(200);

  await page.goto("/events/stinkfest-25/log-movie");
  await waitForHydration(page);
  await page.locator('input[name="search"]').fill("matrix");
  const result = page.locator('[data-cy="log-movie-result"]').first();
  await expect(result).toContainText("Fake Search Movie");
  await result.click();
  await expect(page.locator('[data-cy="log-movie-selected"]')).toBeVisible();

  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 409.*\/api\/movies\/log/i,
    "Expected 409 duplicate movie log rejection",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/movies/log" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Log Movie" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(409);

  const submitError = page.locator('[data-cy="log-movie-submit-error"]');
  await expect(submitError).toBeVisible();
  await expect(submitError).toContainText(
    "Couldn't log this movie. Try again.",
  );
  expect(new URL(page.url()).pathname).toBe("/events/stinkfest-25/log-movie");
  await expect(page.locator("dialog")).toHaveCount(1);

  const db = getDb();
  const rows = await db.query(
    `select count(*)::int as count
     from "MovieViewing" mv
     join "Movie" m on m.id = mv."movieId"
     where mv."eventId" = $1 and m."themoviedbId" = 103`,
    [TEST_EVENTS.active.id],
  );
  expect((rows.rows[0] as { count: number }).count).toBe(1);
});

test("logging a movie returns highlighted event movie", async ({ harness }) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25/log-movie");
  await waitForHydration(page);
  await page.locator('input[name="search"]').fill("matrix");
  const result = page.locator('[data-cy="log-movie-result"]').first();
  await expect(result).toContainText("Fake Search Movie");
  await result.click();
  await expect(page.locator('[data-cy="log-movie-selected"]')).toBeVisible();
  await page.getByRole("button", { name: "Log Movie" }).click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/events/stinkfest-25" &&
      /^#[0-9a-f-]{36}$/i.test(url.hash),
  );
  await waitForHydration(page);
  await expect(page.locator('[data-cy="movie-new-badge"]')).toBeVisible();

  const db = getDb();
  const rows = await db.query(
    `select mv.id
     from "MovieViewing" mv
     join "Movie" m on m.id = mv."movieId"
     where mv."eventId" = $1 and m."themoviedbId" = 103`,
    [TEST_EVENTS.active.id],
  );
  expect(rows.rows).toHaveLength(1);
});

test("editing a logged movie persists the new time", async ({ harness }) => {
  const { page } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  await page.goto("/events/stinkfest-25");
  await waitForHydration(page);
  await expect(page.locator("h1")).toContainText("Stinkfest 25");
  const editHref = `/events/stinkfest-25/edit-movie?id=${TEST_VIEWING_ROW.id}`;
  await clickGroupActionLink(page, editHref);
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/events/stinkfest-25/edit-movie");
  const input = page.locator('input[name="viewingTime"]');
  await expect(input).toBeVisible();

  const isoTime = "2026-02-03T04:05:00Z";
  const localInputValue = await page.evaluate((value: string) => {
    const date = new Date(value);
    const pad = (part: number) => String(part).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate(),
    )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }, isoTime);
  await input.fill(localInputValue);
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/events/stinkfest-25" &&
      url.hash === `#${TEST_MOVIES.matrix.id}`,
  );
  await waitForHydration(page);

  const db = getDb();
  const rowResult = await db.query(
    `select to_char("viewingTime", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "viewingTime"
     from "MovieViewing" where id = $1`,
    [TEST_VIEWING_ROW.id],
  );
  expect(rowResult.rows).toHaveLength(1);
  const persisted = rowResult.rows[0] as { viewingTime: string };
  expect(new Date(persisted.viewingTime).getTime()).toBe(
    new Date(isoTime).getTime(),
  );

  const expectedTimestamp = await page.evaluate(() =>
    new Date("2026-02-03T04:05:00Z").toLocaleString(undefined, {
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
    }),
  );
  await expect(page.locator("[data-ux-card]").first()).toContainText(
    expectedTimestamp,
  );

  await clickGroupActionLink(page, editHref);
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/events/stinkfest-25/edit-movie");
  await expect(page.locator('input[name="viewingTime"]')).toHaveValue(
    localInputValue,
  );
});

test("deleting a logged movie removes it from the event", async ({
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
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/events/stinkfest-25/remove-movie");
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.waitForURL((url) => url.pathname === "/events/stinkfest-25");
  await expect(page.getByText("No movies watched yet")).toBeVisible();

  const db = getDb();
  const rows = await db.query(
    `select count(*)::int as count from "MovieViewing" where id = $1`,
    [TEST_VIEWING_ROW.id],
  );
  expect((rows.rows[0] as { count: number }).count).toBe(0);
});

test("admin locks event and editor loses modify controls across contexts", async ({
  harness,
}) => {
  const { page: adminPage } = await harness.asUser("admin", {
    contextOptions: { viewport: VIEWPORT },
  });
  const { page: editorPage } = await harness.asUser("editor", {
    contextOptions: { viewport: VIEWPORT },
  });
  const db = getDb();
  const isLocked = async () => {
    const result = await db.query(
      'select "isLocked" from "Event" where id = $1',
      [TEST_EVENTS.active.id],
    );
    return (result.rows[0] as { isLocked: boolean }).isLocked;
  };

  await adminPage.goto("/events/stinkfest-25");
  await waitForHydration(adminPage);
  await expect(adminPage.locator("h1")).toContainText("Stinkfest 25");
  await adminPage.locator('a[href="/events/stinkfest-25/lock-event"]').click();
  await adminPage.waitForURL(
    (url) => url.pathname === "/events/stinkfest-25/lock-event",
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/events/stinkfest-25");
  await expect.poll(isLocked).toBe(true);

  await editorPage.goto("/events/stinkfest-25");
  await waitForHydration(editorPage);
  await expect(editorPage.locator("h1")).toContainText("Stinkfest 25");
  for (const selector of [
    'a[href^="/events/stinkfest-25/log-movie"]',
    'a[href^="/events/stinkfest-25/upload-backdrop"]',
    'a[href^="/events/stinkfest-25/edit-movie"]',
    'a[href^="/events/stinkfest-25/remove-movie"]',
  ]) {
    await expect(editorPage.locator(selector)).toHaveCount(0);
  }

  const unlockLink = adminPage.locator(
    'a[href="/events/stinkfest-25/unlock-event"]',
  );
  await expect(unlockLink).toBeVisible();
  await unlockLink.click();
  await adminPage.waitForURL(
    (url) => url.pathname === "/events/stinkfest-25/unlock-event",
  );
  await adminPage.getByRole("button", { name: "Confirm" }).click();
  await adminPage.waitForURL((url) => url.pathname === "/events/stinkfest-25");
  await expect.poll(isLocked).toBe(false);

  await editorPage.reload();
  await waitForHydration(editorPage);
  await expect(editorPage.locator("h1")).toContainText("Stinkfest 25");
  await expect(
    editorPage.locator('a[href="/events/stinkfest-25/log-movie"]'),
  ).toBeVisible();
  await expect(
    editorPage.locator('a[href="/events/stinkfest-25/upload-backdrop"]'),
  ).toBeVisible();
});
