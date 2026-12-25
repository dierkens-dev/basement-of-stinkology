import { deleteMutableMovieViewing } from "~/server/utils/movie-viewing.server";

export default defineEventHandler(async (event) => {
  return deleteMutableMovieViewing(event);
});
