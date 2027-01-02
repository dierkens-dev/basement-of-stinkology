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

export type BrowserIssue = {
  kind:
    | "console-error"
    | "hydration-warning"
    | "page-error"
    | "unhandled-rejection"
    | "external-request";
  text: string;
  url: string;
  formatted: string;
};

export type TrackedPage = {
  page: Page;
  issues: BrowserIssue[];
};

type SessionOptions = {
  contextOptions?: {
    viewport?: { width: number; height: number };
    hasTouch?: boolean;
  };
};

type Harness = {
  asUser: (
    key: "admin" | "editor" | "viewer" | "unverified" | "unverifiedEditor",
    options?: SessionOptions,
  ) => Promise<{
    context: import("@playwright/test").BrowserContext;
    page: Page;
  }>;
  guest: (options?: SessionOptions) => Promise<{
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
      tracked.issues.push({
        kind: "console-error",
        text,
        url,
        formatted: `console.error: ${text}${suffix}`,
      });
    } else if (message.type() === "warning" && /hydration/i.test(text)) {
      tracked.issues.push({
        kind: "hydration-warning",
        text,
        url,
        formatted: `console.warning: ${text}${suffix}`,
      });
    }
  });
  page.on("pageerror", (error) => {
    tracked.issues.push({
      kind: "page-error",
      text: error.message,
      url: page.url(),
      formatted: `pageerror: ${error.message}`,
    });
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
  issues: BrowserIssue[],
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
    const text = `unexpected external request: ${route.request().method()} ${url.toString()}`;
    issues.push({
      kind: "external-request",
      text,
      url: url.toString(),
      formatted: text,
    });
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
          (issue) => !allowlist.some((rx) => rx.test(issue.formatted)),
        ),
      );
      if (unexpected.length > 0) {
        throw new Error(
          `Browser diagnostics:\n${unexpected.map((issue) => issue.formatted).join("\n")}`,
        );
      }
    },
    { auto: true },
  ],
  context: async ({ browser, trackedPages, resetAuto }, use) => {
    void resetAuto;
    const runtime = loadRuntime();
    const context = await browser.newContext({
      baseURL: runtime.baseURL,
    });
    const issues: BrowserIssue[] = [];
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
      contextOptions?: SessionOptions["contextOptions"];
    }) => {
      const issues: BrowserIssue[] = [];
      const context = await browser.newContext({
        baseURL: options.baseURL,
        ...(options.storageState ? { storageState: options.storageState } : {}),
        ...options.contextOptions,
      });
      contexts.push(context);
      await wireContext(context, issues);
      await context.addInitScript(() => {
        window.addEventListener("unhandledrejection", (event) => {
          console.error(`unhandledrejection: ${String(event.reason)}`);
        });
      });
      context.on("page", (page) => {
        const tracked: TrackedPage = { page, issues };
        trackedPages.push(tracked);
        attachDiagnostics(page, tracked);
      });
      const page = await context.newPage();
      return { context, page };
    };

    const runtime = loadRuntime();
    const harness: Harness = {
      asUser: (key, options) =>
        createSession({
          baseURL: runtime.baseURL,
          storageState: authStorageStatePath(key),
          contextOptions: options?.contextOptions,
        }),
      guest: (options) =>
        createSession({
          baseURL: runtime.baseURL,
          contextOptions: options?.contextOptions,
        }),
    };

    await use(harness);

    for (const context of contexts) {
      await context.close().catch(() => undefined);
    }
  },
});

export { expect };
