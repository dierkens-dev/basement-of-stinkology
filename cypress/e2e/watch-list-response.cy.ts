/// <reference types="cypress" />

import {
  buildWatchListResponse,
  loadWatchListMovies,
} from "../../src/features/watch-lists/watch-list-response";

const row = (movieId: string, userId: string, voteAverage: unknown) => ({
  id: `${movieId}-${userId}`,
  movieId,
  user: { id: userId },
  movie: { id: movieId, title: movieId, voteAverage },
});

describe("Watch list response builder", () => {
  it("returns the empty 200 shape without querying rows when no active event exists", async () => {
    let rowLookupCalls = 0;

    const result = await loadWatchListMovies(
      async () => null,
      async () => {
        rowLookupCalls += 1;
        return [];
      },
    );

    expect(result).to.deep.equal({ results: {}, hasActiveEvent: false });
    expect(rowLookupCalls).to.equal(0);
  });

  it("returns empty results with hasActiveEvent true for an active event with no rows", async () => {
    const requestedEventIds: string[] = [];

    const result = await loadWatchListMovies(
      async () => ({ eventId: "e1" }),
      async (eventId) => {
        requestedEventIds.push(eventId);
        return [];
      },
    );

    expect(requestedEventIds).to.deep.equal(["e1"]);
    expect(result).to.deep.equal({ results: {}, hasActiveEvent: true });
  });

  it("groups rows by movie and preserves user count and vote average sorting", () => {
    const rows = [
      row("movie-a", "user-1", 1),
      row("movie-b", "user-2", 9),
      row("movie-c", "user-3", 5),
      row("movie-a", "user-4", 1),
      row("movie-d", "user-5", null),
    ];

    const result = buildWatchListResponse(true, rows);

    expect(result.hasActiveEvent).to.equal(true);
    expect(Object.keys(result.results)).to.deep.equal([
      "movie-a",
      "movie-b",
      "movie-c",
      "movie-d",
    ]);
    expect(result.results["movie-a"].users).to.deep.equal([
      { id: "user-1" },
      { id: "user-4" },
    ]);
    expect(result.results["movie-a"].movie).to.deep.equal({
      id: "movie-a",
      title: "movie-a",
      voteAverage: 1,
    });
    expect(buildWatchListResponse(false, rows)).to.deep.equal({
      results: {},
      hasActiveEvent: false,
    });
  });
});
