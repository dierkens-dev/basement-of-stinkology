import { eventMoviePatchBodySchema } from "~/features/movies";
import { updateMutableMovieViewing } from "~/server/utils/movie-viewing.server";

export default defineValidatedEventHandler(
  eventMoviePatchBodySchema,
  async (event) => {
    const body = await readBody(event);

    return updateMutableMovieViewing(event, body);
  },
);
