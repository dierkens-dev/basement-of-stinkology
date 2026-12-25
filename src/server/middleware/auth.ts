import { getServerSession } from "#auth";
import { authorizeApiRequest } from "~/server/utils/authorization.server";

export default defineEventHandler(async (event) => {
  if (!event.path.startsWith("/api") && !event.path.startsWith("/admin")) {
    return;
  }

  // No session required.
  if (event.path.startsWith("/api/auth")) {
    return;
  }

  const session = await getServerSession(event);
  const decision = authorizeApiRequest({
    path: event.path,
    method: event.method,
    user: session?.user ?? null,
  });

  if (!decision.allowed) {
    throw createError({
      statusCode: decision.statusCode,
      statusMessage: decision.statusMessage,
    });
  }

  if (session) {
    event.context.user = session.user;
  }
});
