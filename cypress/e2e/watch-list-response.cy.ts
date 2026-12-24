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
      row("movie-d", "user-5", null),
      row("movie-c", "user-3", 5),
      row("movie-b", "user-2", 9),
      row("movie-a", "user-1", 1),
      row("movie-a", "user-4", 1),
    ];

    const result = buildWatchListResponse(true, rows);

    expect(result.hasActiveEvent).to.equal(true);
    expect(Object.keys(result.results)).to.deep.equal([
      "movie-a",
      "movie-b",
      "movie-c",
      "movie-d",
    ]);
    expect(result.results["movie-a"]).to.deep.equal({
      id: "movie-a-user-1",
      movieId: "movie-a",
      movie: { id: "movie-a", title: "movie-a", voteAverage: 1 },
      users: [{ id: "user-1" }, { id: "user-4" }],
    });
    expect(result.results["movie-b"]).to.deep.equal({
      id: "movie-b-user-2",
      movieId: "movie-b",
      movie: { id: "movie-b", title: "movie-b", voteAverage: 9 },
      users: [{ id: "user-2" }],
    });
    expect(result.results["movie-c"]).to.deep.equal({
      id: "movie-c-user-3",
      movieId: "movie-c",
      movie: { id: "movie-c", title: "movie-c", voteAverage: 5 },
      users: [{ id: "user-3" }],
    });
    expect(result.results["movie-d"]).to.deep.equal({
      id: "movie-d-user-5",
      movieId: "movie-d",
      movie: { id: "movie-d", title: "movie-d", voteAverage: null },
      users: [{ id: "user-5" }],
    });
    expect(buildWatchListResponse(false, rows)).to.deep.equal({
      results: {},
      hasActiveEvent: false,
    });
  });
});
