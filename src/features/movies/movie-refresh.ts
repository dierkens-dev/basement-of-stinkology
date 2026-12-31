import type { MovieRefreshResult } from "./movie-response";

export function buildMovieRefreshToast(result: MovieRefreshResult): {
  title: string;
  message: string;
} {
  const watchProviders = result.watchProviders ?? {
    checked: 0,
    updated: 0,
    failed: [],
    deferred: 0,
  };
  const providerChanged =
    watchProviders.updated > 0 ||
    watchProviders.failed.length > 0 ||
    watchProviders.deferred > 0;
  const coreChanged = result.checked > 0 || result.deferred > 0;

  if (!coreChanged) {
    if (!providerChanged) {
      return {
        title: "Movie data is up to date",
        message: "No stale movies to refresh.",
      };
    }
    if (watchProviders.failed.length === 0 && watchProviders.deferred === 0) {
      return {
        title: "Streaming availability refreshed",
        message: `${watchProviders.updated} updated.`,
      };
    }
    const providerParts = [`${watchProviders.updated} updated`];
    if (watchProviders.failed.length > 0) {
      providerParts.push(`${watchProviders.failed.length} failed`);
    }
    if (watchProviders.deferred > 0) {
      providerParts.push(`${watchProviders.deferred} deferred`);
    }
    return {
      title: "Streaming availability refresh finished",
      message: `${providerParts.join(", ")}.${
        watchProviders.deferred > 0 ? " Refresh again to continue." : ""
      }`,
    };
  }

  const coreTitle =
    result.failed.length === 0 && result.deferred === 0
      ? "Movie data refreshed"
      : "Movie refresh finished";
  let coreMessage: string;
  if (result.failed.length === 0 && result.deferred === 0) {
    coreMessage = `${result.updated} ${result.updated === 1 ? "movie" : "movies"} updated.`;
  } else {
    const coreParts = [`${result.updated} updated`];
    if (result.failed.length > 0) {
      coreParts.push(`${result.failed.length} failed`);
    }
    if (result.deferred > 0) {
      coreParts.push(`${result.deferred} deferred`);
    }
    coreMessage = `${coreParts.join(", ")}.${
      result.deferred > 0 ? " Refresh again to continue." : ""
    }`;
  }

  if (providerChanged) {
    const providerParts = [
      `Streaming availability: ${watchProviders.updated} updated`,
    ];
    if (watchProviders.failed.length > 0) {
      providerParts.push(`${watchProviders.failed.length} failed`);
    }
    if (watchProviders.deferred > 0) {
      providerParts.push(`${watchProviders.deferred} deferred`);
    }
    coreMessage = `${coreMessage} ${providerParts.join(", ")}.`;
  }

  return { title: coreTitle, message: coreMessage };
}
