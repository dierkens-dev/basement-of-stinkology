import type { Page } from "@playwright/test";
import { mockJsonRoute, trackRequests } from "./support/routes";
import { expect, test, waitForHydration } from "./support/test";

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
};

async function captureConsole(page: Page) {
  await page.addInitScript(() => {
    const target = window as CapturedWindow;
    target.__consoleMessages = [];
    const originalWarn = target.console.warn;
    const originalError = target.console.error;
    target.console.warn = (...args: unknown[]) => {
      target.__consoleMessages?.push(
        `warn: ${args.map((arg) => String(arg)).join(" ")}`,
      );
      originalWarn.apply(target.console, args);
    };
    target.console.error = (...args: unknown[]) => {
      target.__consoleMessages?.push(
        `error: ${args.map((arg) => String(arg)).join(" ")}`,
      );
      originalError.apply(target.console, args);
    };
  });
}

async function assertNoHydrationOrConsoleErrors(page: Page) {
  const messages = await page.evaluate(
    () => (window as CapturedWindow).__consoleMessages ?? [],
  );
  expect(messages.join("\n")).not.toMatch(/hydration/i);
  expect(messages.filter((message) => message.startsWith("error:"))).toEqual(
    [],
  );
}

async function addStandaloneStub(page: Page) {
  await page.addInitScript(() => {
    const makeResult = (query: string, matches: boolean) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() {
          return false;
        },
      }) as MediaQueryList;
    const browserWindow = window as Window & {
      matchMedia?: (query: string) => MediaQueryList;
    };
    const originalMatchMedia = browserWindow.matchMedia?.bind(window);
    browserWindow.matchMedia = ((query: string) => {
      if (query === "(display-mode: standalone)") {
        return makeResult(query, true);
      }
      if (originalMatchMedia) {
        return originalMatchMedia(query);
      }
      return makeResult(query, false);
    }) as typeof window.matchMedia;
  });
}

function waitForSessionResponse(page: Page) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/auth/session";
  });
}

async function triggerVisibilityRefresh(page: Page) {
  const hadSession = await page.evaluate(() => {
    const app = (
      document.querySelector("#__nuxt") as unknown as {
        __vue_app__?: {
          $nuxt?: {
            payload?: { state?: Record<string, unknown> };
          };
        };
      }
    )?.__vue_app__;
    const state = app?.$nuxt?.payload?.state;
    if (!state) return false;
    const key = Object.keys(state).find((candidate) =>
      candidate.endsWith("auth:data"),
    );
    return Boolean(state[key ?? "$sauth:data"]);
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  if (!hadSession) return;
  await page.evaluate(async () => {
    const app = (
      document.querySelector("#__nuxt") as unknown as {
        __vue_app__?: {
          $nuxt?: {
            payload?: { state?: Record<string, unknown> };
          };
        };
      }
    )?.__vue_app__;
    const state = app?.$nuxt?.payload?.state;
    if (!state) return;
    const key =
      Object.keys(state).find((candidate) => candidate.endsWith("auth:data")) ??
      "$sauth:data";
    const response = await fetch("/api/auth/session", {
      headers: { accept: "application/json" },
      credentials: "include",
    });
    const sessionData: unknown = await response.json().catch(() => null);
    state[key] =
      typeof sessionData === "object" &&
      sessionData !== null &&
      Object.keys(sessionData).length > 0
        ? sessionData
        : null;
  });
}

const activeRoute = /\/api\/events\/active(?:\?.*)?$/;
const sessionRoute = /\/api\/auth\/session(?:\?.*)?$/;

const editorSessionPayload = {
  user: {
    id: "test-editor",
    email: "editor@example.com",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
  expires: "2099-01-01T00:00:00.000Z",
};

const sectionIds = [
  "about",
  "access",
  "sign-in",
  "install",
  "events",
  "roles",
  "privacy",
];

async function assertSectionContains(
  page: Page,
  selector: string,
  phrases: string[],
) {
  const text = await page
    .locator(selector)
    .evaluate((element) => (element.textContent ?? "").replace(/\s+/g, " "));
  for (const phrase of phrases) {
    expect(text, `${selector} text`).toContain(phrase);
  }
}

test("renders /faq signed out with public shell, title, description, anchors, and no API or auth shell", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  const activeRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/events/active",
  );
  const previewRequests = trackRequests(
    page,
    (url, method) =>
      method === "GET" && url.pathname === "/api/watch-lists/movies",
  );
  await page.goto("/faq");
  await waitForHydration(page);

  await expect(page).toHaveTitle("Help & FAQ - Basement of Stinkology");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Answers about Basement of Stinkology accounts, sign-in, home screen install, events, watch lists, roles, privacy, and contact.",
  );
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();
  await expect(page.locator("h1")).toContainText("Help & FAQ");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
  await expect(
    page.locator(
      '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], [data-cy="public-header"] a[href="/users/me/profile"], [data-cy="public-header"] a[href="/admin/users"], [data-cy="public-header"] a[href^="/api/auth"]',
    ),
  ).toHaveCount(0);

  for (const id of sectionIds) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  }
  const contentHrefs = await page
    .locator('[data-cy="faq-contents"] a')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("href")),
    );
  expect(contentHrefs).toEqual(sectionIds.map((id) => `#${id}`));
  expect(activeRequests.count()).toBe(0);
  expect(previewRequests.count()).toBe(0);

  const response = await context.request.get("/faq", {
    headers: { Accept: "text/html" },
  });
  expect(response.status()).toBe(200);
  const body = await response.text();
  for (const text of [
    'data-cy="public-header"',
    'data-cy="faq-page"',
    'data-cy="public-footer"',
    'name="description"',
    ...sectionIds.map((id) => `id="${id}"`),
  ]) {
    expect(body).toContain(text);
  }
  expect(body).not.toContain("api/events/active");
  expect(body).not.toContain("Unauthenticated");
  expect(body).not.toContain('data-cy="main-nav-drawer"');
});

test("shows the approved copy and links in each section", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/faq");
  await waitForHydration(page);

  await assertSectionContains(page, '[data-cy="faq-section-about"]', [
    "private movie club for friends",
    "group watch list",
    "log of what we watched together at events",
  ]);
  await assertSectionContains(page, '[data-cy="faq-section-access"]', [
    "Accounts are invite-only.",
    "Ask a group admin for an invitation.",
    "no public self sign-up",
  ]);
  await assertSectionContains(page, '[data-cy="faq-section-sign-in"]', [
    "password",
    "email sign-in link",
    "Google",
    "existing invited account",
  ]);
  await expect(
    page.locator('[data-cy="faq-section-sign-in"] a[href="/sign-in"]'),
  ).toHaveCount(1);
  await assertSectionContains(page, '[data-cy="faq-section-install"]', [
    "home screen",
    "may ask you to sign in again",
    "Follow the steps for your device on the Add to Home Screen page. A home screen app may ask you to sign in again.",
  ]);
  await expect(page.locator('[data-cy="faq-install-link"]')).toHaveAttribute(
    "href",
    "/install",
  );
  await expect(page.locator('[data-cy="faq-install-link"]')).toHaveText(
    "Add to Home Screen page",
  );
  await assertSectionContains(page, '[data-cy="faq-section-events"]', [
    "active event",
    "What to Watch",
    "watch list",
    "watched log",
    "interested",
  ]);
  const faqText = await page
    .locator('[data-cy="faq-page"]')
    .evaluate((element) => element.textContent ?? "");
  expect(faqText).not.toMatch(/\bvote\b/i);
  await assertSectionContains(page, '[data-cy="faq-section-roles"]', [
    "Viewers:",
    "edit their own profile and upload an avatar",
    "cannot add movies",
    "mark interest",
    "log movies",
    "edit club content",
    "Editors:",
    "add movies",
    "mark interest",
    "create events",
    "log, edit, or remove watched movies while an event is unlocked",
    "manage watch lists",
    "Admins:",
    "invite and manage users",
    "set, lock, or unlock events",
  ]);
  await expect(
    page.locator('[data-cy="faq-section-privacy"] a[href="/privacy"]'),
  ).toContainText("Privacy Notice");
  await expect(
    page.locator(
      '[data-cy="faq-section-privacy"] a[href="mailto:help@dierkens.dev"]',
    ),
  ).toHaveText("help@dierkens.dev");
  await expect(page.locator('[data-cy="faq-changelog-link"]')).toHaveAttribute(
    "href",
    "/changelog",
  );
  await expect(page.locator('[data-cy="faq-changelog-link"]')).toHaveText(
    "Release Notes",
  );
});

test("resolves anchor hashes and contents navigation", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/faq#roles");
  expect(new URL(page.url()).hash).toBe("#roles");
  await expect(page.locator("#roles h2")).toContainText("Who can do what?");

  await page.goto("/faq");
  await page.locator('[data-cy="faq-contents"] a[href="#events"]').click();
  await expect.poll(() => new URL(page.url()).hash).toBe("#events");
  await expect(page.locator("#events")).toBeVisible();
});

test("shows FAQ links on public surfaces and navigates from public pages", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const route of ["/sign-in", "/sign-up", "/install", "/privacy"]) {
    await page.goto(route);
    await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
    await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
    await expect(
      page.locator('[data-cy="public-nav-faq-desktop"]'),
    ).toHaveAttribute("href", "/faq");
    await expect(page.locator('[data-cy="public-nav-faq-desktop"]')).toHaveText(
      "FAQ",
    );
    await expect(
      page.locator('[data-cy="public-nav-faq-mobile"]'),
    ).toHaveAttribute("href", "/faq");
    await expect(page.locator('[data-cy="public-nav-faq-mobile"]')).toHaveText(
      "FAQ",
    );
    await expect(page.locator('[data-cy="public-footer-faq"]')).toHaveAttribute(
      "href",
      "/faq",
    );
    await expect(page.locator('[data-cy="public-footer-faq"]')).toHaveText(
      "FAQ",
    );
  }

  await page.goto("/privacy");
  await page.locator('[data-cy="public-footer-faq"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();

  await page.goto("/sign-in");
  await page.locator('[data-cy="public-nav-faq-desktop"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
});

test("closes the public mobile menu after clicking FAQ on route change and same route", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/privacy");
  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await expect(page.locator('[data-cy="public-nav-faq-mobile"]')).toBeVisible();
  await page.locator('[data-cy="public-nav-faq-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(
    page.locator('[data-cy="public-nav-faq-mobile"]'),
  ).not.toBeVisible();

  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await expect(page.locator('[data-cy="public-nav-faq-mobile"]')).toBeVisible();
  await page.locator('[data-cy="public-nav-faq-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(
    page.locator('[data-cy="public-nav-faq-mobile"]'),
  ).not.toBeVisible();
});

test("hides the FAQ install link in installed mode and shows the already-installed message", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await addStandaloneStub(page);
  await page.goto("/faq");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="faq-already-installed"]')).toBeVisible();
  await expect(page.locator('[data-cy="faq-already-installed"]')).toContainText(
    "already installed",
  );
  await expect(page.locator('[data-cy="faq-install-link"]')).toHaveCount(0);
  await expect(page.locator("#install")).toHaveCount(1);
  await expect(page.locator("#install h2")).toContainText(
    "How do I add it to my home screen?",
  );
  await expect(
    page.locator('[data-cy="public-nav-faq-desktop"]'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="nav-install-desktop"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="nav-install-mobile"]')).toHaveCount(0);
});

test("renders signed-in /faq under the app shell with FAQ links in navbar, drawer, and footer", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, { body: { data: null } });
  await captureConsole(page);
  await page.goto("/faq");
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;

  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="public-footer"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();
  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toBeVisible();
  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toHaveAttribute(
    "href",
    "/faq",
  );
  await expect(page.locator('[data-cy="nav-faq-mobile"]')).toHaveAttribute(
    "href",
    "/faq",
  );
  await expect(page.locator('[data-cy="signed-in-footer"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="signed-in-footer-faq"]'),
  ).toHaveAttribute("href", "/faq");
  await expect(
    page.locator('[data-cy="signed-in-footer-privacy"]'),
  ).toHaveAttribute("href", "/privacy");
  await expect(
    page.locator('[data-cy="signed-in-footer-changelog"]'),
  ).toHaveAttribute("href", "/changelog");
  await waitForHydration(page);
  await assertNoHydrationOrConsoleErrors(page);
});

test("navigates from signed-in desktop navbar and footer to /faq", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, { body: { data: null } });
  await captureConsole(page);
  await page.goto("/privacy");
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;

  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toBeVisible();
  await expect(page.locator('[data-cy="signed-in-footer-faq"]')).toBeVisible();
  await page.locator('[data-cy="signed-in-footer-faq"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();

  await expect(
    page.locator('[data-cy="signed-in-footer-privacy"]'),
  ).toBeVisible();
  await page.locator('[data-cy="signed-in-footer-privacy"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/privacy");

  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toBeVisible();
  await page.locator('[data-cy="nav-faq-desktop"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();
  await assertNoHydrationOrConsoleErrors(page);
});

test("navigates from the signed-in mobile drawer to /faq and closes the drawer", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 375, height: 812 });
  await mockJsonRoute(page, activeRoute, { body: { data: null } });
  await page.goto("/privacy");
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;

  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await page.locator('[data-cy="main-nav-drawer"]').click();
  await expect(page.locator('[data-cy="nav-faq-mobile"]')).toBeVisible();
  await page.locator('[data-cy="nav-faq-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(page.locator("#main-nav-drawer")).not.toBeChecked();
  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();
});

test("renders signed-in direct /faq with a session token when provided", async ({
  harness,
}) => {
  const { page } = await harness.asUser("editor");
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, { body: { data: null } });
  await captureConsole(page);
  await page.goto("/faq");
  await waitForHydration(page);

  await expect(page.locator('[data-cy="faq-page"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toHaveAttribute(
    "href",
    "/faq",
  );
  await expect(
    page.locator('[data-cy="signed-in-footer-faq"]'),
  ).toHaveAttribute("href", "/faq");
  await waitForHydration(page);
  await assertNoHydrationOrConsoleErrors(page);
});

test("renders signed-out /faq without hydration warnings or console errors", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await captureConsole(page);
  await page.goto("/faq");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await waitForHydration(page);
  await assertNoHydrationOrConsoleErrors(page);
});
