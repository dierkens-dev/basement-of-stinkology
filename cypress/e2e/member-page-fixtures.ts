export type InterceptHandler = (req: {
  query: Record<string, string | string[] | undefined>;
  reply: (response: unknown) => void;
}) => void | Promise<void>;

export const matrixMovie = {
  tmdbId: 1,
  title: "The Matrix",
  poster: "https://image.tmdb.org/t/p/w185/m.jpg",
  overview: "Neo",
  releaseDate: "1999-03-31",
};

export const noPosterMovie = {
  tmdbId: 2,
  title: "No Poster Movie",
  poster: null,
  overview: "No image",
  releaseDate: null,
};

export const activeEventFixture = {
  data: {
    name: "Stinkfest 25",
    slug: "stinkfest-25",
    year: 2025,
    isLocked: false,
    _count: { movieViewing: 1 },
    _sum: { runtime: 120 },
  },
};

export const archiveEventFixture = {
  id: "e1",
  name: "Stinkfest 25",
  slug: "stinkfest-25",
  year: 2025,
  isLocked: false,
  _count: { movieViewing: 1 },
  _sum: { runtime: 120 },
};

export const missingEventFixture = {
  id: "e2",
  name: "Missing Event",
  slug: "missing-event",
  year: 2024,
  isLocked: false,
  _count: { movieViewing: 0 },
  _sum: { runtime: 0 },
};

export const archiveEventsFixture = {
  data: [archiveEventFixture, missingEventFixture],
};

export const eventDetailFixture = {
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

export const emptyMoviesFixture = { data: { movieViewing: [] } };

export const moviesFixture = {
  data: {
    movieViewing: [
      {
        id: "viewing-1",
        viewingTime: "2025-01-01T12:00:00.000Z",
        movie: {
          id: "movie-1",
          title: "The Matrix",
          releaseDate: "1999-03-31",
          tagline: "Neo",
          overview: "Neo",
          poster: "/m.jpg",
        },
      },
    ],
  },
};

export const watchListFixture = [
  {
    id: "watch-1",
    movie: {
      id: "movie-2",
      title: "Heat",
      releaseDate: "1995-12-15",
      tagline: "",
      overview: "",
      poster: "/p.jpg",
    },
  },
];

export const baseMovie = {
  id: "movie-1",
  movieId: "movie-1",
  themoviedbId: 1,
  title: "The Matrix",
  poster: "/m.jpg",
  backdrop: "/b.jpg",
  genres: [] as string[],
  runtime: 120,
  releaseDate: "1999-03-31",
  tagline: "Neo",
  overview: "Neo",
  voteAverage: 8.7,
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2025-01-01T00:00:00.000Z",
  _count: { movieViewing: 0, watchListMovies: 0 },
};

export const watchedMovie = {
  ...baseMovie,
  _count: { movieViewing: 1, watchListMovies: 1 },
};

export const whatToWatchResult = (
  movie: typeof baseMovie,
  users: unknown[] = [],
) => ({
  movieId: movie.movieId,
  users,
  movie,
});

export const whatToWatchSuccessFixture = {
  results: { "movie-1": whatToWatchResult(baseMovie) },
  hasActiveEvent: true,
};

export const nullImageMovie = {
  ...baseMovie,
  id: "movie-null",
  movieId: "movie-null",
  title: "No Poster Movie",
  poster: null,
  backdrop: null,
};

export const nullImageWhatToWatchFixture = {
  results: { "movie-null": whatToWatchResult(nullImageMovie) },
  hasActiveEvent: true,
};

export const nullPosterMoviesFixture = {
  data: {
    movieViewing: [
      {
        id: "viewing-null",
        viewingTime: "2025-01-01T12:00:00.000Z",
        movie: {
          id: "movie-null",
          title: "No Poster Movie",
          releaseDate: null,
          tagline: null,
          overview: "",
          poster: null,
        },
      },
    ],
  },
};

export const nullPosterWatchListFixture = [
  {
    id: "watch-null",
    movie: {
      id: "movie-null",
      title: "No Poster Movie",
      releaseDate: null,
      tagline: null,
      overview: "",
      poster: null,
    },
  },
];

export const whatToWatchEmptyFixture = {
  results: {},
  hasActiveEvent: true,
};

export const whatToWatchNoActiveEventFixture = {
  results: {},
  hasActiveEvent: false,
};

export const whatToWatchAllWatchedFixture = {
  results: { "movie-1": whatToWatchResult(watchedMovie) },
  hasActiveEvent: true,
};

export const viewerSession = {
  user: {
    id: "viewer-1",
    email: "viewer@example.com",
    emailVerified: true,
    role: "VIEWER",
    name: "Viewer",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

export const unverifiedEditorSession = {
  user: {
    id: "unverified-1",
    email: "unverified@example.com",
    emailVerified: false,
    role: "EDITOR",
    name: "Unverified",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

export const verifiedEditorSession = {
  user: {
    id: "unverified-1",
    email: "unverified@example.com",
    emailVerified: true,
    role: "EDITOR",
    name: "Verified Editor",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

export const unverifiedViewerSession = {
  user: {
    id: "viewer-1",
    email: "viewer@example.com",
    emailVerified: false,
    role: "VIEWER",
    name: "Viewer",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

export function requireSessionToken(this: Mocha.Context) {
  if (!Cypress.expose("hasSessionToken")) {
    this.skip();
  }
}

export function makeGate() {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { gate, release };
}

export function triggerVisibilityRefresh() {
  cy.window().then((win) => {
    Object.defineProperty(win.document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    win.document.dispatchEvent(new Event("visibilitychange"));
  });
}
