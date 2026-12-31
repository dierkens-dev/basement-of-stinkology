import { describe, expect, it } from "vitest";
import {
  parseWatchProvidersCache,
  sanitizeWatchProviderLink,
  sanitizeWatchProviderLogoPath,
  toMovieWatchProvidersDto,
} from "~/features/movies";

const fetchedAt = new Date("2026-12-31T02:00:00.000Z");

const validCache = {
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
  ],
};

describe("watch provider sanitizers and cache parser", () => {
  it("accepts only absolute https links and safe root-relative logo paths", () => {
    expect(sanitizeWatchProviderLink(" https://www.justwatch.com/us ")).toBe(
      "https://www.justwatch.com/us",
    );
    for (const value of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "http://example.com/watch",
      "//evil.example/watch",
      "https:\\\\evil.example",
      "not a url",
      null,
      42,
    ]) {
      expect(sanitizeWatchProviderLink(value)).toBeNull();
    }

    expect(sanitizeWatchProviderLogoPath("/provider/logo.jpg")).toBe(
      "/provider/logo.jpg",
    );
    for (const value of [
      "provider/logo.jpg",
      "/../secret.jpg",
      "/a/../b.jpg",
      "//evil.example/logo.jpg",
      "https://image.tmdb.org/logo.jpg",
      "/a\\b.jpg",
      "/a b.jpg",
      null,
      42,
    ]) {
      expect(sanitizeWatchProviderLogoPath(value)).toBeNull();
    }
  });

  it("parses valid cached JSON and sanitizes structurally valid unsafe link and logo values", () => {
    expect(parseWatchProvidersCache(validCache)).toEqual(validCache);
    expect(
      parseWatchProvidersCache({
        ...validCache,
        link: "javascript:alert(1)",
        groups: [
          {
            category: "rent",
            providers: [
              {
                id: 2,
                name: "Apple TV",
                logoPath: "/../bad.jpg",
                displayPriority: null,
              },
            ],
          },
        ],
      }),
    ).toEqual({
      link: null,
      groups: [
        {
          category: "rent",
          providers: [
            {
              id: 2,
              name: "Apple TV",
              logoPath: null,
              displayPriority: null,
            },
          ],
        },
      ],
    });
  });

  it("returns null for malformed cache structures", () => {
    const malformed = [
      null,
      "cache",
      [],
      {},
      { link: 12, groups: [] },
      { link: null, groups: {} },
      { link: null, groups: [null] },
      { link: null, groups: [{ category: "other", providers: [] }] },
      { link: null, groups: [{ category: "stream", providers: {} }] },
      { link: null, groups: [{ category: "stream", providers: [null] }] },
      {
        link: null,
        groups: [
          {
            category: "stream",
            providers: [
              {
                id: 0,
                name: "Netflix",
                logoPath: "/n.jpg",
                displayPriority: 1,
              },
            ],
          },
        ],
      },
      {
        link: null,
        groups: [
          {
            category: "stream",
            providers: [
              {
                id: 8,
                name: "",
                logoPath: "/n.jpg",
                displayPriority: 1,
              },
            ],
          },
        ],
      },
      {
        link: null,
        groups: [
          {
            category: "stream",
            providers: [
              {
                id: 8,
                name: "Netflix",
                logoPath: 12,
                displayPriority: 1,
              },
            ],
          },
        ],
      },
      {
        link: null,
        groups: [
          {
            category: "stream",
            providers: [
              {
                id: 8,
                name: "Netflix",
                logoPath: "/n.jpg",
                displayPriority: "1",
              },
            ],
          },
        ],
      },
    ];
    for (const value of malformed) {
      expect(parseWatchProvidersCache(value)).toBeNull();
    }
  });
});

describe("toMovieWatchProvidersDto", () => {
  const row = {
    watchProvidersJson: validCache,
    watchProvidersRegion: "US",
    watchProvidersFetchedAt: fetchedAt,
  };

  it("maps available cached groups with w92 logos and no raw fields", () => {
    const dto = toMovieWatchProvidersDto(row, "US");
    expect(dto).toEqual({
      status: "available",
      region: "US",
      link: "https://www.justwatch.com/us/movie/heat",
      groups: [
        {
          category: "stream",
          providers: [
            {
              id: 8,
              name: "Netflix",
              logo: "https://image.tmdb.org/t/p/w92/n.jpg",
              displayPriority: 1,
            },
          ],
        },
      ],
    });
    expect(dto).not.toHaveProperty("watchProvidersJson");
    expect(dto).not.toHaveProperty("watchProvidersRegion");
    expect(dto).not.toHaveProperty("watchProvidersFetchedAt");
  });

  it("maps successful empty groups to unavailable", () => {
    expect(
      toMovieWatchProvidersDto(
        {
          watchProvidersJson: { link: null, groups: [] },
          watchProvidersRegion: "US",
          watchProvidersFetchedAt: fetchedAt,
        },
        "US",
      ),
    ).toEqual({
      status: "unavailable",
      region: "US",
      link: null,
      groups: [],
    });
  });

  it("filters zero-provider groups and maps all-empty groups to unavailable with null link", () => {
    expect(
      toMovieWatchProvidersDto(
        {
          watchProvidersJson: {
            link: "https://www.justwatch.com/us/movie/heat",
            groups: [{ category: "stream", providers: [] }],
          },
          watchProvidersRegion: "US",
          watchProvidersFetchedAt: fetchedAt,
        },
        "US",
      ),
    ).toEqual({
      status: "unavailable",
      region: "US",
      link: null,
      groups: [],
    });

    expect(
      toMovieWatchProvidersDto(
        {
          watchProvidersJson: {
            link: "https://www.justwatch.com/us/movie/heat",
            groups: [
              { category: "stream", providers: [] },
              {
                category: "rent",
                providers: [
                  {
                    id: 2,
                    name: "Apple TV",
                    logoPath: "/a.jpg",
                    displayPriority: 1,
                  },
                ],
              },
            ],
          },
          watchProvidersRegion: "US",
          watchProvidersFetchedAt: fetchedAt,
        },
        "US",
      ),
    ).toEqual({
      status: "available",
      region: "US",
      link: "https://www.justwatch.com/us/movie/heat",
      groups: [
        {
          category: "rent",
          providers: [
            {
              id: 2,
              name: "Apple TV",
              logo: "https://image.tmdb.org/t/p/w92/a.jpg",
              displayPriority: 1,
            },
          ],
        },
      ],
    });
  });

  it("maps missing, unfetched, mismatched, or malformed caches to unknown", () => {
    for (const input of [
      {
        watchProvidersJson: null,
        watchProvidersRegion: null,
        watchProvidersFetchedAt: null,
      },
      {
        watchProvidersJson: validCache,
        watchProvidersRegion: "US",
        watchProvidersFetchedAt: null,
      },
      {
        watchProvidersJson: validCache,
        watchProvidersRegion: "GB",
        watchProvidersFetchedAt: fetchedAt,
      },
      {
        watchProvidersJson: { bad: true },
        watchProvidersRegion: "US",
        watchProvidersFetchedAt: fetchedAt,
      },
    ]) {
      expect(toMovieWatchProvidersDto(input, "US")).toEqual({
        status: "unknown",
        region: "US",
        link: null,
        groups: [],
      });
    }
  });
});
