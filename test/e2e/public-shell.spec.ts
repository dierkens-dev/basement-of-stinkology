import type { Page, TestInfo } from "@playwright/test";
import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { TEST_USERS } from "./support/fixtures-data";
import {
  createGate,
  fulfillJson,
  mockJsonRoute,
  trackRequests,
} from "./support/routes";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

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

async function waitForInstallPageMounted(page: Page) {
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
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

async function assertUniqueHrefs(
  page: Page,
  selector: string,
  expected: string[],
) {
  const hrefs = await page
    .locator(selector)
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("href") ?? ""),
    );
  expect(Array.from(new Set(hrefs)).sort()).toEqual(expected);
}

async function assertNoForbiddenShellLinks(page: Page) {
  await expect(
    page.locator(
      [
        '[data-cy="public-header"] a[href="/users/me/profile"]',
        '[data-cy="public-header"] a[href="/admin/users"]',
        '[data-cy="public-header"] a[href^="/api/auth"]',
        '[data-cy="public-footer"] a[href="/users/me/profile"]',
        '[data-cy="public-footer"] a[href="/admin/users"]',
        '[data-cy="public-footer"] a[href^="/api/auth"]',
      ].join(", "),
    ),
  ).toHaveCount(0);
}

async function assertSsrMobileMenuMarkup(page: Page, body: string) {
  const result = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const details = doc.querySelector('[data-cy="public-mobile-menu"]');
    const list = details?.querySelector("ul") ?? null;
    return {
      exists: Boolean(details),
      tagName: details?.tagName ?? "",
      hasGroup: details?.classList.contains("group") ?? false,
      listExists: Boolean(list),
      listHidden: list?.classList.contains("hidden") ?? false,
      listGroupOpenBlock: list?.classList.contains("group-open:block") ?? false,
      style: list?.getAttribute("style") ?? "",
    };
  }, body);
  expect(result.exists, "SSR mobile menu details").toBe(true);
  expect(result.tagName).toBe("DETAILS");
  expect(result.hasGroup).toBe(true);
  expect(result.listExists, "SSR mobile menu list").toBe(true);
  expect(result.listHidden).toBe(true);
  expect(result.listGroupOpenBlock).toBe(true);
  expect(result.style).not.toMatch(/display\s*:\s*none/i);
}

const activeEventFixture = {
  data: {
    name: "Stinkfest 26",
    slug: "stinkfest-26",
    year: 2026,
    isLocked: false,
    _count: { movieViewing: 1 },
    _sum: { runtime: 120 },
  },
};

const publicActiveEventPayload = {
  data: {
    ...activeEventFixture.data,
    name: "Stinkfest 26",
    slug: "stinkfest-26",
    year: 2026,
  },
};

const SESSION_EXPIRES = "2099-01-01T00:00:00.000Z";

const editorSessionPayload = {
  user: {
    id: "test-editor",
    email: "editor@example.com",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
  expires: SESSION_EXPIRES,
};

const editorBSessionPayload = {
  user: {
    ...editorSessionPayload.user,
    id: "test-editor-b",
    email: "editor-b@example.com",
    name: "Editor B",
  },
  expires: SESSION_EXPIRES,
};

const adminSessionPayload = {
  user: {
    id: "test-admin",
    email: "admin@example.com",
    name: "Admin",
    role: "ADMIN",
    emailVerified: true,
    avatar: null,
  },
  expires: SESSION_EXPIRES,
};

const activeRoute = /\/api\/events\/active(?:\?.*)?$/;
const previewRoute = /\/api\/watch-lists\/movies(?:\?.*)?$/;
const sessionRoute = /\/api\/auth\/session(?:\?.*)?$/;
const watchListRoute = /\/api\/users\/me\/watch-list(?:\?.*)?$/;

function isActiveRequest(url: URL, method: string) {
  return method === "GET" && url.pathname === "/api/events/active";
}

function isPreviewRequest(url: URL, method: string) {
  return method === "GET" && url.pathname === "/api/watch-lists/movies";
}

function activeEventResponse(name: string) {
  return {
    data: {
      ...activeEventFixture.data,
      name,
    },
  };
}

async function visitSignedInHome(page: Page, session: Record<string, unknown>) {
  await mockJsonRoute(page, activeRoute, { body: publicActiveEventPayload });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/");
  await waitForHydration(page);
  await mockJsonRoute(page, sessionRoute, { body: session });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="home-hub"]')).toBeVisible();
  await expect.poll(() => activeRequests.count()).toBe(1);
}

const publicShellRoutes: Array<{
  path: string;
  assertContent: (page: Page) => Promise<void>;
}> = [
  {
    path: "/sign-in",
    assertContent: async (page) => {
      await expect(page.locator("h1.card-title")).toContainText("Sign In");
      await expect(page.locator('input[name="email"]')).toHaveCount(1);
      await expect(page.locator('input[name="password"]')).toHaveCount(1);
      await expect(page.locator('[data-cy="invite-only-note"]')).toBeVisible();
      await expect(page.locator('[data-cy="invite-only-note"]')).toContainText(
        "Accounts are invite-only. Ask a group admin for an invitation.",
      );
      await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
      await expect(page.locator('a[href="/password-reset"]')).toHaveCount(1);
    },
  },
  {
    path: "/sign-up",
    assertContent: async (page) => {
      await expect(page.locator("h1.card-title")).toContainText("Invite Only");
      await expect(
        page.getByText(
          "Basement of Stinkology is a private group. Ask a group admin for an invitation.",
        ),
      ).toBeVisible();
      await expect(
        page.locator('[data-cy="sign-up-sign-in-link"]'),
      ).toBeVisible();
      await expect(
        page.locator('[data-cy="sign-up-sign-in-link"]'),
      ).toHaveAttribute("href", "/sign-in");
      await expect(page.locator("form")).toHaveCount(0);
      await expect(page.locator('input[name="email"]')).toHaveCount(0);
      await expect(page.locator('input[name="password"]')).toHaveCount(0);
    },
  },
  {
    path: "/password-reset",
    assertContent: async (page) => {
      await expect(page.locator("h1.card-title")).toContainText(
        "Reset Password",
      );
      await expect(page.locator('input[name="email"]')).toHaveCount(1);
      await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
      await expect(page.locator('a[href="/sign-in"]').first()).toBeAttached();
    },
  },
  {
    path: "/password-update",
    assertContent: async (page) => {
      await expect(page.locator("h1.card-title")).toContainText(
        "Update Password",
      );
      await expect(page.locator('input[name="password"]')).toHaveCount(1);
    },
  },
  {
    path: "/sign-in-with-email",
    assertContent: async (page) => {
      await expect(page.locator("h1.card-title")).toContainText("Sign In");
      await expect(page.locator('input[name="email"]')).toHaveCount(1);
      await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
      await expect(page.locator('a[href="/password-reset"]')).toHaveCount(1);
    },
  },
  {
    path: "/email-verified",
    assertContent: async (page) => {
      await expect(page.locator(".alert.alert-success")).toContainText(
        "verified",
      );
    },
  },
  {
    path: "/install",
    assertContent: async (page) => {
      await expect(page.locator("h1")).toContainText(
        "Add Basement of Stinkology to your home screen",
      );
      await expect(
        page.locator('[data-cy="install-device-iphone"]'),
      ).toHaveCount(1);
    },
  },
  {
    path: "/privacy",
    assertContent: async (page) => {
      await expect(page.locator("article.prose h1")).toContainText(
        "Privacy notice",
      );
    },
  },
  {
    path: "/changelog",
    assertContent: async (page) => {
      await expect(page.locator('[data-cy="changelog-page"]')).toBeVisible();
      await expect(page.locator("article.prose h1")).toContainText(
        "Release Notes",
      );
    },
  },
];

test("shows public shell links, route content, exact links, and no auth-only links on every signed-out page", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  const activeRequests = trackRequests(page, isActiveRequest);

  for (const route of publicShellRoutes) {
    await page.goto(route.path);
    expect(new URL(page.url()).pathname).toBe(route.path);
    await route.assertContent(page);
    await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
    await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
    await expect(page.locator('[data-cy="public-brand"]')).toHaveAttribute(
      "href",
      "/",
    );
    await expect(page.locator('[data-cy="public-sign-in"]')).toHaveAttribute(
      "href",
      "/sign-in",
    );
    await expect(
      page.locator('[data-cy="public-nav-sign-in-mobile"]'),
    ).toHaveAttribute("href", "/sign-in");
    await expect(
      page.locator('[data-cy="public-nav-privacy-desktop"]'),
    ).toHaveAttribute("href", "/privacy");
    await expect(
      page.locator('[data-cy="public-nav-privacy-mobile"]'),
    ).toHaveAttribute("href", "/privacy");
    await expect(
      page.locator('[data-cy="public-footer-privacy"]'),
    ).toHaveAttribute("href", "/privacy");
    await expect(
      page.locator('[data-cy="public-footer-home"]'),
    ).toHaveAttribute("href", "/");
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
    await expect(
      page.locator('[data-cy="public-footer-changelog"]'),
    ).toHaveAttribute("href", "/changelog");
    await expect(
      page.locator('[data-cy="public-footer-changelog"]'),
    ).toHaveText("Release notes");
    await expect(
      page.locator('[data-cy="nav-install-desktop"]'),
    ).toHaveAttribute("href", "/install");
    await expect(
      page.locator('[data-cy="nav-install-mobile"]'),
    ).toHaveAttribute("href", "/install");
    await expect(
      page.locator(
        '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], a[href="/events"], a[href="/movies/what-to-watch"]',
      ),
    ).toHaveCount(0);
    await assertNoForbiddenShellLinks(page);
    await assertUniqueHrefs(
      page,
      '[data-cy="public-header"] a, [data-cy="public-footer"] a',
      ["/", "/changelog", "/faq", "/install", "/privacy", "/sign-in"],
    );
    expect(activeRequests.count()).toBe(0);
    const response = await context.request.get(route.path, {
      headers: { Accept: "text/html" },
    });
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('data-cy="public-header"');
    expect(body).toContain('data-cy="public-footer"');
    expect(body).not.toContain("api/events/active");
    expect(body).not.toContain("Unauthenticated");
    await assertSsrMobileMenuMarkup(page, body);
  }
});

test("keeps privacy article content under the shared shell", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/privacy");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
  await expect(page.locator("header")).toHaveCount(1);
  await expect(page.locator("article.prose h1")).toContainText(
    "Privacy notice",
  );
  await expect(page.locator("article.prose")).toContainText(
    "Effective December 22, 2026",
  );
  await expect(page.locator("article.prose")).toContainText(
    "Who is responsible",
  );
  await expect(page.locator("article.prose")).toContainText(
    "cjdierkens@gmail.com",
  );
});

test("shows the invite-required alert on sign-in", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in?error=InviteRequired");
  await expect(
    page.getByText(
      "This account hasn't been invited. Ask a group admin for an invitation.",
    ),
  ).toBeVisible();
  await expect(page.locator('input[name="email"]')).toHaveCount(1);
  await expect(page.locator('input[name="password"]')).toHaveCount(1);
  await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
});

test("keeps password-reset sent state invite-only", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.route(/\/api\/auth\/password-reset$/, (route) =>
    route.fulfill({ status: 204, body: "" }),
  );
  await page.goto("/password-reset");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("person@example.com");
  const resetResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/auth/password-reset" &&
      response.request().method() === "POST"
    );
  });
  await page.locator('button[type="submit"]').click();
  await resetResponse;
  await expect(
    page.getByText(
      "If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.",
    ),
  ).toBeVisible();
  await expect(page.locator('a[href="/sign-in"]').first()).toBeAttached();
  await expect(page.locator('a[href="/sign-up"]')).toHaveCount(0);
});

test("opens the mobile menu, supports native keyboard toggle, and closes on same-route/link click and route change", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/privacy");

  expect(
    await page
      .locator('[data-cy="public-mobile-menu"]')
      .evaluate((element) => element.tagName),
  ).toBe("DETAILS");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(page.locator('[data-cy="public-nav-menu"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="public-nav-privacy-desktop"]'),
  ).not.toBeVisible();

  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await expect(
    page.locator('[data-cy="public-nav-privacy-mobile"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).toBeVisible();

  await page.locator('[data-cy="public-nav-privacy-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/privacy");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).not.toBeVisible();

  await page.locator('[data-cy="public-nav-menu"]').click();
  await page.locator('[data-cy="public-nav-sign-in-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-in");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");

  await page.locator('[data-cy="public-nav-menu"]').click();
  await page.locator('[data-cy="public-brand"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");

  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await page.locator('[data-cy="public-brand"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");

  const activeSummary = await page.evaluate(() => {
    const summary = document.querySelector(
      '[data-cy="public-nav-menu"]',
    ) as HTMLElement | null;
    if (!summary) return false;
    summary.focus();
    return document.activeElement === summary;
  });
  expect(activeSummary).toBe(true);
  await page
    .locator('[data-cy="public-nav-menu"]')
    .evaluate((element) => (element as HTMLElement).click());
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).toBeVisible();
  await page
    .locator('[data-cy="public-nav-menu"]')
    .evaluate((element) => (element as HTMLElement).click());
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).not.toBeVisible();

  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await page.locator('[data-cy="public-nav-faq-mobile"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/faq");
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
});

test("keeps the native mobile menu usable without JavaScript or hydration", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/privacy");
  const response = await context.request.get("/privacy", {
    headers: { Accept: "text/html" },
  });
  const html = (await response.text()).replace(
    /<script[\s\S]*?<\/script>/gi,
    "",
  );
  await page.evaluate((markup) => {
    document.open();
    document.write(markup);
    document.close();
  }, html);
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toHaveAttribute("open");
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).not.toBeVisible();
  await page.locator('[data-cy="public-nav-menu"]').click();
  await expect(page.locator('[data-cy="public-mobile-menu"]')).toHaveAttribute(
    "open",
  );
  await expect(
    page.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).toBeVisible();
  await page.goto("/privacy");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
});

test("wraps signed-out 404 responses in the public shell", async ({
  harness,
}, testInfo: TestInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/missing-public-shell-test/i,
    "Expected 404 document responses for public-shell checks",
  );
  const { context, page } = await harness.guest();
  const response = await context.request.get("/missing-public-shell-test", {
    failOnStatusCode: false,
    headers: { Accept: "text/html" },
  });
  expect(response.status()).toBe(404);
  const body = await response.text();
  expect(body).toContain('data-cy="public-header"');
  expect(body).toContain('data-cy="public-footer"');
  expect(body).toContain('data-cy="public-footer-faq"');
  expect(body).toContain('href="/faq"');
  expect(body).not.toContain('data-cy="main-nav-drawer"');
  expect(body).not.toContain("api/events/active");
  expect(body).not.toContain("Unauthenticated");

  await page.goto("/missing-public-shell-test");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
});

test("hides public install links and landing install button in installed mode and shows desktop nav", async ({
  harness,
}) => {
  const { page: installedPage } = await harness.guest();
  await installedPage.setViewportSize({ width: 1280, height: 800 });
  await addStandaloneStub(installedPage);
  await installedPage.goto("/sign-in");
  await expect(
    installedPage.locator('[data-cy="nav-install-desktop"]'),
  ).toHaveCount(0);
  await expect(
    installedPage.locator('[data-cy="nav-install-mobile"]'),
  ).toHaveCount(0);
  await expect(
    installedPage.locator('[data-cy="sign-in-install-link"]'),
  ).toHaveCount(0);
  await expect(
    installedPage.locator('[data-cy="public-nav-privacy-desktop"]'),
  ).toBeVisible();
  await expect(
    installedPage.locator('[data-cy="public-nav-faq-desktop"]'),
  ).toBeVisible();
  await expect(
    installedPage.locator('[data-cy="public-footer-faq"]'),
  ).toHaveAttribute("href", "/faq");
  await expect(
    installedPage.locator('[data-cy="public-nav-privacy-mobile"]'),
  ).toHaveCount(1);
  await expect(
    installedPage.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).toHaveCount(1);
  await expect(
    installedPage.locator('[data-cy="public-sign-in"]'),
  ).toBeVisible();
  await expect(
    installedPage.locator('[data-cy="public-sign-in"]'),
  ).toHaveAttribute("href", "/sign-in");
  await expect(
    installedPage.locator('[data-cy="public-nav-sign-in-mobile"]'),
  ).toHaveAttribute("href", "/sign-in");
  await assertUniqueHrefs(
    installedPage,
    '[data-cy="public-header"] a, [data-cy="public-footer"] a',
    ["/", "/changelog", "/faq", "/privacy", "/sign-in"],
  );

  await installedPage.goto("/");
  await expect(
    installedPage.locator('[data-cy="public-landing"]'),
  ).toBeVisible();
  await expect(
    installedPage.locator('[data-cy="public-landing-install"]'),
  ).toHaveCount(0);
  await expect(
    installedPage.locator('[data-cy="public-landing-sign-in"]'),
  ).toHaveAttribute("href", "/sign-in");
  await assertUniqueHrefs(installedPage, '[data-cy="public-landing"] a', [
    "/sign-in",
  ]);

  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/install");
  await expect(
    page.locator('[data-cy="public-nav-privacy-desktop"]'),
  ).toBeVisible();
  await expect(page.locator('[data-cy="public-sign-in"]')).toBeVisible();
  await expect(page.locator('[data-cy="nav-install-desktop"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="public-mobile-menu"]'),
  ).not.toBeVisible();
  await page.locator('[data-cy="public-nav-privacy-desktop"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/privacy");
  await page.locator('[data-cy="public-sign-in"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-in");
});

test("renders the approved landing copy and makes no active-event or preview requests signed out", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  const activeRequests = trackRequests(page, isActiveRequest);
  const previewRequests = trackRequests(page, isPreviewRequest);
  await page.goto("/");

  expect(new URL(page.url()).pathname).toBe("/");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-landing"]')).toBeVisible();
  expect(
    await page
      .locator('[data-cy="public-landing-heading"]')
      .evaluate((element) => element.textContent?.trim() ?? ""),
  ).toBe("A private movie club for our friends.");
  await expect(page.locator('[data-cy="public-landing-intro"]')).toContainText(
    "Basement of Stinkology is where we add movies to the group watchlist",
  );
  await expect(page.locator('[data-cy="public-landing-intro"]')).toContainText(
    "keep a log of what we've watched together.",
  );
  await expect(
    page.locator('[data-cy="public-landing-sign-in"]'),
  ).toHaveAttribute("href", "/sign-in");
  await expect(
    page.locator('[data-cy="public-landing-install"]'),
  ).toHaveAttribute("href", "/install");
  await assertUniqueHrefs(page, '[data-cy="public-landing"] a', [
    "/install",
    "/sign-in",
  ]);
  await assertUniqueHrefs(
    page,
    '[data-cy="public-header"] a, [data-cy="public-footer"] a',
    ["/", "/changelog", "/faq", "/install", "/privacy", "/sign-in"],
  );

  await expect(page.locator('[data-cy="public-landing-step"]')).toHaveCount(3);
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(0),
  ).toContainText("Add picks");
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(0),
  ).toContainText("Put movies you want to see on the group watchlist.");
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(1),
  ).toContainText("See what's next");
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(1),
  ).toContainText("Check what everyone is interested in before movie night.");
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(2),
  ).toContainText("Keep the log");
  await expect(
    page.locator('[data-cy="public-landing-step"]').nth(2),
  ).toContainText(
    "Record what we watched at each event so we remember over the years.",
  );

  await expect(
    page.locator(
      '[data-cy="home-hub"], [data-cy="home-loading"], [data-cy="home-no-active-event"], [data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"]',
    ),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="public-landing"] img')).toHaveCount(0);
  const landingText = await page
    .locator('[data-cy="public-landing"]')
    .evaluate((element) => element.textContent ?? "");
  expect(landingText).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  expect(landingText).not.toContain("Stinkfest");
  await expect(
    page.locator(
      '[data-cy="public-landing"] a[href="/events"], [data-cy="public-landing"] a[href="/movies/what-to-watch"]',
    ),
  ).toHaveCount(0);
  const bodyText = await page
    .locator("body")
    .evaluate((element) => element.textContent ?? "");
  expect(bodyText).not.toMatch(
    /invite[\s-]?only|request an invite|ask for an invite/i,
  );

  expect(activeRequests.count()).toBe(0);
  expect(previewRequests.count()).toBe(0);
  const response = await context.request.get("/", {
    headers: { Accept: "text/html" },
  });
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toContain('data-cy="public-landing"');
  expect(body).toContain('data-cy="public-header"');
  expect(body).toContain('data-cy="public-footer"');
  expect(body).not.toContain("api/events/active");
  expect(body).not.toContain("Unauthenticated");
  expect(body).not.toContain('data-cy="main-nav-drawer"');
  expect(body).not.toContain('data-cy="sign-out"');
  expect(body).not.toContain('data-cy="sign-out-mobile"');
  await assertSsrMobileMenuMarkup(page, body);
});

test("navigates from the landing Sign in button to sign-in", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/");
  await page.locator('[data-cy="public-landing-sign-in"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-in");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator("input[name=email]")).toHaveCount(1);
});

test("renders signed-out public pages without hydration warnings or console errors", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await captureConsole(page);
  for (const route of ["/", "/sign-in", "/install", "/privacy", "/changelog"]) {
    await page.goto(route);
    await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
    if (route === "/") {
      await expect(page.locator('[data-cy="public-landing"]')).toBeVisible();
    }
    await waitForHydration(page);
    await assertNoHydrationOrConsoleErrors(page);
  }
});

test("fetches the active event once on session acquisition, not on same-id refresh, and clears on sign-out without request", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, {
    body: publicActiveEventPayload,
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/install");
  await waitForInstallPageMounted(page);
  expect(activeRequests.count()).toBe(0);

  let currentSession: Record<string, unknown> = editorSessionPayload;
  await page.route(sessionRoute, (route) =>
    fulfillJson(route, 200, currentSession),
  );
  let sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect.poll(() => activeRequests.count()).toBe(1);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);

  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Stinkfest 26" }),
  ).toBeVisible();

  sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect.poll(() => activeRequests.count()).toBe(1);

  currentSession = {};
  sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(0);
  expect(activeRequests.count()).toBe(1);
});

test("transitions the landing to the signed-in hub on session acquisition with one shared active-event request", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, {
    body: publicActiveEventPayload,
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await captureConsole(page);
  await page.goto("/");
  await expect(page.locator('[data-cy="public-landing"]')).toBeVisible();
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(0);
  expect(activeRequests.count()).toBe(0);
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect.poll(() => activeRequests.count()).toBe(1);
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(1);
  await expect(
    page.locator(
      '[data-cy="public-landing"], [data-cy="public-header"], [data-cy="public-footer"]',
    ),
  ).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  const signOutHref = await page
    .locator('[data-cy="sign-out"]')
    .getAttribute("href");
  expect(signOutHref).toContain("/api/auth/signout?callbackUrl=");
  expect(activeRequests.count()).toBe(1);
  await waitForHydration(page);
  await assertNoHydrationOrConsoleErrors(page);
});

test("shares active-event error state and retries through the shared entry", async ({
  harness,
}, testInfo: TestInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/events\/active/i,
    "Expected 500 active-event failure during retry coverage",
  );
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  let failActive = true;
  await page.route(activeRoute, async (route) => {
    if (failActive) {
      await fulfillJson(route, 500, {
        statusCode: 500,
        statusMessage: "Internal Server Error",
      });
      return;
    }
    await fulfillJson(route, 200, activeEventResponse("Shared Watch Event"));
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/");
  expect(activeRequests.count()).toBe(0);
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect.poll(() => activeRequests.count()).toBe(1);
  await expect(page.locator('[data-cy="home-error"]')).toHaveCount(1);
  expect(activeRequests.count()).toBe(1);

  failActive = false;
  await page.locator('[data-cy="home-error-retry"]').click();
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(1);
  await expect.poll(() => activeRequests.count()).toBe(2);
  expect(activeRequests.count()).toBe(2);
  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Shared Watch Event" }),
  ).toBeVisible();
});

test("refetches the active event after a session switch during an in-flight watcher fetch", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  const gate = createGate();
  let activeEventRequests = 0;
  await page.route(activeRoute, async (route) => {
    activeEventRequests += 1;
    if (activeEventRequests === 1) {
      await gate.wait;
      await fulfillJson(route, 200, activeEventResponse("Stale Event A"));
      return;
    }
    await fulfillJson(route, 200, activeEventResponse("Fresh Event B"));
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/install");
  await waitForInstallPageMounted(page);
  expect(activeRequests.count()).toBe(0);

  let currentSession: Record<string, unknown> = editorSessionPayload;
  await page.route(sessionRoute, (route) =>
    fulfillJson(route, 200, currentSession),
  );
  let sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect.poll(() => activeRequests.count()).toBe(1);

  currentSession = editorBSessionPayload;
  sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  gate.release();
  await expect.poll(() => activeRequests.count()).toBe(2);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Fresh Event B" }),
  ).toBeVisible();
});

test("refetches the active event when a session switch arrives during a direct initial fetch", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  const gate = createGate();
  let activeEventRequests = 0;
  await page.route(activeRoute, async (route) => {
    activeEventRequests += 1;
    if (activeEventRequests === 1) {
      await gate.wait;
      await fulfillJson(route, 200, activeEventResponse("Stale Event A"));
      return;
    }
    await fulfillJson(route, 200, activeEventResponse("Fresh Event B"));
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/install");
  await waitForInstallPageMounted(page);
  expect(activeRequests.count()).toBe(0);

  let currentSession: Record<string, unknown> = editorSessionPayload;
  await page.route(sessionRoute, (route) =>
    fulfillJson(route, 200, currentSession),
  );
  let sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect.poll(() => activeRequests.count()).toBe(1);

  await page.locator('.navbar a[href="/"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");

  currentSession = editorBSessionPayload;
  sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  gate.release();
  await expect.poll(() => activeRequests.count()).toBe(2);
  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Fresh Event B" }),
  ).toBeVisible();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Stale Event A" }),
  ).toHaveCount(0);
});

test("makes one active-event request after a settled session switch with multiple mounted watchers", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  const gate = createGate();
  let activeEventRequests = 0;
  await page.route(activeRoute, async (route) => {
    activeEventRequests += 1;
    if (activeEventRequests === 1) {
      await gate.wait;
      await fulfillJson(route, 200, activeEventResponse("Stale Event A"));
      return;
    }
    await fulfillJson(route, 200, activeEventResponse("Fresh Event B"));
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  const activeRequests = trackRequests(page, isActiveRequest);
  await page.goto("/");
  await waitForHydration(page);

  let currentSession: Record<string, unknown> = editorSessionPayload;
  await page.route(sessionRoute, (route) =>
    fulfillJson(route, 200, currentSession),
  );
  let sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  gate.release();
  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "Stale Event A",
  );
  await expect.poll(() => activeRequests.count()).toBe(1);

  currentSession = editorBSessionPayload;
  sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect.poll(() => activeRequests.count()).toBe(2);
  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Fresh Event B" }),
  ).toBeVisible();
});

test("renders signed-in home without public shell and reuses active-event state on watch-list navigation when a session token is provided", async ({
  harness,
}) => {
  const db = getDb();
  const seededEditor = await db.query(
    'select id, email, role, "emailVerified" from "User" where id = $1',
    [TEST_USERS.editor.id],
  );
  expect(seededEditor.rows[0]).toMatchObject({
    email: TEST_USERS.editor.email,
    role: "EDITOR",
    emailVerified: true,
  });
  expect((await getEmulatorUser(TEST_USERS.editor.email)).email).toBe(
    TEST_USERS.editor.email,
  );

  const { page } = await harness.asUser("editor");
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, {
    body: activeEventResponse("Shared Watch Event"),
  });
  await mockJsonRoute(page, previewRoute, { body: { results: {} } });
  await mockJsonRoute(page, watchListRoute, { body: [] });
  const activeRequests = trackRequests(page, isActiveRequest);
  await captureConsole(page);
  await page.goto("/");

  await expect(page.locator('[data-cy="home-hub"]')).toHaveCount(1);
  await expect(
    page.locator(
      '[data-cy="public-landing"], [data-cy="public-header"], [data-cy="public-footer"]',
    ),
  ).toHaveCount(0);
  await waitForHydration(page);
  await assertNoHydrationOrConsoleErrors(page);
  const signOutHref = await page
    .locator('[data-cy="sign-out"]')
    .getAttribute("href");
  expect(signOutHref).toContain("/api/auth/signout?callbackUrl=");
  expect(activeRequests.count()).toBe(0);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  const sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect.poll(() => activeRequests.count()).toBe(1);
  await expect(page.locator('[data-cy="home-event-name"]')).toContainText(
    "Shared Watch Event",
  );

  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await page
    .locator('.dropdown-content a[href="/users/me/watch-list"]')
    .click();
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe("/users/me/watch-list");
  await expect(page.locator("h1")).toContainText("Shared Watch Event");
  expect(activeRequests.count()).toBe(1);
  const detailsOpen = await page
    .locator("summary", { hasText: "Watch Lists" })
    .evaluate((element) =>
      Boolean(element.closest("details")?.hasAttribute("open")),
    );
  if (!detailsOpen) {
    await page.locator("summary", { hasText: "Watch Lists" }).click();
  }
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Shared Watch Event" }),
  ).toBeVisible();
});

test("keeps public header brand inside narrow viewports and switches container brand size", async ({
  harness,
}, testInfo: TestInfo) => {
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 404.*\/missing-public-shell-test/i,
    "Expected 404 document responses for public-shell checks",
  );
  const { page } = await harness.guest();
  const compactViewports = [
    { width: 252, height: 560 },
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 375, height: 812 },
  ];
  const compactRoutes = [
    "/",
    "/faq",
    "/privacy",
    "/changelog",
    "/install",
    "/sign-in",
    "/missing-public-shell-test",
  ];
  const fullViewports = [
    { width: 420, height: 800 },
    { width: 640, height: 812 },
    { width: 1280, height: 800 },
  ];

  for (const viewport of compactViewports) {
    await page.setViewportSize(viewport);
    for (const route of compactRoutes) {
      const response = await page.goto(route);
      if (route !== "/missing-public-shell-test") {
        expect(response?.status(), `${route} status`).toBeLessThan(400);
      }
      await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
      await waitForHydration(page);
      const metrics = await page.evaluate(() => {
        const header = document.querySelector(
          '[data-cy="public-header"]',
        ) as HTMLElement;
        const brand = document.querySelector(
          '[data-cy="public-brand"]',
        ) as HTMLElement;
        const root = document.documentElement;
        const headerWidth = header.getBoundingClientRect().width;
        const fontSize = Number.parseFloat(getComputedStyle(brand).fontSize);
        const brandRect = brand.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(brand);
        const lineRects = Array.from(range.getClientRects()).filter(
          (line) => line.width > 0 && line.height > 0,
        );
        return {
          headerWidth,
          fontSize,
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
          brandLeft: brandRect.left,
          brandRight: brandRect.right,
          brandText: brand.textContent?.replace(/\s+/g, " ").trim() ?? "",
          lineRects: lineRects.map((line) => ({
            left: line.left,
            right: line.right,
          })),
        };
      });
      expect(metrics.headerWidth).toBeLessThan(384);
      expect(metrics.fontSize).toBe(metrics.headerWidth < 304 ? 12 : 16);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.brandLeft).toBeGreaterThanOrEqual(0);
      expect(metrics.brandRight).toBeLessThanOrEqual(metrics.clientWidth);
      expect(metrics.brandText).toBe("Basement of Stinkology");
      expect(metrics.lineRects).toHaveLength(1);
      expect(metrics.lineRects[0].left).toBeGreaterThanOrEqual(
        metrics.brandLeft - 1,
      );
      expect(metrics.lineRects[0].right).toBeLessThanOrEqual(
        metrics.brandRight + 1,
      );
      expect(metrics.lineRects[0].left).toBeGreaterThanOrEqual(0);
      expect(metrics.lineRects[0].right).toBeLessThanOrEqual(
        metrics.clientWidth,
      );
    }

    await page.goto("/privacy");
    await waitForHydration(page);
    await page.locator('[data-cy="public-nav-menu"]').click();
    await expect(
      page.locator('[data-cy="public-mobile-menu"]'),
    ).toHaveAttribute("open");
    await expect(
      page.locator('[data-cy="public-mobile-menu"] ul'),
    ).toBeVisible();
    const menuMetrics = await page.evaluate(() => {
      const menu = document.querySelector(
        '[data-cy="public-mobile-menu"] ul',
      ) as HTMLElement;
      const menuRect = menu.getBoundingClientRect();
      const root = document.documentElement;
      return {
        width: menuRect.width,
        height: menuRect.height,
        left: menuRect.left,
        right: menuRect.right,
        bottom: menuRect.bottom,
        clientWidth: root.clientWidth,
        innerHeight: window.innerHeight,
      };
    });
    expect(menuMetrics.width).toBeGreaterThan(0);
    expect(menuMetrics.height).toBeGreaterThan(0);
    expect(menuMetrics.left).toBeGreaterThanOrEqual(0);
    expect(menuMetrics.right).toBeLessThanOrEqual(menuMetrics.clientWidth);
    expect(menuMetrics.bottom).toBeLessThanOrEqual(menuMetrics.innerHeight);
    await page.locator('[data-cy="public-nav-menu"]').click();
    await expect(
      page.locator('[data-cy="public-mobile-menu"]'),
    ).not.toHaveAttribute("open");
  }

  for (const viewport of fullViewports) {
    await page.setViewportSize(viewport);
    await page.goto("/privacy");
    await waitForHydration(page);
    const metrics = await page.evaluate(() => {
      const header = document.querySelector(
        '[data-cy="public-header"]',
      ) as HTMLElement;
      const brand = document.querySelector(
        '[data-cy="public-brand"]',
      ) as HTMLElement;
      const root = document.documentElement;
      const headerWidth = header.getBoundingClientRect().width;
      const fontSize = Number.parseFloat(getComputedStyle(brand).fontSize);
      const brandRect = brand.getBoundingClientRect();
      return {
        headerWidth,
        fontSize,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        brandLeft: brandRect.left,
        brandRight: brandRect.right,
      };
    });
    expect(metrics.headerWidth).toBeGreaterThanOrEqual(384);
    expect(metrics.fontSize).toBe(20);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.brandLeft).toBeGreaterThanOrEqual(0);
    expect(metrics.brandRight).toBeLessThanOrEqual(metrics.clientWidth);

    if (viewport.width >= 1024) {
      await expect(
        page.locator('[data-cy="public-nav-faq-desktop"]'),
      ).toBeVisible();
      await expect(
        page.locator('[data-cy="public-mobile-menu"]'),
      ).not.toBeVisible();
    } else {
      await expect(page.locator('[data-cy="public-nav-menu"]')).toBeVisible();
    }
  }

  for (const boundary of [
    { width: 303, expectedFontSize: 12 },
    { width: 304, expectedFontSize: 16 },
  ]) {
    await page.setViewportSize({ width: boundary.width, height: 560 });
    await page.goto("/privacy");
    await waitForHydration(page);
    const metrics = await page.evaluate(() => {
      const header = document.querySelector(
        '[data-cy="public-header"]',
      ) as HTMLElement;
      const brand = document.querySelector(
        '[data-cy="public-brand"]',
      ) as HTMLElement;
      const root = document.documentElement;
      const headerWidth = header.getBoundingClientRect().width;
      const fontSize = Number.parseFloat(getComputedStyle(brand).fontSize);
      const brandRect = brand.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(brand);
      const lineRects = Array.from(range.getClientRects()).filter(
        (line) => line.width > 0 && line.height > 0,
      );
      return {
        headerWidth,
        fontSize,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        brandLeft: brandRect.left,
        brandRight: brandRect.right,
        lineRects: lineRects.map((line) => ({
          left: line.left,
          right: line.right,
        })),
      };
    });
    if (boundary.width === 303) {
      expect(metrics.headerWidth).toBeLessThan(304);
    } else {
      expect(metrics.headerWidth).toBeGreaterThanOrEqual(304);
    }
    expect(metrics.fontSize).toBe(boundary.expectedFontSize);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.brandLeft).toBeGreaterThanOrEqual(0);
    expect(metrics.brandRight).toBeLessThanOrEqual(metrics.clientWidth + 1);
    expect(metrics.lineRects).toHaveLength(1);
    expect(metrics.lineRects[0].left).toBeGreaterThanOrEqual(
      metrics.brandLeft - 1,
    );
    expect(metrics.lineRects[0].right).toBeLessThanOrEqual(
      metrics.brandRight + 1,
    );
  }
});

test("keeps signed-in nav mode and content clear across breakpoint widths", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await visitSignedInHome(page, adminSessionPayload);

  const drawerViewports = [
    { width: 1024, height: 768 },
    { width: 1100, height: 800 },
    { width: 1200, height: 800 },
    { width: 1279, height: 800 },
  ];

  for (const viewport of drawerViewports) {
    await page.setViewportSize(viewport);
    await expect(page.locator('[data-cy="main-nav-drawer"]')).toBeVisible();
    await expect(page.locator('[data-cy="nav-faq-desktop"]')).not.toBeVisible();
    await expect(page.locator('[data-cy="signed-in-brand"]')).not.toBeVisible();
    const layout = await page.evaluate(() => {
      const navbar = document.querySelector(".navbar") as HTMLElement;
      const hub = document.querySelector('[data-cy="home-hub"]') as HTMLElement;
      const root = document.documentElement;
      return {
        hubTop: hub.getBoundingClientRect().top,
        navbarBottom: navbar.getBoundingClientRect().bottom,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
      };
    });
    expect(layout.hubTop).toBeGreaterThanOrEqual(layout.navbarBottom);
    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
    await page.locator('[data-cy="main-nav-drawer"]').click();
    await expect(page.locator(".drawer-side")).toBeVisible();
    await expect(page.locator(".drawer-side")).toHaveCSS("opacity", "1");
    await expect(page.locator(".drawer-side")).toHaveCSS(
      "visibility",
      "visible",
    );
    const openMetrics = await page.evaluate(() => {
      const side = document.querySelector(".drawer-side") as HTMLElement;
      const style = getComputedStyle(side);
      const panel = side.querySelector(":scope > ul") as HTMLElement;
      const panelRect = panel.getBoundingClientRect();
      const root = document.documentElement;
      return {
        visibility: style.visibility,
        opacity: Number.parseFloat(style.opacity || "0"),
        panelLeft: panelRect.left,
        panelRight: panelRect.right,
        clientWidth: root.clientWidth,
      };
    });
    expect(openMetrics.visibility).toBe("visible");
    expect(openMetrics.opacity).toBe(1);
    expect(Math.round(openMetrics.panelLeft)).toBe(0);
    expect(openMetrics.panelLeft).toBeGreaterThanOrEqual(0);
    expect(openMetrics.panelRight).toBeLessThanOrEqual(openMetrics.clientWidth);
    await page.evaluate(() => {
      const side = document.querySelector(".drawer-side") as HTMLElement;
      side.scrollTop = side.scrollHeight;
    });
    const signOut = page.locator('[data-cy="sign-out-mobile"]');
    await expect(signOut).toBeVisible();
    const signOutMetrics = await signOut.evaluate((link) => {
      const win = link.ownerDocument.defaultView;
      const root = link.ownerDocument.documentElement;
      const rect = link.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        clientWidth: root.clientWidth,
        innerHeight: win?.innerHeight ?? 0,
        href: link.getAttribute("href") ?? "",
      };
    });
    expect(signOutMetrics.left).toBeGreaterThanOrEqual(0);
    expect(signOutMetrics.right).toBeLessThanOrEqual(
      signOutMetrics.clientWidth,
    );
    expect(signOutMetrics.top).toBeGreaterThanOrEqual(0);
    expect(signOutMetrics.bottom).toBeLessThanOrEqual(
      signOutMetrics.innerHeight,
    );
    expect(signOutMetrics.href).toMatch(/^\/api\/auth\/signout\?callbackUrl=/);

    const refreshButton = page.locator('[data-cy="refresh-movie-json-mobile"]');
    await expect(refreshButton).toBeVisible();
    await expect(refreshButton).toContainText("Refresh Movie Json");
    const refreshMetrics = await refreshButton.evaluate((button) => {
      const win = button.ownerDocument.defaultView;
      const root = button.ownerDocument.documentElement;
      const rect = button.getBoundingClientRect();
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        clientWidth: root.clientWidth,
        innerHeight: win?.innerHeight ?? 0,
      };
    });
    expect(refreshMetrics.left).toBeGreaterThanOrEqual(0);
    expect(refreshMetrics.right).toBeLessThanOrEqual(
      refreshMetrics.clientWidth,
    );
    expect(refreshMetrics.top).toBeGreaterThanOrEqual(0);
    expect(refreshMetrics.bottom).toBeLessThanOrEqual(
      refreshMetrics.innerHeight,
    );
    await page.locator('[data-cy="main-nav-drawer"]').click();
    await expect(page.locator(".drawer-side")).not.toBeVisible();
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('[data-cy="main-nav-drawer"]')).not.toBeVisible();
  await expect(page.locator(".drawer-side")).not.toBeVisible();
  await expect(page.locator('[data-cy="signed-in-brand"]')).toBeVisible();
  await expect(page.locator('[data-cy="nav-faq-desktop"]')).toBeVisible();
  const desktopLayout = await page.evaluate(() => {
    const navbar = document.querySelector(".navbar") as HTMLElement;
    const hub = document.querySelector('[data-cy="home-hub"]') as HTMLElement;
    return {
      navbarHeight: navbar.getBoundingClientRect().height,
      hubTop: hub.getBoundingClientRect().top,
      navbarBottom: navbar.getBoundingClientRect().bottom,
    };
  });
  expect(desktopLayout.navbarHeight).toBeLessThanOrEqual(84);
  expect(desktopLayout.hubTop).toBeGreaterThanOrEqual(
    desktopLayout.navbarBottom,
  );
  await page.locator("summary", { hasText: "Watch Lists" }).click();
  await expect(
    page.locator(".dropdown-content").filter({ hasText: "Stinkfest 26" }),
  ).toBeVisible();
});

test("keeps signed-in drawer reachable on short viewports", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 375, height: 812 });
  await visitSignedInHome(page, adminSessionPayload);

  const viewports = [
    { width: 252, height: 560 },
    { width: 303, height: 560 },
    { width: 304, height: 560 },
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 375, height: 667 },
    { width: 375, height: 812 },
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.locator('[data-cy="main-nav-drawer"]').click();
    await expect(page.locator(".drawer-side")).toBeVisible();
    await expect(page.locator(".drawer-side")).toHaveCSS("opacity", "1");
    await expect(page.locator(".drawer-side")).toHaveCSS(
      "visibility",
      "visible",
    );
    const panelMetrics = await page.evaluate(() => {
      const side = document.querySelector(".drawer-side") as HTMLElement;
      const style = getComputedStyle(side);
      const panel = side.querySelector(":scope > ul") as HTMLElement;
      const panelRect = panel.getBoundingClientRect();
      const root = document.documentElement;
      return {
        visibility: style.visibility,
        opacity: Number.parseFloat(style.opacity || "0"),
        panelLeft: panelRect.left,
        panelRight: panelRect.right,
        clientWidth: root.clientWidth,
      };
    });
    expect(panelMetrics.visibility).toBe("visible");
    expect(panelMetrics.opacity).toBe(1);
    expect(Math.round(panelMetrics.panelLeft)).toBe(0);
    expect(panelMetrics.panelLeft).toBeGreaterThanOrEqual(0);
    expect(panelMetrics.panelRight).toBeLessThanOrEqual(
      panelMetrics.clientWidth,
    );
    const metrics = await page.evaluate(() => {
      const side = document.querySelector(".drawer-side") as HTMLElement;
      const rect = side.getBoundingClientRect();
      const style = getComputedStyle(side);
      const root = document.documentElement;
      const panel = side.querySelector(":scope > ul") as HTMLElement;
      const panelRect = panel.getBoundingClientRect();
      const panelStyle = getComputedStyle(panel);
      const contentWidth =
        panel.clientWidth -
        parseFloat(panelStyle.paddingLeft) -
        parseFloat(panelStyle.paddingRight);
      const drawerBrand = panel.querySelector(
        "li:first-child a",
      ) as HTMLElement;
      const brandRect = drawerBrand.getBoundingClientRect();
      const brandLi = drawerBrand.closest("li") as HTMLElement;
      const liRect = brandLi.getBoundingClientRect();
      const nextLi = brandLi.nextElementSibling as HTMLElement | null;
      let lineCount = 0;
      if (contentWidth < 272) {
        const range = document.createRange();
        range.selectNodeContents(drawerBrand);
        lineCount = Array.from(range.getClientRects()).filter(
          (line) => line.width > 0 && line.height > 0,
        ).length;
      }
      return {
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
        innerHeight: window.innerHeight,
        left: rect.left,
        right: rect.right,
        clientWidth: root.clientWidth,
        panelLeft: panelRect.left,
        panelRight: panelRect.right,
        panelWidth: Math.round(panelRect.width),
        minWidth: Math.min(320, root.clientWidth),
        contentWidth,
        brandFontSize: Number.parseFloat(
          getComputedStyle(drawerBrand).fontSize,
        ),
        brandScrollHeight: drawerBrand.scrollHeight,
        brandClientHeight: drawerBrand.clientHeight,
        brandLeft: brandRect.left,
        brandRight: brandRect.right,
        brandTop: brandRect.top,
        brandBottom: brandRect.bottom,
        liTop: liRect.top,
        liBottom: liRect.bottom,
        liLeft: liRect.left,
        liRight: liRect.right,
        nextLiTop: nextLi?.getBoundingClientRect().top ?? null,
        brandLiBottom: brandLi.getBoundingClientRect().bottom,
        lineCount,
        overflowY: style.overflowY,
        scrollHeight: side.scrollHeight,
        sideClientHeight: side.clientHeight,
      };
    });
    expect(metrics.top).toBe(64);
    expect(metrics.bottom).toBe(metrics.innerHeight);
    expect(metrics.left).toBeGreaterThanOrEqual(0);
    expect(metrics.right).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.panelLeft).toBeGreaterThanOrEqual(0);
    expect(metrics.panelRight).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.panelWidth).toBe(metrics.minWidth);
    expect(metrics.brandFontSize).toBe(metrics.contentWidth < 272 ? 14 : 20);
    expect(metrics.brandScrollHeight).toBeLessThanOrEqual(
      metrics.brandClientHeight + 1,
    );
    expect(metrics.brandLeft).toBeGreaterThanOrEqual(0);
    expect(metrics.brandRight).toBeLessThanOrEqual(metrics.clientWidth);
    expect(metrics.brandTop).toBeGreaterThanOrEqual(64);
    expect(metrics.brandTop).toBeGreaterThanOrEqual(metrics.liTop - 1);
    expect(metrics.brandBottom).toBeLessThanOrEqual(metrics.liBottom + 1);
    expect(metrics.brandLeft).toBeGreaterThanOrEqual(metrics.liLeft - 1);
    expect(metrics.brandRight).toBeLessThanOrEqual(metrics.liRight + 1);
    if (metrics.contentWidth < 272) {
      expect(metrics.lineCount).toBe(1);
    }
    if (metrics.nextLiTop !== null) {
      expect(metrics.brandLiBottom).toBeLessThanOrEqual(metrics.nextLiTop + 1);
    }
    expect(["auto", "scroll"]).toContain(metrics.overflowY);
    if (viewport.height <= 667) {
      expect(metrics.scrollHeight).toBeGreaterThan(metrics.sideClientHeight);
    } else {
      expect(metrics.scrollHeight).toBeGreaterThanOrEqual(
        metrics.sideClientHeight,
      );
    }
    await page.evaluate(() => {
      const side = document.querySelector(".drawer-side") as HTMLElement;
      side.scrollTop = side.scrollHeight;
    });
    const signOut = page.locator('[data-cy="sign-out-mobile"]');
    await expect(signOut).toBeVisible();
    const signOutMetrics = await signOut.evaluate((link) => {
      const side = link.closest(".drawer-side") as HTMLElement;
      const sideRect = side.getBoundingClientRect();
      const root = link.ownerDocument.documentElement;
      const rect = link.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        top: rect.top,
        bottom: rect.bottom,
        sideTop: sideRect.top,
        sideBottom: sideRect.bottom,
        left: rect.left,
        right: rect.right,
        clientWidth: root.clientWidth,
        href: link.getAttribute("href") ?? "",
      };
    });
    expect(signOutMetrics.width).toBeGreaterThan(0);
    expect(signOutMetrics.height).toBeGreaterThan(0);
    expect(signOutMetrics.top).toBeGreaterThanOrEqual(signOutMetrics.sideTop);
    expect(signOutMetrics.bottom).toBeLessThanOrEqual(
      signOutMetrics.sideBottom,
    );
    expect(signOutMetrics.left).toBeGreaterThanOrEqual(0);
    expect(signOutMetrics.right).toBeLessThanOrEqual(
      signOutMetrics.clientWidth,
    );
    expect(signOutMetrics.href).toMatch(/^\/api\/auth\/signout\?callbackUrl=/);
    const refreshButton = page.locator('[data-cy="refresh-movie-json-mobile"]');
    await expect(refreshButton).toBeVisible();
    await expect(refreshButton).toContainText("Refresh Movie Json");
    const refreshMetrics = await refreshButton.evaluate((button) => {
      const side = button.closest(".drawer-side") as HTMLElement;
      const sideRect = side.getBoundingClientRect();
      const root = button.ownerDocument.documentElement;
      const rect = button.getBoundingClientRect();
      return {
        width: rect.width,
        height: rect.height,
        top: rect.top,
        bottom: rect.bottom,
        sideTop: sideRect.top,
        sideBottom: sideRect.bottom,
        left: rect.left,
        right: rect.right,
        clientWidth: root.clientWidth,
      };
    });
    expect(refreshMetrics.width).toBeGreaterThan(0);
    expect(refreshMetrics.height).toBeGreaterThan(0);
    expect(refreshMetrics.top).toBeGreaterThanOrEqual(refreshMetrics.sideTop);
    expect(refreshMetrics.bottom).toBeLessThanOrEqual(
      refreshMetrics.sideBottom,
    );
    expect(refreshMetrics.left).toBeGreaterThanOrEqual(0);
    expect(refreshMetrics.right).toBeLessThanOrEqual(
      refreshMetrics.clientWidth,
    );
    await page.locator('[data-cy="main-nav-drawer"]').click();
    await expect(page.locator(".drawer-side")).not.toBeVisible();
  }
});
