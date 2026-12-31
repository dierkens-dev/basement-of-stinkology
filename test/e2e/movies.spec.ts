import { getDb } from "./support/db";
import { TEST_USERS } from "./support/fixtures-data";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";
import { getWiremockRequests } from "./support/wiremock";

test("movie search and add uses stubbed TMDB and persists", async ({
  harness,
}, testInfo) => {
  allowBrowserMessage(
    testInfo,
    /Hydration completed but contains mismatches/,
    "Pre-existing watch-list hash new-badge hydration mismatch after Add Movie external reload; tracked as follow-up candidate",
  );
  const { page } = await harness.asUser("editor");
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
    'select id, title, overview, runtime, genres from "Movie" where "themoviedbId" = $1',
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
  const watchList = await db.query(
    'select id from "UserWatchListMovie" where "userId" = $1 and "movieId" = $2',
    [TEST_USERS.editor.id, movie.id],
  );
  expect(watchList.rows).toHaveLength(1);

  const requests = await getWiremockRequests();
  const paths = requests.map((entry) => entry.request.url);
  expect(paths.some((url) => url.includes("/3/search/movie"))).toBe(true);
  expect(paths.some((url) => url.includes("/3/movie/103"))).toBe(true);
});
