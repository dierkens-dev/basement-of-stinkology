export const watchListUserSelect = {
  id: true,
  avatar: true,
  nickname: true,
  name: true,
} as const;

export type WatchListMovieRow = {
  movieId: string;
  user: unknown;
  movie: { voteAverage?: unknown };
};

export type ActiveEventLookup = () => Promise<{ eventId: string } | null>;

export type WatchListRowsLookup<T extends WatchListMovieRow> = (
  eventId: string,
) => Promise<T[]>;

export type WithUsers<T extends WatchListMovieRow> = Omit<T, "user"> & {
  users: Array<T["user"]>;
};

export type WatchListResponse<T extends WatchListMovieRow> =
  | { results: Record<string, never>; hasActiveEvent: false }
  | { results: Record<string, WithUsers<T>>; hasActiveEvent: true };

export type WatchListUser = {
  id: string;
  avatar?: string | null;
  nickname?: string | null;
  name?: string | null;
};

export type WatchListMovie = {
  id: string;
  themoviedbId: number;
  title: string;
  poster: string;
  backdrop: string;
  genres: string[];
  runtime: number | null;
  releaseDate: string | null;
  tagline: string | null;
  voteAverage: number | null;
  _count: { movieViewing: number; watchListMovies?: number };
};

export type WatchListResultItem = {
  movieId: string;
  users: WatchListUser[];
  movie: WatchListMovie;
};

export type WatchListMoviesResponse = {
  results: Record<string, WatchListResultItem>;
  hasActiveEvent: boolean;
};

export async function loadWatchListMovies<T extends WatchListMovieRow>(
  lookupActiveEvent: ActiveEventLookup,
  lookupWatchListMovies: WatchListRowsLookup<T>,
): Promise<WatchListResponse<T>> {
  const activeEvent = await lookupActiveEvent();
  if (!activeEvent) {
    return { results: {}, hasActiveEvent: false };
  }
  const rows = await lookupWatchListMovies(activeEvent.eventId);
  return buildWatchListResponse(true, rows);
}

export function buildWatchListResponse<T extends WatchListMovieRow>(
  hasActiveEvent: boolean,
  watchListMovies: T[],
): WatchListResponse<T> {
  if (!hasActiveEvent) {
    return { results: {}, hasActiveEvent: false };
  }

  const results = watchListMovies.reduce<Record<string, WithUsers<T>>>(
    (acc, { user, ...value }) => {
      const entry = (acc[value.movieId] ??= {
        ...value,
        users: [],
      } as WithUsers<T>);
      entry.users.push(user as T["user"]);
      return acc;
    },
    {},
  );

  const sortedResults = Object.fromEntries(
    Object.entries(results).sort(([, a], [, b]) => {
      if (a.users.length === b.users.length) {
        const aVote = a.movie.voteAverage;
        const bVote = b.movie.voteAverage;

        if (typeof aVote !== "number" && typeof bVote === "number") {
          return 1;
        }
        if (typeof aVote === "number" && typeof bVote !== "number") {
          return -1;
        }
        if (typeof aVote === "number" && typeof bVote === "number") {
          return bVote - aVote;
        }
        return 0;
      }
      return b.users.length - a.users.length;
    }),
  );

  return { results: sortedResults, hasActiveEvent: true };
}
