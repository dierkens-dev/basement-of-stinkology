import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.BOS_DATABASE_URL,
    shadowDatabaseUrl: process.env.BOS_SHADOW_DATABASE_URL,
  },
});
