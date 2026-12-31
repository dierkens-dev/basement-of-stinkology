import { describe, expect, it } from "vitest";
import { buildMovieRefreshToast } from "~/features/movies";
import type { MovieRefreshResult } from "~/features/movies";

function makeResult(
  overrides: Partial<MovieRefreshResult> & {
    watchProviders?: MovieRefreshResult["watchProviders"];
  } = {},
): MovieRefreshResult {
  const { watchProviders, ...core } = overrides;
  return {
    checked: 0,
    updated: 0,
    failed: [],
    deferred: 0,
    ...core,
    ...(watchProviders === undefined
      ? {}
      : { watchProviders }),
  } as MovieRefreshResult;
}

describe("buildMovieRefreshToast", () => {
  it("shows the existing up-to-date toast when both core and providers are empty", () => {
    expect(
      buildMovieRefreshToast(
        makeResult({
          watchProviders: { checked: 0, updated: 0, failed: [], deferred: 0 },
        }),
      ),
    ).toEqual({
      title: "Movie data is up to date",
      message: "No stale movies to refresh.",
    });
  });

  it("shows provider-only success when core is up to date", () => {
    expect(
      buildMovieRefreshToast(
        makeResult({
          watchProviders: { checked: 2, updated: 2, failed: [], deferred: 0 },
        }),
      ),
    ).toEqual({
      title: "Streaming availability refreshed",
      message: "2 updated.",
    });
  });

  it("shows provider-only failure and deferral counts with retry guidance", () => {
    expect(
      buildMovieRefreshToast(
        makeResult({
          watchProviders: {
            checked: 3,
            updated: 0,
            failed: [{ tmdbId: 1, reason: "unavailable" }],
            deferred: 2,
          },
        }),
      ),
    ).toEqual({
      title: "Streaming availability refresh finished",
      message:
        "0 updated, 1 failed, 2 deferred. Refresh again to continue.",
    });
  });

  it("appends provider counts to existing core refresh messages", () => {
    expect(
      buildMovieRefreshToast(
        makeResult({
          checked: 2,
          updated: 2,
          watchProviders: {
            checked: 2,
            updated: 1,
            failed: [{ tmdbId: 2, reason: "save_failed" }],
            deferred: 0,
          },
        }),
      ),
    ).toEqual({
      title: "Movie data refreshed",
      message:
        "2 movies updated. Streaming availability: 1 updated, 1 failed.",
    });

    expect(
      buildMovieRefreshToast(
        makeResult({
          checked: 3,
          updated: 1,
          failed: [{ tmdbId: 1, reason: "unavailable" }],
          deferred: 1,
          watchProviders: {
            checked: 3,
            updated: 1,
            failed: [{ tmdbId: 2, reason: "invalid_response" }],
            deferred: 2,
          },
        }),
      ),
    ).toEqual({
      title: "Movie refresh finished",
      message:
        "1 updated, 1 failed, 1 deferred. Refresh again to continue. Streaming availability: 1 updated, 1 failed, 2 deferred.",
    });

    expect(
      buildMovieRefreshToast(
        makeResult({
          checked: 1,
          updated: 1,
          watchProviders: { checked: 1, updated: 1, failed: [], deferred: 0 },
        }),
      ),
    ).toEqual({
      title: "Movie data refreshed",
      message: "1 movie updated. Streaming availability: 1 updated.",
    });
  });

  it("treats a missing legacy watchProviders field as all-zero counts", () => {
    expect(
      buildMovieRefreshToast(
        makeResult({ checked: 2, updated: 2 }),
      ),
    ).toEqual({
      title: "Movie data refreshed",
      message: "2 movies updated.",
    });
  });
});
