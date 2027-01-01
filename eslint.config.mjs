import { createConfigForNuxt } from "@nuxt/eslint-config/flat";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import uiPrimitives from "./eslint-rules/ui-primitives.mjs";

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
    ignores: ["build", "public/build", ".cache", "server.js"],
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
  })
  .append({
    files: ["src/**/*.{vue,tsx}"],
    ignores: ["src/components/ui/**"],
    plugins: {
      "ui-primitives": uiPrimitives,
    },
    rules: {
      "ui-primitives/no-raw-controls": "error",
      "ui-primitives/no-control-classes": "error",
    },
  })
  .append({
    files: ["src/**/*.{vue,tsx}"],
    plugins: {
      "ui-primitives": uiPrimitives,
    },
    rules: {
      "ui-primitives/require-disable-reason": "error",
    },
  });
