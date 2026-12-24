import { createConfigForNuxt } from "@nuxt/eslint-config/flat";
import eslintConfigPrettier from "eslint-config-prettier/flat";

export default createConfigForNuxt({
  dirs: {
    src: ["src"],
  },
  features: {
    typescript: {
      strict: false,
    },
  },
})
  .append({
    ignores: [
      "build",
      "public/build",
      ".cache",
      "server.js",
      "src/features/movies/lib/moviedb",
      "src/server/lib/moviedb",
    ],
  })
  .append(eslintConfigPrettier)
  .append({
    files: ["src/components/**/*.tsx"],
    rules: {
      "vue/prop-name-casing": "off",
      "vue/multi-word-component-names": "off",
    },
  })
  .append({
    files: ["cypress/**/*.ts", "test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-expressions": "off",
    },
  })
  .append({
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: ["~/features/*/*"],
        },
      ],
      "vue/multi-word-component-names": "off",
    },
  });
