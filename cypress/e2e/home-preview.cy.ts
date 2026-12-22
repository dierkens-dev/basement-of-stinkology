/// <reference types="cypress" />

import { buildHomePreview } from "../../src/features/movies/home-preview";

const previewFixture = {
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
        poster: "/m1.jpg",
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
        poster: "/m2.jpg",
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
        poster: "/m3.jpg",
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
        poster: "/m4.jpg",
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
        poster: "/w.jpg",
        releaseDate: "2019-01-01",
        _count: { movieViewing: 2 },
      },
    },
  },
};

describe("Home preview transform", () => {
  it("strips full member records and limits to 3 unwatched movies", () => {
    const result = buildHomePreview(previewFixture);

    expect(result).to.deep.equal([
      {
        movieId: "m1",
        title: "Movie One",
        poster: "/m1.jpg",
        releaseDate: "2020-01-01",
        interestedCount: 2,
      },
      {
        movieId: "m2",
        title: "Movie Two",
        poster: "/m2.jpg",
        releaseDate: "2021-01-01",
        interestedCount: 1,
      },
      {
        movieId: "m3",
        title: "Movie Three",
        poster: "/m3.jpg",
        releaseDate: "2022-01-01",
        interestedCount: 1,
      },
    ]);
    const serialized = JSON.stringify(result);
    expect(serialized).not.to.contain("hidden");
    expect(serialized).not.to.contain("email");
    expect(serialized).not.to.contain("role");
    expect(serialized).not.to.contain("users");
    expect(serialized).not.to.contain("Movie Four");
    expect(serialized).not.to.contain("Watched Movie");
  });

  it("filters watched movies before slicing to 3", () => {
    const result = buildHomePreview({
      results: {
        watched: previewFixture.results.watched,
        m1: previewFixture.results.m1,
        m2: previewFixture.results.m2,
        m3: previewFixture.results.m3,
        m4: previewFixture.results.m4,
      },
    });

    expect(result.map((item) => item.movieId)).to.deep.equal([
      "m1",
      "m2",
      "m3",
    ]);
  });

  it("returns an empty list for empty results", () => {
    expect(buildHomePreview({ results: {} })).to.deep.equal([]);
  });

  it("normalizes missing poster and releaseDate to null", () => {
    expect(
      buildHomePreview({
        results: {
          bare: {
            movieId: "bare",
            users: [{ id: "u1" }],
            movie: {
              id: "bare",
              title: "Bare Movie",
              _count: { movieViewing: 0 },
            },
          },
        },
      }),
    ).to.deep.equal([
      {
        movieId: "bare",
        title: "Bare Movie",
        poster: null,
        releaseDate: null,
        interestedCount: 1,
      },
    ]);
  });
});
