export const E2E_PASSWORD = "E2e-Password-123!";

export const TEST_USERS = {
  admin: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "admin@example.test",
    role: "ADMIN",
    emailVerified: true,
    hasFirebaseAccount: true,
  },
  editor: {
    id: "22222222-2222-4222-8222-222222222222",
    email: "editor@example.test",
    role: "EDITOR",
    emailVerified: true,
    hasFirebaseAccount: true,
  },
  viewer: {
    id: "33333333-3333-4333-8333-333333333333",
    email: "viewer@example.test",
    role: "VIEWER",
    emailVerified: true,
    hasFirebaseAccount: true,
  },
  unverified: {
    id: "44444444-4444-4444-8444-444444444444",
    email: "unverified@example.test",
    role: "VIEWER",
    emailVerified: false,
    hasFirebaseAccount: true,
  },
  unverifiedEditor: {
    id: "44444444-4444-4444-8444-444444444445",
    email: "unverified-editor@example.test",
    role: "EDITOR",
    emailVerified: false,
    hasFirebaseAccount: true,
  },
  invited: {
    id: "55555555-5555-4555-8555-555555555555",
    email: "invited@example.test",
    role: "VIEWER",
    emailVerified: false,
    hasFirebaseAccount: false,
  },
} as const;

export type CredentialUserKey = Exclude<keyof typeof TEST_USERS, "invited">;

export const CREDENTIAL_USER_KEYS = [
  "admin",
  "editor",
  "viewer",
  "unverified",
  "unverifiedEditor",
] as const satisfies readonly CredentialUserKey[];

export const TEST_EVENTS = {
  active: {
    id: "99999999-9999-4999-8999-999999999991",
    slug: "stinkfest-25",
    name: "Stinkfest 25",
    year: 2025,
    isLocked: false,
  },
  locked: {
    id: "99999999-9999-4999-8999-999999999992",
    slug: "stinkfest-24",
    name: "Stinkfest 24",
    year: 2024,
    isLocked: true,
  },
  archived: {
    id: "99999999-9999-4999-8999-999999999993",
    slug: "stinkfest-23",
    name: "Stinkfest 23",
    year: 2023,
    isLocked: false,
  },
} as const;

export const TEST_MOVIES = {
  matrix: {
    id: "66666666-6666-4666-8666-666666666661",
    themoviedbId: 101,
    title: "The Matrix",
    overview: "A hacker learns the truth about reality.",
    tagline: "Welcome to the Real World",
    releaseDate: "1999-03-31",
    runtime: 136,
    posterPath: "/m.jpg",
    backdropPath: "/b.jpg",
    voteAverage: 8.7,
    genres: ["Action", "Science Fiction"],
  },
  heat: {
    id: "66666666-6666-4666-8666-666666666662",
    themoviedbId: 102,
    title: "Heat",
    overview: "A crew of thieves plans a bank robbery.",
    tagline: "The city is burning.",
    releaseDate: "1995-12-15",
    runtime: 170,
    posterPath: "/h.jpg",
    backdropPath: "/hb.jpg",
    voteAverage: 8.3,
    genres: ["Crime", "Drama"],
  },
} as const;

export const TEST_WATCHLIST_ROW = {
  id: "77777777-7777-4777-8777-777777777771",
  userId: TEST_USERS.viewer.id,
  movieId: TEST_MOVIES.heat.id,
  eventId: TEST_EVENTS.active.id,
} as const;

export const TEST_VIEWING_ROW = {
  id: "88888888-8888-4888-8888-888888888881",
  eventId: TEST_EVENTS.active.id,
  movieId: TEST_MOVIES.matrix.id,
  viewingTime: new Date("2026-01-02T00:00:00.000Z"),
} as const;

export const FIXED_DETAILS_FETCHED_AT = new Date("2026-01-01T00:00:00.000Z");
