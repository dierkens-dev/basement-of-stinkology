import { getDb } from "./support/db";
import { expect, test, waitForHydration } from "./support/test";

const HEAT_TMDB_ID = 102;

async function setHeatProviders(
  cache: unknown,
  options: { region?: string | null; fetchedAt?: "now" | null } = {},
) {
  const db = getDb();
  const region = options.region === undefined ? "US" : options.region;
  const fetchedAt = options.fetchedAt === undefined ? "now" : options.fetchedAt;
  await db.query(
    `update "Movie"
     set "watchProvidersJson" = $1::jsonb,
         "watchProvidersRegion" = $2,
         "watchProvidersFetchedAt" = $3,
         "watchProvidersRefreshAttemptedAt" = now()
     where "themoviedbId" = $4`,
    [
      cache === null ? null : JSON.stringify(cache),
      region,
      fetchedAt === null ? null : new Date("2026-12-31T02:00:00.000Z"),
      HEAT_TMDB_ID,
    ],
  );
}

const availableCache = {
  link: "https://www.justwatch.com/us/movie/heat",
  groups: [
    {
      category: "stream",
      providers: [
        {
          id: 8,
          name: "Netflix",
          logoPath: "/n.jpg",
          displayPriority: 1,
        },
      ],
    },
    {
      category: "rent",
      providers: [
        {
          id: 2,
          name: "Apple TV",
          logoPath: "/a.jpg",
          displayPriority: 2,
        },
      ],
    },
    {
      category: "buy",
      providers: [
        {
          id: 10,
          name: "Amazon Video",
          logoPath: null,
          displayPriority: 3,
        },
      ],
    },
    {
      category: "free",
      providers: [
        {
          id: 99,
          name: "Free TV",
          logoPath: "/f.jpg",
          displayPriority: 4,
        },
      ],
    },
  ],
};

test("shows available provider groups, logos, link, and one attribution block", async ({
  harness,
}) => {
  await setHeatProviders(availableCache);
  const { page } = await harness.asUser("viewer");
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Heat");
  await expect(card.locator('[data-cy="watch-providers"]')).toHaveCount(1);

  const groups = card.locator('[data-cy="watch-providers-group"]');
  await expect(groups).toHaveCount(4);
  expect(
    await groups.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-category")),
    ),
  ).toEqual(["stream", "rent", "buy", "free"]);
  await expect(groups.nth(0)).toContainText("Stream");
  await expect(groups.nth(0)).toContainText("Netflix");
  await expect(groups.nth(1)).toContainText("Rent");
  await expect(groups.nth(1)).toContainText("Apple TV");
  await expect(groups.nth(2)).toContainText("Buy");
  await expect(groups.nth(2)).toContainText("Amazon Video");
  await expect(groups.nth(3)).toContainText("Free");
  await expect(groups.nth(3)).toContainText("Free TV");

  await expect(
    card.locator('img[alt="Netflix logo"]'),
  ).toHaveAttribute("src", "https://image.tmdb.org/t/p/w92/n.jpg");
  await expect(
    card.locator('img[alt="Free TV logo"]'),
  ).toHaveAttribute("src", "https://image.tmdb.org/t/p/w92/f.jpg");
  await expect(card.locator('img[alt="Amazon Video logo"]')).toHaveCount(0);

  const link = card.locator('[data-cy="watch-providers-link"]');
  await expect(link).toHaveAttribute(
    "href",
    "https://www.justwatch.com/us/movie/heat",
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  const attribution = page.locator('[data-cy="watch-providers-attribution"]');
  await expect(attribution).toHaveCount(1);
  await expect(attribution).toContainText(
    "Streaming availability data provided by JustWatch",
  );
  await expect(attribution).toContainText(
    "This product uses the TMDB API but is not endorsed or certified by TMDB.",
  );
  await expect(
    attribution.locator('a[href="https://www.justwatch.com/"]'),
  ).toHaveAttribute("target", "_blank");
  await expect(
    attribution.locator('a[href="https://www.justwatch.com/"]'),
  ).toHaveAttribute("rel", "noopener noreferrer");
  await expect(
    attribution.locator('a[href="https://www.themoviedb.org/"]'),
  ).toHaveAttribute("target", "_blank");
  await expect(
    card.locator('[data-cy="watch-providers-attribution"]'),
  ).toHaveCount(0);
});

test("shows unavailable state while keeping card and editor controls", async ({
  harness,
}) => {
  await setHeatProviders({ link: null, groups: [] });
  const { page } = await harness.asUser("editor");
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toContainText("Heat");
  await expect(card.locator('[data-cy="what-to-watch-add"]')).toBeVisible();
  await expect(
    card.locator('[data-cy="watch-providers-unavailable"]'),
  ).toContainText("No streaming options found in US.");
  await expect(card.locator('[data-cy="watch-providers-group"]')).toHaveCount(0);
  await expect(card.locator('[data-cy="watch-provider"]')).toHaveCount(0);
  await expect(card.locator('[data-cy="watch-providers-link"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="watch-providers-attribution"]'),
  ).toHaveCount(1);

  await setHeatProviders({
    link: "https://www.justwatch.com/us/movie/heat",
    groups: [{ category: "stream", providers: [] }],
  });
  await page.reload();
  await waitForHydration(page);
  await expect(card).toContainText("Heat");
  await expect(
    card.locator('[data-cy="watch-providers-unavailable"]'),
  ).toContainText("No streaming options found in US.");
  await expect(card.locator('[data-cy="watch-providers-group"]')).toHaveCount(0);
  await expect(card.locator('[data-cy="watch-provider"]')).toHaveCount(0);
  await expect(card.locator('[data-cy="watch-providers-link"]')).toHaveCount(0);
  await expect(
    page.locator('[data-cy="watch-providers-attribution"]'),
  ).toHaveCount(1);
});

test("shows unknown state for malformed cached data without breaking the card", async ({
  harness,
}) => {
  await setHeatProviders({ bad: true });
  const { page } = await harness.asUser("viewer");
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toContainText("Heat");
  await expect(card).toContainText("Crime");
  await expect(card.locator('[data-cy="what-to-watch-add"]')).toHaveCount(0);
  await expect(
    card.locator('[data-cy="watch-providers-unknown"]'),
  ).toContainText("Where to watch data isn't available yet.");
  await expect(card.locator('[data-cy="watch-providers-group"]')).toHaveCount(0);
  await expect(card.locator('[data-cy="watch-provider"]')).toHaveCount(0);
});

test("defaults legacy responses without watchProviders to unknown and stays responsive", async ({
  harness,
}) => {
  const { page } = await harness.asUser("viewer");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/install");
  await waitForHydration(page);
  await page.route("**/api/watch-lists/movies", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as {
      results?: Record<string, { movie?: Record<string, unknown> }>;
    };
    for (const item of Object.values(body.results ?? {})) {
      if (item?.movie) {
        delete item.movie.watchProviders;
      }
    }
    await route.fulfill({ response, json: body });
  });
  await page.locator('a[href="/movies/what-to-watch"]:visible').first().click();
  await page.waitForURL("**/movies/what-to-watch");

  const card = page.locator('[data-cy="what-to-watch-card"]');
  await expect(card).toContainText("Heat");
  await expect(
    card.locator('[data-cy="watch-providers-unknown"]'),
  ).toContainText("Where to watch data isn't available yet.");
  await page.unroute("**/api/watch-lists/movies");

  await setHeatProviders({
    link: "https://www.justwatch.com/us/movie/heat",
    groups: [
      {
        category: "stream",
        providers: [
          {
            id: 8,
            name: "A Very Long Streaming Provider Name That Should Wrap On Narrow Screens",
            logoPath: "/n.jpg",
            displayPriority: 1,
          },
        ],
      },
    ],
  });
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/movies/what-to-watch");
    await waitForHydration(page);
    await expect(card).toContainText("Heat");
    await expect(
      card.locator('[data-cy="watch-providers-group"]'),
    ).toBeVisible();
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        rootScrollWidth: root.scrollWidth,
        rootClientWidth: root.clientWidth,
        bodyScrollWidth: document.body.scrollWidth,
      };
    });
    expect(overflow.rootScrollWidth).toBeLessThanOrEqual(
      overflow.rootClientWidth + 1,
    );
    expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(
      overflow.rootClientWidth + 1,
    );
  }
});

test("hides provider attribution when no visible cards exist", async ({
  harness,
}) => {
  await getDb().query('delete from "UserWatchListMovie"');
  const { page } = await harness.asUser("viewer");
  await page.goto("/movies/what-to-watch");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="what-to-watch-empty"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="watch-providers-attribution"]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="watch-providers"]')).toHaveCount(0);
});
