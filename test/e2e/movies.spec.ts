import { getDb } from "./support/db";
import { TEST_USERS } from "./support/fixtures-data";
import { expect, test, waitForHydration } from "./support/test";
import { getWiremockRequests } from "./support/wiremock";

test("movie search and add uses stubbed TMDB and persists", async ({
  harness,
}) => {
  const { context, page } = await harness.asUser("editor");
  await page.goto("/users/me/watch-list/add-movie");
  await waitForHydration(page);
  await page.locator('input[name="search"]').fill("matrix");
  await expect(page.locator('[data-cy="add-movie-results"]')).toContainText(
    "Fake Search Movie",
  );
  await page.locator('[data-cy="add-movie-result"]').first().click();
  await page.getByRole("button", { name: "Add Movie" }).click();
  await page.waitForURL((url) => url.pathname === "/users/me/watch-list");

  const db = getDb();
  const movieResult = await db.query(
    'select id, title, overview, runtime, genres, "watchProvidersRegion", "watchProvidersFetchedAt", "watchProvidersJson" from "Movie" where "themoviedbId" = $1',
    [103],
  );
  expect(movieResult.rows).toHaveLength(1);
  const movie = movieResult.rows[0] as {
    id: string;
    title: string;
    overview: string;
    runtime: number;
    genres: string[];
  };
  expect(movie).toMatchObject({
    title: "Fake Search Movie",
    runtime: 101,
    genres: ["Fixture Genre"],
  });
  expect(movie.overview).toContain("Search fixture overview");
  const movieWithProviders = movieResult.rows[0] as {
    watchProvidersRegion: string | null;
    watchProvidersFetchedAt: Date | null;
    watchProvidersJson: unknown;
  };
  expect(movieWithProviders.watchProvidersRegion).toBe("US");
  expect(movieWithProviders.watchProvidersFetchedAt).not.toBeNull();
  expect(movieWithProviders.watchProvidersJson).toMatchObject({
    link: "https://www.justwatch.com/us/movie/fake-search-movie",
    groups: [
      {
        category: "stream",
        providers: [
          {
            id: 8,
            name: "Netflix",
            logoPath: "/netflix.jpg",
            displayPriority: 1,
          },
        ],
      },
    ],
  });
  const watchList = await db.query(
    'select id from "UserWatchListMovie" where "userId" = $1 and "movieId" = $2',
    [TEST_USERS.editor.id, movie.id],
  );
  expect(watchList.rows).toHaveLength(1);

  const requests = await getWiremockRequests();
  const paths = requests.map((entry) => entry.request.url);
  expect(
    paths.some(
      (url) => url.includes("/3/search/movie") && url.includes("query=matrix"),
    ),
  ).toBe(true);
  expect(paths.some((url) => url.includes("/3/movie/103"))).toBe(true);
  expect(
    paths.some((url) => url.includes("/3/movie/103/watch/providers")),
  ).toBe(true);

  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);
  const whatToWatchCard = page.locator('[data-cy="what-to-watch-card"]', {
    hasText: "Fake Search Movie",
  });
  await expect(whatToWatchCard).toHaveCount(1);
  await expect(whatToWatchCard).toContainText("Fake Search Movie");

  const duplicateResponse = await context.request.post(
    "/api/users/me/watch-list",
    { data: { moviedbId: 103 } },
  );
  expect(duplicateResponse.status()).toBe(200);
  const watchListAfterDuplicate = await db.query(
    'select id from "UserWatchListMovie" where "userId" = $1 and "movieId" = $2',
    [TEST_USERS.editor.id, movie.id],
  );
  expect(watchListAfterDuplicate.rows).toHaveLength(1);

  await page.reload();
  await waitForHydration(page);
  await expect(whatToWatchCard).toHaveCount(1);
  await expect(whatToWatchCard).toContainText("Fake Search Movie");
});
