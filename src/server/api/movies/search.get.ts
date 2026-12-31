import { tmdbGateway, TmdbGatewayError } from "~/server/lib/tmdb.server";

export default defineEventHandler(async (event) => {
  const { search } = getQuery(event);

  if (typeof search !== "string") {
    throw createError({ statusMessage: "Bad Request", statusCode: 400 });
  }

  setHeader(event, "Cache-Control", "max-age=60");

  try {
    const results = await tmdbGateway.searchMovies(search);
    return { results };
  } catch (error) {
    if (error instanceof TmdbGatewayError) {
      throw createError({
        statusCode: 502,
        statusMessage: "Movie search unavailable",
      });
    }
    throw error;
  }
});
