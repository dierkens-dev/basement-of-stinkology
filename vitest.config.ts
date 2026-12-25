import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "~": path.resolve(__dirname, "src"),
      "@": path.resolve(__dirname, "src"),
      "#auth": path.resolve(__dirname, "test/unit/stubs/auth.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["test/unit/**/*.spec.ts"],
  },
});
