import { Pool } from "pg";
import {
  FIXED_DETAILS_FETCHED_AT,
  TEST_EVENTS,
  TEST_MOVIES,
  TEST_USERS,
  TEST_VIEWING_ROW,
  TEST_WATCHLIST_ROW,
} from "./fixtures-data";
import { loadRuntime } from "./runtime";

let dbPool: Pool | undefined;

export function getDb(): Pool {
  if (!dbPool) {
    const runtime = loadRuntime();
    dbPool = new Pool({
      connectionString: runtime.databaseUrl,
      allowExitOnIdle: true,
    });
    dbPool.on("error", () => undefined);
  }
  return dbPool;
}

export async function seedDatabase() {
  const db = getDb();

  for (const user of Object.values(TEST_USERS)) {
    await db.query(
      `insert into "User" (id, email, name, role, "emailVerified") values ($1, $2, $3, $4::"Role", $5)`,
      [
        user.id,
        user.email,
        user.email.split("@")[0],
        user.role,
        user.emailVerified,
      ],
    );
  }

  for (const event of Object.values(TEST_EVENTS)) {
    await db.query(
      `insert into "Event" (id, "createdAt", slug, name, "isLocked", year) values ($1, $2, $3, $4, $5, $6)`,
      [
        event.id,
        new Date("2026-01-01T00:00:00.000Z"),
        event.slug,
        event.name,
        event.isLocked,
        event.year,
      ],
    );
  }

  await db.query(`insert into "ActiveEvent" (id, "eventId") values (1, $1)`, [
    TEST_EVENTS.active.id,
  ]);

  for (const movie of Object.values(TEST_MOVIES)) {
    await db.query(
      `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        movie.id,
        FIXED_DETAILS_FETCHED_AT,
        FIXED_DETAILS_FETCHED_AT,
        movie.themoviedbId,
        movie.title,
        movie.overview,
        movie.tagline,
        movie.releaseDate,
        movie.runtime,
        movie.posterPath,
        movie.backdropPath,
        movie.voteAverage,
        [...movie.genres],
        FIXED_DETAILS_FETCHED_AT,
      ],
    );
  }

  await db.query(
    `insert into "UserWatchListMovie" (id, "userId", "movieId", "eventId") values ($1, $2, $3, $4)`,
    [
      TEST_WATCHLIST_ROW.id,
      TEST_WATCHLIST_ROW.userId,
      TEST_WATCHLIST_ROW.movieId,
      TEST_WATCHLIST_ROW.eventId,
    ],
  );

  await db.query(
    `insert into "MovieViewing" (id, "createdAt", "updatedAt", "viewingTime", "eventId", "movieId") values ($1, $2, $3, $4, $5, $6)`,
    [
      TEST_VIEWING_ROW.id,
      FIXED_DETAILS_FETCHED_AT,
      FIXED_DETAILS_FETCHED_AT,
      TEST_VIEWING_ROW.viewingTime,
      TEST_VIEWING_ROW.eventId,
      TEST_VIEWING_ROW.movieId,
    ],
  );
}

export async function resetDatabase() {
  const db = getDb();
  await db.query(
    `truncate table "MovieViewing", "UserWatchListMovie", "ActiveEvent", "Event", "Movie", "User" cascade`,
  );
  await seedDatabase();
}
