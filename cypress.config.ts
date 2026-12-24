import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      config.expose = {
        ...config.expose,
        hasAdminCredentials: Boolean(
          config.env.admin_user && config.env.admin_password,
        ),
        hasSessionToken: Boolean(config.env.BOS_TEST_SESSION_TOKEN),
      };
      return config;
    },
    baseUrl: "http://localhost:3000",
  },
});
