import type { Page } from "@playwright/test";
import { getDb } from "./support/db";
import { TEST_EVENTS, TEST_USERS } from "./support/fixtures-data";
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

const matrixMovie = {
  tmdbId: 1,
  title: "The Matrix",
  poster: "https://image.tmdb.org/t/p/w185/m.jpg",
  overview: "Neo",
  releaseDate: "1999-03-31",
};

const matrixReloadedMovie = {
  tmdbId: 3,
  title: "The Matrix Reloaded",
  poster: "https://image.tmdb.org/t/p/w185/m2.jpg",
  overview: "More",
  releaseDate: "2003-05-15",
};

const noPosterMovie = {
  tmdbId: 2,
  title: "No Poster Movie",
  poster: null,
  overview: "No image",
  releaseDate: null,
};

const longSearchMovie = {
  tmdbId: 347,
  title: "Star Wars: Episode IV - A New Hope Long Search Result Title",
  poster: "https://image.tmdb.org/t/p/w185/m.jpg",
  overview:
    "A long overview sentence that repeats to force clamping across lines. " +
    "Supercalifragilisticexpialidocious".repeat(4),
  releaseDate: "1977-05-25",
};

const layoutViewports = [
  [320, 568],
  [375, 812],
  [768, 1024],
  [1280, 800],
] as const;

async function openAddMovie(page: Page) {
  await page.goto("/users/me/watch-list/add-movie");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="add-movie-idle"]')).toBeVisible();
}

async function openLogMovie(page: Page) {
  await page.goto(`/events/${TEST_EVENTS.active.slug}/log-movie`);
  await waitForHydration(page);
  await expect(page.locator('[data-cy="log-movie-idle"]')).toBeVisible();
}

async function assertSearchLayout(
  page: Page,
  prefix: "add-movie" | "log-movie",
) {
  await page.locator("dialog .modal-box").evaluate(
    (box, args) => {
      const { prefix, longTitle } = args;
      const boxElement = box as HTMLElement;
      const boxRect = boxElement.getBoundingClientRect();
      const win = boxElement.ownerDocument.defaultView;
      if (!win) throw new Error("window");

      if (boxElement.scrollWidth > boxElement.clientWidth + 1) {
        throw new Error("modal box scrollWidth");
      }

      const list = boxElement.querySelector<HTMLElement>(
        `[data-cy="${prefix}-results"]`,
      );
      if (!list) throw new Error("results list");

      if (list.scrollWidth > list.clientWidth + 1) {
        throw new Error("results scrollWidth");
      }
      const listRect = list.getBoundingClientRect();
      if (listRect.left < boxRect.left - 1) {
        throw new Error("results left outside modal");
      }
      if (listRect.right > boxRect.right + 1) {
        throw new Error("results right outside modal");
      }

      const rows = Array.from(
        boxElement.querySelectorAll<HTMLElement>(
          `[data-cy="${prefix}-result"]`,
        ),
      );
      if (rows.length <= 0) throw new Error("result rows");

      rows.forEach((row) => {
        const li = row.closest("li");
        if (!li) throw new Error("result li");
        if (li.scrollWidth > li.clientWidth + 1) {
          throw new Error("li scrollWidth");
        }
        const liRect = li.getBoundingClientRect();
        if (liRect.left < boxRect.left - 1) {
          throw new Error("li left outside modal");
        }
        if (liRect.right > boxRect.right + 1) {
          throw new Error("li right outside modal");
        }

        if (row.scrollWidth > row.clientWidth + 1) {
          throw new Error("row scrollWidth");
        }
        const rowRect = row.getBoundingClientRect();
        if (rowRect.left < boxRect.left - 1) {
          throw new Error("row left outside modal");
        }
        if (rowRect.right > boxRect.right + 1) {
          throw new Error("row right outside modal");
        }

        const title = row.querySelector<HTMLElement>(
          `[data-cy="${prefix}-result-title"]`,
        );
        if (!title) throw new Error("result title");
        if (!title.textContent?.trim()) throw new Error("empty result title");
        const titleRect = title.getBoundingClientRect();
        if (!(titleRect.width > 0)) throw new Error("title width");
        if (!(titleRect.height > 0)) throw new Error("title height");
        if (titleRect.left < rowRect.left - 1) {
          throw new Error("title left outside row");
        }
        if (titleRect.right > rowRect.right + 1) {
          throw new Error("title right outside row");
        }

        const overview = row.querySelector<HTMLElement>(
          `[data-cy="${prefix}-result-overview"]`,
        );
        if (!overview) throw new Error("result overview");
        const overviewRect = overview.getBoundingClientRect();
        if (!(overviewRect.width > 0)) throw new Error("overview width");
        if (!(overviewRect.height > 0)) throw new Error("overview height");
        if (overviewRect.left < rowRect.left - 1) {
          throw new Error("overview left outside row");
        }
        if (overviewRect.right > rowRect.right + 1) {
          throw new Error("overview right outside row");
        }

        const year = row.querySelector<HTMLElement>(
          `[data-cy="${prefix}-result-year"]`,
        );
        if (!year) throw new Error("result year");
        const yearRect = year.getBoundingClientRect();
        if (!(yearRect.width > 0)) throw new Error("year width");
        if (!(yearRect.height > 0)) throw new Error("year height");
        if (yearRect.left < rowRect.left - 1) {
          throw new Error("year left outside row");
        }
        if (yearRect.right > rowRect.right + 1) {
          throw new Error("year right outside row");
        }
        if (yearRect.left < boxRect.left - 1) {
          throw new Error("year left outside modal");
        }
        if (yearRect.right > boxRect.right + 1) {
          throw new Error("year right outside modal");
        }
      });

      const longRow = rows.find((row) => row.textContent?.includes(longTitle));
      if (!longRow) throw new Error("long movie row");

      const longOverview = longRow.querySelector<HTMLElement>(
        `[data-cy="${prefix}-result-overview"]`,
      );
      const longYear = longRow.querySelector<HTMLElement>(
        `[data-cy="${prefix}-result-year"]`,
      );
      if (!longOverview) throw new Error("long overview");
      if (!longYear) throw new Error("long year");
      if (!/1977/.test(longYear.textContent ?? "")) {
        throw new Error("long year text");
      }

      const style = win.getComputedStyle(longOverview);
      const styled = style as CSSStyleDeclaration & {
        webkitLineClamp?: string;
        lineClamp?: string;
      };
      const clamp = styled.webkitLineClamp || styled.lineClamp;
      if (String(clamp).trim() !== "2") {
        throw new Error("long overview line clamp");
      }
      const lineHeight = Number.parseFloat(style.lineHeight);
      if (!(lineHeight > 0)) throw new Error("long overview line height");
      const height = longOverview.getBoundingClientRect().height;
      if (height < lineHeight - 1) throw new Error("long overview min height");
      if (height > lineHeight * 2 + 2) {
        throw new Error("long overview max height");
      }
    },
    { prefix, longTitle: longSearchMovie.title },
  );
}

for (const [width, height] of layoutViewports) {
  test(`fits Add Movie search results inside the modal at ${width}x${height}`, async ({
    harness,
  }) => {
    const { page } = await harness.asUser("editor", {
      contextOptions: { viewport: { width, height } },
    });
    await mockJsonRoute(page, "**/api/movies/search*", {
      body: { results: [matrixMovie, longSearchMovie] },
    });
    await page.goto("/users/me/watch-list/add-movie");
    await waitForHydration(page);

    await page.locator('input[name="search"]').fill("star");
    const results = page.locator('[data-cy="add-movie-results"]');
    await expect(results).toBeVisible();
    await expect(results).toContainText(longSearchMovie.title);
    await assertSearchLayout(page, "add-movie");

    await page
      .locator('[data-cy="add-movie-result"]', {
        hasText: longSearchMovie.title,
      })
      .click();
    const selected = page.locator('[data-cy="add-movie-selected"]');
    await expect(selected).toBeVisible();
    await expect(selected).toContainText(longSearchMovie.title);
    await assertSearchLayout(page, "add-movie");
  });
}

for (const [width, height] of layoutViewports) {
  test(`fits Log Movie search results inside the modal at ${width}x${height}`, async ({
    harness,
  }) => {
    const { page } = await harness.asUser("editor", {
      contextOptions: { viewport: { width, height } },
    });
    await mockJsonRoute(page, "**/api/movies/search*", {
      body: { results: [matrixMovie, longSearchMovie] },
    });
    await page.goto(`/events/${TEST_EVENTS.active.slug}/log-movie`);
    await waitForHydration(page);

    await page.locator('input[name="search"]').fill("star");
    const results = page.locator('[data-cy="log-movie-results"]');
    await expect(results).toBeVisible();
    await expect(results).toContainText(longSearchMovie.title);
    await assertSearchLayout(page, "log-movie");

    await page
      .locator('[data-cy="log-movie-result"]', {
        hasText: longSearchMovie.title,
      })
      .click();
    const selected = page.locator('[data-cy="log-movie-selected"]');
    await expect(selected).toBeVisible();
    await expect(selected).toContainText(longSearchMovie.title);
    await assertSearchLayout(page, "log-movie");
  });
}

test("keeps Add Movie idle for empty and whitespace input and sends no request on client navigation", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);

  const searchRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/movies/search",
  );

  await page
    .locator('a[href="/users/me/watch-list/add-movie"]:visible')
    .first()
    .click();
  await page.waitForURL(
    (url) => url.pathname === "/users/me/watch-list/add-movie",
  );

  const idle = page.locator('[data-cy="add-movie-idle"]');
  await expect(idle).toBeVisible();
  await expect(idle).toContainText("Search by title to add a movie.");

  await page.locator('input[name="search"]').fill("   ");
  await expect(idle).toBeVisible();
  await expect(page.locator('[data-cy="add-movie-results"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(0);
});

test("shows Add Movie loading, results, no-results, and clear-to-idle", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await openAddMovie(page);

  const gate = createGate();
  const searchRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/movies/search",
  );
  await page.route("**/api/movies/search*", async (route) => {
    const search =
      new URL(route.request().url()).searchParams.get("search") ?? "";
    if (search === "matrix") {
      await gate.wait;
      await fulfillJson(route, 200, {
        results: [matrixMovie, matrixReloadedMovie],
      });
      return;
    }
    await fulfillJson(route, 200, { results: [] });
  });

  const input = page.locator('input[name="search"]');
  await input.fill("matrix");
  const loading = page.locator('[data-cy="add-movie-loading"]');
  await expect(loading).toBeVisible();
  gate.release();
  await expect(loading).toHaveCount(0);

  const results = page.locator('[data-cy="add-movie-results"]');
  await expect(results).toBeVisible();
  await expect(results).toContainText("The Matrix");
  await expect(results).toContainText("The Matrix Reloaded");
  await expect(page.locator('[data-cy="add-movie-idle"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-no-results"]')).toHaveCount(0);

  const countAfterResults = searchRequests.count();
  expect(countAfterResults).toBeGreaterThan(0);
  await input.fill("");
  await expect(page.locator('[data-cy="add-movie-idle"]')).toBeVisible();
  await expect(results).toHaveCount(0);
  await expect(loading).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterResults);

  await input.fill("zzzzzz");
  const noResults = page.locator('[data-cy="add-movie-no-results"]');
  await expect(noResults).toBeVisible();
  await expect(noResults).toContainText("No movies found for that title.");
  await expect(results).toHaveCount(0);
});

test("shows Add Movie search error, retries, and clears after error", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/movies\/search/i,
    "Expected 500 movie search failure during error/retry coverage",
  );
  const { page } = await harness.asUser("editor");
  await openAddMovie(page);

  let failSearch = true;
  const searchRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/movies/search",
  );
  await page.route("**/api/movies/search*", async (route) => {
    const search =
      new URL(route.request().url()).searchParams.get("search") ?? "";
    if (search === "matrix" && failSearch) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
    } else if (search === "matrix") {
      await fulfillJson(route, 200, { results: [matrixMovie] });
    } else {
      await fulfillJson(route, 200, { results: [] });
    }
  });

  const input = page.locator('input[name="search"]');
  const error = page.locator('[data-cy="add-movie-error"]');
  await input.fill("matrix");
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't search movies right now.");

  const countAfterError = searchRequests.count();
  expect(countAfterError).toBeGreaterThan(0);
  await input.fill("");
  const idle = page.locator('[data-cy="add-movie-idle"]');
  await expect(idle).toBeVisible();
  await expect(idle).toContainText("Search by title to add a movie.");
  await expect(page.locator('[data-cy="add-movie-results"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-loading"]')).toHaveCount(0);
  await expect(error).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterError);

  await input.fill("matrix");
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't search movies right now.");
  failSearch = false;
  await page.locator('[data-cy="add-movie-retry"]').click();
  const results = page.locator('[data-cy="add-movie-results"]');
  await expect(results).toBeVisible();
  await expect(results).toContainText("The Matrix");
  await expect(error).toHaveCount(0);

  const countAfterRetry = searchRequests.count();
  expect(countAfterRetry).toBeGreaterThan(countAfterError);
  await input.fill("");
  await expect(idle).toBeVisible();
  await expect(error).toHaveCount(0);
  await expect(results).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="add-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterRetry);
});

test("shows Add Movie null poster safely and displays submit errors", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 502.*\/api\/users\/me\/watch-list/i,
    "Expected 502 Add Movie submit failure",
  );
  const { page } = await harness.asUser("editor");
  await openAddMovie(page);
  await mockJsonRoute(page, "**/api/movies/search*", {
    body: { results: [matrixMovie, noPosterMovie] },
  });

  let addBody: unknown;
  let addCount = 0;
  await page.route(/\/api\/users\/me\/watch-list$/, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    addCount += 1;
    addBody = route.request().postDataJSON();
    await fulfillJson(route, 502, {
      statusCode: 502,
      statusMessage: "Movie data unavailable",
    });
  });

  await page.locator('input[name="search"]').fill("movie");
  const results = page.locator('[data-cy="add-movie-results"]');
  await expect(results).toContainText("The Matrix");
  await expect(results).toContainText("No Poster Movie");
  await expect(
    page.locator('[data-cy="add-movie-results"] li').nth(1).locator("img"),
  ).toHaveCount(0);
  await expect(
    page.locator(
      '[data-cy="add-movie-results"] img[src*="undefined"], [data-cy="add-movie-results"] img[src*="null"]',
    ),
  ).toHaveCount(0);

  await page
    .locator('[data-cy="add-movie-results"] button', { hasText: "The Matrix" })
    .click();
  const selected = page.locator('[data-cy="add-movie-selected"]');
  await expect(selected).toBeVisible();
  await expect(selected).toContainText("The Matrix");

  await page.getByRole("button", { name: "Add Movie" }).click();
  const submitError = page.locator('[data-cy="add-movie-submit-error"]');
  await expect(submitError).toBeVisible();
  await expect(submitError).toContainText(
    "Couldn't add this movie. Try again.",
  );
  expect(addCount).toBe(1);
  expect(addBody).toEqual({ moviedbId: 1 });
  await expect(page.locator("dialog")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Add Movie" })).toBeEnabled();
});

test("sends Add Movie success POST body and navigates to hash", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await openAddMovie(page);
  await mockJsonRoute(page, "**/api/movies/search*", {
    body: { results: [matrixMovie] },
  });

  let addBody: unknown;
  await page.route(/\/api\/users\/me\/watch-list$/, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    addBody = route.request().postDataJSON();
    await fulfillJson(route, 200, {
      result: { movie: { id: "movie-uuid-1" } },
    });
  });

  await page.locator('input[name="search"]').fill("matrix");
  await page
    .locator('[data-cy="add-movie-results"] button', { hasText: "The Matrix" })
    .click();
  const selected = page.locator('[data-cy="add-movie-selected"]');
  await expect(selected).toBeVisible();
  await expect(selected).toContainText("The Matrix");

  await page.getByRole("button", { name: "Add Movie" }).click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/users/me/watch-list" && url.hash === "#movie-uuid-1",
  );
  expect(addBody).toEqual({ moviedbId: 1 });
  const url = new URL(page.url());
  expect(url.pathname + url.hash).toBe("/users/me/watch-list#movie-uuid-1");
});

test("renders Log Movie search results and selection with the app DTO", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await openLogMovie(page);
  await mockJsonRoute(page, "**/api/movies/search*", {
    body: { results: [matrixMovie, noPosterMovie] },
  });

  await page.locator('input[name="search"]').fill("movie");
  const results = page.locator('[data-cy="log-movie-results"]');
  await expect(results).toContainText("The Matrix");
  await expect(results).toContainText("No Poster Movie");
  await expect(
    page.locator('[data-cy="log-movie-results"] li').nth(1).locator("img"),
  ).toHaveCount(0);
  await expect(
    page.locator(
      '[data-cy="log-movie-results"] img[src*="undefined"], [data-cy="log-movie-results"] img[src*="null"]',
    ),
  ).toHaveCount(0);

  await page
    .locator('[data-cy="log-movie-results"] button', { hasText: "The Matrix" })
    .click();
  const selected = page.locator('[data-cy="log-movie-selected"]');
  await expect(selected).toBeVisible();
  await expect(selected).toContainText("The Matrix");
});

test("covers Log Movie idle, whitespace, loading, trimmed query, no-results, and clear", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await openLogMovie(page);

  const gate = createGate();
  const requestedSearches: string[] = [];
  const searchRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/movies/search",
  );
  await page.route("**/api/movies/search*", async (route) => {
    const search =
      new URL(route.request().url()).searchParams.get("search") ?? "";
    requestedSearches.push(search);
    if (search === "matrix") {
      await gate.wait;
      await fulfillJson(route, 200, { results: [matrixMovie] });
      return;
    }
    await fulfillJson(route, 200, { results: [] });
  });

  const input = page.locator('input[name="search"]');
  const idle = page.locator('[data-cy="log-movie-idle"]');
  await expect(idle).toBeVisible();
  await expect(idle).toContainText("Search by title to log a movie.");

  await input.fill("   ");
  await expect(idle).toBeVisible();
  await expect(page.locator('[data-cy="log-movie-results"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(0);

  await input.fill(" matrix ");
  const loading = page.locator('[data-cy="log-movie-loading"]');
  await expect(loading).toBeVisible();
  gate.release();
  await expect(loading).toHaveCount(0);
  const results = page.locator('[data-cy="log-movie-results"]');
  await expect(results).toBeVisible();
  await expect(results).toContainText("The Matrix");
  await expect(idle).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-no-results"]')).toHaveCount(0);

  expect(requestedSearches.length).toBeGreaterThan(0);
  requestedSearches.forEach((value) => {
    expect(value).toBe(value.trim());
  });
  expect(requestedSearches).not.toContain(" matrix ");
  expect(requestedSearches).not.toContain("matrix ");
  expect(requestedSearches[requestedSearches.length - 1]).toBe("matrix");

  const countAfterResults = searchRequests.count();
  expect(countAfterResults).toBeGreaterThan(0);
  await input.fill("");
  await expect(idle).toBeVisible();
  await expect(results).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterResults);

  await input.fill("zzzzzz");
  const noResults = page.locator('[data-cy="log-movie-no-results"]');
  await expect(noResults).toBeVisible();
  await expect(noResults).toContainText(
    "No movies found for that title. Try another title.",
  );
  await expect(results).toHaveCount(0);
});

test("covers Log Movie search error, retry, and clear after error", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/movies\/search/i,
    "Expected 500 movie search failure during error/retry coverage",
  );
  const { page } = await harness.asUser("editor");
  await openLogMovie(page);

  let failSearch = true;
  const searchRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/movies/search",
  );
  await page.route("**/api/movies/search*", async (route) => {
    const search =
      new URL(route.request().url()).searchParams.get("search") ?? "";
    if (search === "matrix" && failSearch) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
    } else if (search === "matrix") {
      await fulfillJson(route, 200, { results: [matrixMovie] });
    } else {
      await fulfillJson(route, 200, { results: [] });
    }
  });

  const input = page.locator('input[name="search"]');
  const error = page.locator('[data-cy="log-movie-error"]');
  await input.fill("matrix");
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't search movies right now.");

  const countAfterError = searchRequests.count();
  expect(countAfterError).toBeGreaterThan(0);
  await input.fill("");
  const idle = page.locator('[data-cy="log-movie-idle"]');
  await expect(idle).toBeVisible();
  await expect(idle).toContainText("Search by title to log a movie.");
  await expect(page.locator('[data-cy="log-movie-results"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-loading"]')).toHaveCount(0);
  await expect(error).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterError);

  await input.fill("matrix");
  await expect(error).toBeVisible();
  await expect(error).toContainText("Couldn't search movies right now.");
  failSearch = false;
  await page.locator('[data-cy="log-movie-retry"]').click();
  const results = page.locator('[data-cy="log-movie-results"]');
  await expect(results).toBeVisible();
  await expect(results).toContainText("The Matrix");
  await expect(error).toHaveCount(0);

  const countAfterRetry = searchRequests.count();
  expect(countAfterRetry).toBeGreaterThan(countAfterError);
  await input.fill("");
  await expect(idle).toBeVisible();
  await expect(error).toHaveCount(0);
  await expect(results).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-loading"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="log-movie-no-results"]')).toHaveCount(0);
  expect(searchRequests.count()).toBe(countAfterRetry);
});

test("keeps Log Movie selection and failed log submit alert in modal", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/movies\/log/i,
    "Expected 500 Log Movie submit failure",
  );
  const { page } = await harness.asUser("editor");
  await openLogMovie(page);
  await mockJsonRoute(page, "**/api/movies/search*", {
    body: { results: [matrixMovie] },
  });

  let logBody: unknown;
  await page.route(/\/api\/movies\/log$/, async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    logBody = route.request().postDataJSON();
    await fulfillJson(route, 500, {
      statusCode: 500,
      statusMessage: "Internal Server Error",
    });
  });

  await page.locator('input[name="search"]').fill("matrix");
  await page
    .locator('[data-cy="log-movie-results"] button', { hasText: "The Matrix" })
    .click();
  const selected = page.locator('[data-cy="log-movie-selected"]');
  await expect(selected).toBeVisible();
  await expect(selected).toContainText("The Matrix");

  await page.getByRole("button", { name: "Log Movie" }).click();
  const submitError = page.locator('[data-cy="log-movie-submit-error"]');
  await expect(submitError).toBeVisible();
  await expect(submitError).toContainText(
    "Couldn't log this movie. Try again.",
  );
  expect(new URL(page.url()).pathname).toBe(
    `/events/${TEST_EVENTS.active.slug}/log-movie`,
  );
  expect(logBody).toEqual({
    moviedbId: 1,
    eventSlug: TEST_EVENTS.active.slug,
  });
  await expect(page.getByRole("button", { name: "Log Movie" })).toBeEnabled();
  await expect(page.locator("dialog")).toHaveCount(1);
});

test("renders What to Watch null poster/backdrop without broken images", async ({
  harness,
}) => {
  const db = getDb();
  await db.query('delete from "UserWatchListMovie" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
  await db.query('delete from "MovieViewing" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);

  const movieId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const watchListId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
  await db.query(
    `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, now(), now(), $2, $3, $4, $5, $6, $7, null, null, $8, ARRAY[]::text[], now())`,
    [
      movieId,
      990001,
      "No Poster Movie",
      "No image",
      "No tagline",
      "2020-01-01",
      90,
      5,
    ],
  );
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [watchListId, TEST_USERS.viewer.id, movieId, TEST_EVENTS.active.id],
  );

  const { page } = await harness.asUser("viewer");
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const cards = page.locator('[data-cy="what-to-watch-card"]');
  await expect(cards).toHaveCount(1);
  await expect(cards).toBeVisible();
  await expect(cards).toContainText("No Poster Movie");
  await expect(cards.locator("figure img")).toHaveCount(0);
  await expect(
    cards.locator('img[src*="undefined"], img[src*="null"]'),
  ).toHaveCount(0);
});

test("renders a MovieCard with null poster without broken image", async ({
  harness,
}) => {
  const db = getDb();
  const movieId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const watchListId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
  await db.query(
    `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, now(), now(), $2, $3, $4, $5, $6, $7, null, null, $8, ARRAY[]::text[], now())`,
    [
      movieId,
      990002,
      "No Poster Movie",
      "No image",
      "No tagline",
      "2020-01-01",
      90,
      5,
    ],
  );
  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [watchListId, TEST_USERS.editor.id, movieId, TEST_EVENTS.active.id],
  );

  const { page } = await harness.asUser("editor");
  await page.goto("/users/me/watch-list");
  await waitForHydration(page);

  await expect(
    page.getByText("Remove No Poster Movie", { exact: false }),
  ).toHaveCount(1);
  await expect(
    page.locator(
      'img[src*="undefined"], img[src*="null"], img[src="/null"], img[src="/undefined"]',
    ),
  ).toHaveCount(0);
});
