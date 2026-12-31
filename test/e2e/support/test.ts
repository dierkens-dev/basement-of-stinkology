import {
  test as base,
  expect,
  type Page,
  type TestInfo,
} from "@playwright/test";
import { isLoopbackHostname } from "../../../src/utils/loopback-url.util";
import { PIXEL_PNG } from "../fixtures/pixel";
import { resetState } from "./reset";
import { authStorageStatePath, loadRuntime } from "./runtime";

type TrackedPage = {
  page: Page;
  issues: string[];
};

type Harness = {
  asUser: (key: "admin" | "editor" | "viewer" | "unverified") => Promise<{
    context: import("@playwright/test").BrowserContext;
    page: Page;
  }>;
  guest: () => Promise<{
    context: import("@playwright/test").BrowserContext;
    page: Page;
  }>;
};

function attachDiagnostics(page: Page, tracked: TrackedPage) {
  tracked.page = page;
  page.on("console", (message) => {
    const text = message.text();
    const url = message.location().url;
    const suffix = url ? ` (${url})` : "";
    if (message.type() === "error") {
      tracked.issues.push(`console.error: ${text}${suffix}`);
    } else if (message.type() === "warning" && /hydration/i.test(text)) {
      tracked.issues.push(`console.warning: ${text}${suffix}`);
    }
  });
  page.on("pageerror", (error) => {
    tracked.issues.push(`pageerror: ${error.message}`);
  });
}

export function allowBrowserMessage(
  testInfo: TestInfo,
  regex: RegExp,
  justification: string,
) {
  if (!justification.trim()) {
    throw new Error("allowBrowserMessage requires a justification");
  }
  testInfo.annotations.push({
    type: "allow-browser-message",
    description: JSON.stringify({
      pattern: regex.source,
      flags: regex.flags,
      justification,
    }),
  });
}

export async function waitForHydration(page: Page) {
  await page.waitForFunction(() =>
    Boolean(
      (
        document.querySelector("#__nuxt") as unknown as {
          __vue_app__?: unknown;
        }
      )?.__vue_app__,
    ),
  );
}

function allowlistedPatterns(testInfo: TestInfo) {
  return testInfo.annotations
    .filter((annotation) => annotation.type === "allow-browser-message")
    .map((annotation) => {
      const parsed = JSON.parse(annotation.description ?? "{}") as {
        pattern?: string;
        flags?: string;
        justification?: string;
      };
      if (!parsed.pattern || !parsed.justification?.trim()) {
        throw new Error(
          "allow-browser-message annotation requires pattern and justification",
        );
      }
      return new RegExp(parsed.pattern, parsed.flags ?? "");
    });
}

async function wireContext(
  context: import("@playwright/test").BrowserContext,
  issues: string[],
) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (isLoopbackHostname(url.hostname)) {
      await route.continue();
      return;
    }
    if (url.hostname === "analytics.dierkens.dev") {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "",
      });
      return;
    }
    if (url.hostname === "embed.music.apple.com") {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><html><body></body></html>",
      });
      return;
    }
    if (
      url.hostname === "image.tmdb.org" ||
      url.hostname === "storage.googleapis.com"
    ) {
      await route.fulfill({
        status: 200,
        contentType: "image/png",
        body: PIXEL_PNG,
      });
      return;
    }
    issues.push(
      `unexpected external request: ${route.request().method()} ${url.toString()}`,
    );
    await route.abort();
  });
}

type Fixtures = {
  harness: Harness;
  trackedPages: TrackedPage[];
  resetAuto: void;
};

export const test = base.extend<Fixtures>({
  resetAuto: [
    async ({ browser }, use) => {
      void browser;
      await resetState();
      await use();
    },
    { auto: true },
  ],
  trackedPages: [
    async ({ browser }, use, testInfo) => {
      void browser;
      const trackedPages: TrackedPage[] = [];
      await use(trackedPages);
      const allowlist = allowlistedPatterns(testInfo);
      const unexpected = trackedPages.flatMap((tracked) =>
        tracked.issues.filter(
          (issue) => !allowlist.some((rx) => rx.test(issue)),
        ),
      );
      if (unexpected.length > 0) {
        throw new Error(`Browser diagnostics:\n${unexpected.join("\n")}`);
      }
    },
    { auto: true },
  ],
  context: async ({ browser, trackedPages, resetAuto }, use) => {
    void resetAuto;
    const runtime = loadRuntime();
    const context = await browser.newContext({
      baseURL: runtime.baseURL,
      recordVideo: { dir: "test-results/videos" },
    });
    const issues: string[] = [];
    await wireContext(context, issues);
    await context.addInitScript(() => {
      window.addEventListener("unhandledrejection", (event) => {
        console.error(`unhandledrejection: ${String(event.reason)}`);
      });
    });
    context.on("page", (page) => {
      const tracked: TrackedPage = { page, issues };
      attachDiagnostics(page, tracked);
      trackedPages.push(tracked);
    });
    await use(context);
    await context.close().catch(() => undefined);
  },
  harness: async ({ browser, trackedPages, resetAuto }, use) => {
    void resetAuto;
    const contexts: import("@playwright/test").BrowserContext[] = [];

    const createSession = async (options: {
      baseURL: string;
      storageState?: string;
    }) => {
      const issues: string[] = [];
      const context = await browser.newContext({
        ...options,
        recordVideo: { dir: "test-results/videos" },
      });
      contexts.push(context);
      await wireContext(context, issues);
      await context.addInitScript(() => {
        window.addEventListener("unhandledrejection", (event) => {
          console.error(`unhandledrejection: ${String(event.reason)}`);
        });
      });
      const page = await context.newPage();
      const tracked: TrackedPage = { page, issues };
      trackedPages.push(tracked);
      attachDiagnostics(page, tracked);
      return { context, page };
    };

    const runtime = loadRuntime();
    const harness: Harness = {
      asUser: (key) =>
        createSession({
          baseURL: runtime.baseURL,
          storageState: authStorageStatePath(key),
        }),
      guest: () => createSession({ baseURL: runtime.baseURL }),
    };

    await use(harness);

    for (const context of contexts) {
      await context.close().catch(() => undefined);
    }
  },
});

export { expect };
