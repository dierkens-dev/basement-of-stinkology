import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { FIXED_DETAILS_FETCHED_AT, TEST_EVENTS } from "./fixtures-data";

type CapturedWindow = Window & {
  __consoleMessages?: string[];
};

export async function clearActiveEventRows() {
  const db = getDb();
  await db.query('delete from "UserWatchListMovie" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
  await db.query('delete from "MovieViewing" where "eventId" = $1', [
    TEST_EVENTS.active.id,
  ]);
}

export async function insertMovie(options: {
  themoviedbId: number;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  runtime: number | null;
  voteAverage: number | null;
}) {
  const db = getDb();
  const movieId = randomUUID();
  await db.query(
    `insert into "Movie" (id, "createdAt", "updatedAt", "themoviedbId", title, overview, tagline, "releaseDate", runtime, "posterPath", "backdropPath", "voteAverage", genres, "detailsFetchedAt") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      movieId,
      FIXED_DETAILS_FETCHED_AT,
      FIXED_DETAILS_FETCHED_AT,
      options.themoviedbId,
      options.title,
      null,
      null,
      options.releaseDate,
      options.runtime,
      options.posterPath,
      options.backdropPath,
      options.voteAverage,
      [],
      FIXED_DETAILS_FETCHED_AT,
    ],
  );
  return movieId;
}

export async function captureConsole(page: Page) {
  await page.addInitScript(() => {
    const target = window as CapturedWindow;
    target.__consoleMessages = [];
    const originalWarn = target.console.warn;
    const originalError = target.console.error;
    target.console.warn = (...args: unknown[]) => {
      target.__consoleMessages?.push(
        `warn: ${args.map((arg) => String(arg)).join(" ")}`,
      );
      originalWarn.apply(target.console, args);
    };
    target.console.error = (...args: unknown[]) => {
      target.__consoleMessages?.push(
        `error: ${args.map((arg) => String(arg)).join(" ")}`,
      );
      originalError.apply(target.console, args);
    };
  });
}

export async function getConsoleMessages(page: Page) {
  return page.evaluate(
    () => (window as CapturedWindow).__consoleMessages ?? [],
  );
}

export async function assertNoHydrationOrConsoleErrors(page: Page) {
  const messages = await getConsoleMessages(page);
  expect(messages.join("\n")).not.toMatch(/hydration/i);
  expect(messages.filter((message) => message.startsWith("error:"))).toEqual(
    [],
  );
}
