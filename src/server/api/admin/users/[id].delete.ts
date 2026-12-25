import { FirebaseError } from "firebase-admin/app";
import { adminAuth } from "~/services/firebase-admin.server";
import { prisma } from "~/services/prisma.server";

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, "id");

  const user = await prisma.user.findFirstOrThrow({
    where: {
      id,
    },
  });

  if (user.id === event.context.user.id) {
    throw createError({ status: 400, statusMessage: "Bad Request" });
  }

  const deletePosts = prisma.userWatchListMovie.deleteMany({
    where: {
      userId: id,
    },
  });

  const deleteUser = prisma.user.delete({
    where: {
      id,
    },
  });

  await prisma.$transaction([deletePosts, deleteUser]);

  try {
    const providerUser = await adminAuth.getUserByEmail(user.email);
    await adminAuth.deleteUser(providerUser.uid);
  } catch (error) {
    if (
      error instanceof FirebaseError &&
      error.code === "auth/user-not-found"
    ) {
      return;
    }

    throw error;
  }
});
