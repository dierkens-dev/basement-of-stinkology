import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export type {
  $Enums,
  Event,
  Movie,
  MovieViewing,
  User,
  UserWatchListMovie,
} from "../generated/prisma/client";

export { Role } from "../generated/prisma/client";

function createClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.BOS_DATABASE_URL,
  });

  return new PrismaClient({ adapter });
}

let client: PrismaClient;

declare global {
  var __db: PrismaClient | undefined;
}

// this is needed because in development we don't want to restart
// the server with every change, but we want to make sure we don't
// create a new connection to the DB with every change either.
if (process.env.NODE_ENV === "production") {
  client = createClient();
} else {
  if (!global.__db) {
    global.__db = createClient();
  }
  client = global.__db;
}

export const prisma = client;
export type Prisma = typeof prisma;
