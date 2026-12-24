/* eslint-disable @typescript-eslint/no-var-requires */
// TMDB's OpenAPI spec marks account_id with a null default while the generator
// emits a non-nullable type. Drop the incompatible default in generated code.
const fs = require("node:fs");
const path = require("node:path");

const file = path.resolve(
  __dirname,
  "../src/features/movies/lib/moviedb/services/DefaultService.ts",
);
const source = fs.readFileSync(file, "utf8");
const patched = source.replace(/^(\s*)accountId = null,$/gm, "$1accountId,");

if (patched === source) {
  console.warn(
    "[codegen] No accountId = null defaults found to normalize in TMDB client",
  );
} else {
  fs.writeFileSync(file, patched);
}
