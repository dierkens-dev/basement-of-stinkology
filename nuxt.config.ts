import tailwindcss from "@tailwindcss/vite";
import path, { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import tsconfigPaths from "vite-tsconfig-paths";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: "manifest", href: "/manifest.webmanifest" },
        {
          rel: "apple-touch-icon",
          href: "/apple-touch-icon.png",
          sizes: "180x180",
        },
      ],
      meta: [
        { name: "theme-color", content: "#1c4f82" },
        { name: "apple-mobile-web-app-title", content: "Stinkology" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      ],
      script: [
        {
          src: "https://analytics.dierkens.dev/script.js",
          defer: true,
          "data-errors": "true",
          "data-performance": "true",
          "data-website-id": "8bad0fb6-541f-4eef-855a-d215c75d27b3",
          "data-domains": "basementofstinkology.app",
          "data-exclude-search": "true",
        },
      ],
    },
  },
  auth: {
    globalAppMiddleware: true,
    baseURL: "/api/auth",
  },
  build: {
    transpile: ["oh-vue-icons"],
  },
  toaster: {
    installPlugin: false,
  },
  css: ["~/assets/css/main.css"],
  devtools: { enabled: true },
  modules: [
    "@nuxt/devtools",
    "@nuxt/image",
    "@sidebase/nuxt-auth",
    "@cssninja/nuxt-toaster",
    "@vueuse/nuxt",
  ],
  nitro: {
    experimental: {
      openAPI: true,
    },
  },
  srcDir: "./src",
  serverDir: "./src/server",
  dir: {
    public: "src/public",
  },
  vite: {
    plugins: [
      tailwindcss(),
      tsconfigPaths({
        projects: [
          path.resolve(__dirname, "tsconfig.json"),
          path.resolve(__dirname, "src", "server", "tsconfig.json"),
        ],
      }),
    ],
    resolve: {
      // https://github.com/prisma/prisma/issues/12504#issuecomment-1285883083
      alias: {
        ".prisma/client/index-browser":
          "./node_modules/.prisma/client/index-browser.js",
      },
    },
  },
});
