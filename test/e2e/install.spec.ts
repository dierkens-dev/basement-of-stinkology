import type { Page } from "@playwright/test";
import { mockJsonRoute } from "./support/routes";
import { expect, test, waitForHydration } from "./support/test";

const expectedIcons = [
  {
    src: "/icons/icon-192.png",
    sizes: "192x192",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icons/icon-512.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "any",
  },
  {
    src: "/icons/icon-512-maskable.png",
    sizes: "512x512",
    type: "image/png",
    purpose: "maskable",
  },
];

type CapturedWindow = Window & {
  __consoleMessages?: string[];
};

async function addDisplayModeStub(page: Page, matchedQuery: string) {
  await page.addInitScript((queryToMatch) => {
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
      if (query === queryToMatch) {
        return makeResult(query, true);
      }
      if (originalMatchMedia) {
        return originalMatchMedia(query);
      }
      return makeResult(query, false);
    }) as typeof window.matchMedia;
  }, matchedQuery);
}

async function addStandaloneStub(page: Page) {
  await addDisplayModeStub(page, "(display-mode: standalone)");
}

async function addNavigatorOverrides(
  page: Page,
  overrides: {
    userAgent?: string;
    platform?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
  },
) {
  await page.addInitScript((values) => {
    if (values.userAgent !== undefined) {
      Object.defineProperty(navigator, "userAgent", {
        value: values.userAgent,
        configurable: true,
      });
    }
    if (values.platform !== undefined) {
      Object.defineProperty(navigator, "platform", {
        value: values.platform,
        configurable: true,
      });
    }
    if (values.maxTouchPoints !== undefined) {
      Object.defineProperty(navigator, "maxTouchPoints", {
        value: values.maxTouchPoints,
        configurable: true,
      });
    }
    if (values.standalone !== undefined) {
      Object.defineProperty(navigator, "standalone", {
        value: values.standalone,
        configurable: true,
      });
    }
  }, overrides);
}

function deviceCards(page: Page) {
  return page.locator('[data-cy^="install-device-"]');
}

async function waitForInstallPageMounted(page: Page) {
  await expect(
    page.locator('[data-cy="install-device-desktop"][data-matched="true"]'),
  ).toHaveCount(1);
}

async function captureConsole(page: Page) {
  await page.addInitScript(() => {
    const messages: string[] = [];
    const target = window as Window & { __consoleMessages?: string[] };
    target.__consoleMessages = messages;
    const winConsole = window.console;
    const originalWarn = winConsole.warn.bind(winConsole);
    const originalError = winConsole.error.bind(winConsole);
    winConsole.warn = (...args: unknown[]) => {
      messages.push(`warn:${args.map(String).join(" ")}`);
      originalWarn(...args);
    };
    winConsole.error = (...args: unknown[]) => {
      messages.push(`error:${args.map(String).join(" ")}`);
      originalError(...args);
    };
  });
}

async function getConsoleMessages(page: Page) {
  return page.evaluate(
    () => (window as CapturedWindow).__consoleMessages ?? [],
  );
}

async function dispatchInstallPrompt(
  page: Page,
  outcome: "accepted" | "dismissed" = "accepted",
  options: { reject?: boolean; alias?: string } = {},
) {
  return page.evaluate(
    ({ outcomeValue, rejectValue, aliasValue }) => {
      const target = window as Window & {
        __installPromptCalls?: Record<string, number>;
      };
      const calls = (target.__installPromptCalls ??= {});
      calls[aliasValue] = 0;
      const event = new Event("beforeinstallprompt", {
        cancelable: true,
      }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{
          outcome: "accepted" | "dismissed";
          platform: string;
        }>;
      };
      event.prompt = () => {
        calls[aliasValue] = (calls[aliasValue] ?? 0) + 1;
        return rejectValue
          ? Promise.reject(new Error("stale prompt"))
          : Promise.resolve();
      };
      event.userChoice = Promise.resolve({
        outcome: outcomeValue,
        platform: "web",
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    },
    {
      outcomeValue: outcome,
      rejectValue: Boolean(options.reject),
      aliasValue: options.alias ?? "promptStub",
    },
  );
}

async function getPromptCallCount(page: Page, alias = "promptStub") {
  return page.evaluate(
    (key) =>
      (
        window as Window & {
          __installPromptCalls?: Record<string, number>;
        }
      ).__installPromptCalls?.[key] ?? 0,
    alias,
  );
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

async function inspectIcon(page: Page, url: string) {
  return page.evaluate((iconUrl) => {
    return new Promise<{
      width: number;
      height: number;
      alphaOk: boolean;
      corners: number[][];
      backgroundSwatch: number[];
      inkFound: boolean;
      leftMargin: number;
      rightMargin: number;
      maxRadius: number;
    }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth;
        const height = img.naturalHeight;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error(`No 2d context for ${iconUrl}`));
          return;
        }
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, width, height);
        let alphaOk = true;
        let inkFound = false;
        let minX = width;
        let maxX = -1;
        let maxRadius = 0;
        const cx = (width - 1) / 2;
        const cy = (height - 1) / 2;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];
            if (a !== 255) {
              alphaOk = false;
            }
            if (r > 200 && g > 200 && b > 200) {
              inkFound = true;
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              maxRadius = Math.max(maxRadius, Math.hypot(x - cx, y - cy));
            }
          }
        }
        const cornerPoints = [
          [0, 0],
          [width - 1, 0],
          [0, height - 1],
          [width - 1, height - 1],
        ];
        const corners = cornerPoints.map(([x, y]) => {
          const i = (y * width + x) * 4;
          return [data[i], data[i + 1], data[i + 2], data[i + 3]];
        });
        const swatchCanvas = document.createElement("canvas");
        swatchCanvas.width = 1;
        swatchCanvas.height = 1;
        const swatchCtx = swatchCanvas.getContext("2d");
        if (!swatchCtx) {
          reject(new Error("No 2d context for swatch"));
          return;
        }
        swatchCtx.fillStyle = "#1c4f82";
        swatchCtx.fillRect(0, 0, 1, 1);
        const swatchData = swatchCtx.getImageData(0, 0, 1, 1).data;
        resolve({
          width,
          height,
          alphaOk,
          corners,
          backgroundSwatch: [
            swatchData[0],
            swatchData[1],
            swatchData[2],
            swatchData[3],
          ],
          inkFound,
          leftMargin: minX,
          rightMargin: width - 1 - maxX,
          maxRadius,
        });
      };
      img.onerror = () => reject(new Error(`Failed to load ${iconUrl}`));
      img.src = iconUrl;
    });
  }, url);
}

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

test("serves manifest and icons with expected status and content types", async ({
  harness,
}) => {
  const { context } = await harness.guest();
  const manifest = await context.request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  expect(manifest.headers()["content-type"]).toContain(
    "application/manifest+json",
  );

  for (const url of [
    "/apple-touch-icon.png",
    ...expectedIcons.map((icon) => icon.src),
  ]) {
    const response = await context.request.get(url);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
  }
});

test("manifest matches the install contract", async ({ harness }) => {
  const { context } = await harness.guest();
  const response = await context.request.get("/manifest.webmanifest");
  const manifest = JSON.parse(await response.text()) as {
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    display_override: string[];
    theme_color: string;
    background_color: string;
    icons: unknown;
  };

  expect(manifest.name).toBe("Basement of Stinkology");
  expect(manifest.short_name).toBe("Stinkology");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.display_override).toEqual(["standalone"]);
  expect(manifest.theme_color).toBe("#1c4f82");
  expect(manifest.background_color).toBe("#ffffff");
  expect(manifest.icons).toEqual(expectedIcons);
});

test("includes exact head metadata and preserves analytics on anonymous pages", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  await page.goto("/sign-in");
  await expect(page.locator('head link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(
    page.locator('head link[rel="apple-touch-icon"]'),
  ).toHaveAttribute("href", "/apple-touch-icon.png");
  await expect(
    page.locator('head link[rel="apple-touch-icon"]'),
  ).toHaveAttribute("sizes", "180x180");
  await expect(page.locator('head meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#1c4f82",
  );
  await expect(
    page.locator('head meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute("content", "Stinkology");
  await expect(
    page.locator('head meta[name="apple-mobile-web-app-capable"]'),
  ).toHaveAttribute("content", "yes");
  await expect(
    page.locator('head meta[name="apple-mobile-web-app-status-bar-style"]'),
  ).toHaveAttribute("content", "default");
  await expect(
    page.locator('head script[src*="analytics.dierkens.dev/script.js"]'),
  ).toHaveCount(1);
  const response = await context.request.get("/sign-in");
  expect(await response.text()).toContain("analytics.dierkens.dev/script.js");
});

test("renders the public install page with all device sections server-side", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  const response = await context.request.get("/install", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const html = await response.text();
  const order = [
    'data-cy="install-device-iphone"',
    'data-cy="install-device-ipad"',
    'data-cy="install-device-android"',
    'data-cy="install-device-desktop"',
  ];
  for (const marker of order) {
    expect(html).toContain(marker);
  }
  const indexes = order.map((marker) => html.indexOf(marker));
  expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  expect(html).not.toContain('data-matched="true"');

  await page.goto("/install");
  expect(new URL(page.url()).pathname).toBe("/install");
  await expect(page.locator("h1")).toContainText(
    "Add Basement of Stinkology to your home screen",
  );
  await expect(deviceCards(page)).toHaveCount(4);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);
});

test("matches an iPhone user agent first", async ({ harness }) => {
  const { page } = await harness.guest();
  await addNavigatorOverrides(page, {
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  await page.goto("/install");

  await expect(deviceCards(page)).toHaveCount(4);
  await expect(deviceCards(page).first()).toHaveAttribute(
    "data-cy",
    "install-device-iphone",
  );
  await expect(
    page.locator('[data-cy="install-device-iphone"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(page.locator('[data-cy="install-device-iphone"]')).toHaveClass(
    /ring-2/,
  );
  await expect(page.locator('[data-cy="install-device-iphone"]')).toHaveClass(
    /ring-primary/,
  );
  await expect(page.locator('[data-matched="true"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="matched-device-badge"]')).toHaveCount(1);
  const followingCards = page.locator(
    '[data-cy="install-device-iphone"] ~ [data-cy^="install-device-"]',
  );
  await expect(followingCards).toHaveCount(3);
  const followingCount = await followingCards.count();
  for (let index = 0; index < followingCount; index++) {
    const card = followingCards.nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }
});

test("matches literal iPad user agent and respects touch-point boundary", async ({
  harness,
}) => {
  const { page: literalIpadPage } = await harness.guest();
  await addNavigatorOverrides(literalIpadPage, {
    userAgent:
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    platform: "iPad",
    maxTouchPoints: 5,
  });
  await literalIpadPage.goto("/install");

  await expect(deviceCards(literalIpadPage).first()).toHaveAttribute(
    "data-cy",
    "install-device-ipad",
  );
  await expect(
    literalIpadPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(
    literalIpadPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveClass(/ring-2/);
  await expect(
    literalIpadPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveClass(/ring-primary/);
  await expect(literalIpadPage.locator('[data-matched="true"]')).toHaveCount(1);
  await expect(
    literalIpadPage.locator('[data-cy="matched-device-badge"]'),
  ).toHaveCount(1);
  const literalFollowing = literalIpadPage.locator(
    '[data-cy="install-device-ipad"] ~ [data-cy^="install-device-"]',
  );
  const literalFollowingCount = await literalFollowing.count();
  for (let index = 0; index < literalFollowingCount; index++) {
    const card = literalFollowing.nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }

  const { page: macTouchPage } = await harness.guest();
  await addNavigatorOverrides(macTouchPage, {
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 5,
  });
  await macTouchPage.goto("/install");

  await expect(deviceCards(macTouchPage).first()).toHaveAttribute(
    "data-cy",
    "install-device-ipad",
  );
  await expect(
    macTouchPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(
    macTouchPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveClass(/ring-2/);
  await expect(
    macTouchPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveClass(/ring-primary/);
  await expect(macTouchPage.locator('[data-matched="true"]')).toHaveCount(1);
  await expect(
    macTouchPage.locator('[data-cy="matched-device-badge"]'),
  ).toHaveCount(1);
  await expect(
    macTouchPage.locator('[data-cy="install-device-desktop"]'),
  ).toHaveAttribute("data-matched", "false");
  await expect(
    macTouchPage.locator('[data-cy="install-device-desktop"]'),
  ).not.toHaveClass(/ring-2/);
  await expect(
    macTouchPage.locator('[data-cy="install-device-desktop"]'),
  ).not.toHaveClass(/ring-primary/);
  const macFollowing = macTouchPage.locator(
    '[data-cy="install-device-ipad"] ~ [data-cy^="install-device-"]',
  );
  const macFollowingCount = await macFollowing.count();
  for (let index = 0; index < macFollowingCount; index++) {
    const card = macFollowing.nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }

  const { page: macOneTouchPage } = await harness.guest();
  await addNavigatorOverrides(macOneTouchPage, {
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 1,
  });
  await macOneTouchPage.goto("/install");

  await expect(deviceCards(macOneTouchPage).first()).toHaveAttribute(
    "data-cy",
    "install-device-desktop",
  );
  await expect(
    macOneTouchPage.locator('[data-cy="install-device-desktop"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(
    macOneTouchPage.locator('[data-cy="install-device-ipad"]'),
  ).toHaveAttribute("data-matched", "false");
});

test("matches Android and desktop user agents first", async ({ harness }) => {
  const { page: androidPage } = await harness.guest();
  await addNavigatorOverrides(androidPage, {
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  });
  await androidPage.goto("/install");

  await expect(deviceCards(androidPage).first()).toHaveAttribute(
    "data-cy",
    "install-device-android",
  );
  await expect(
    androidPage.locator('[data-cy="install-device-android"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(
    androidPage.locator('[data-cy="install-device-android"]'),
  ).toHaveClass(/ring-2/);
  await expect(
    androidPage.locator('[data-cy="install-device-android"]'),
  ).toHaveClass(/ring-primary/);
  await expect(androidPage.locator('[data-matched="true"]')).toHaveCount(1);
  await expect(
    androidPage.locator('[data-cy="matched-device-badge"]'),
  ).toHaveCount(1);
  const androidOthers = androidPage.locator(
    '[data-cy^="install-device-"]:not([data-cy="install-device-android"])',
  );
  await expect(androidOthers).toHaveCount(3);
  const androidOtherCount = await androidOthers.count();
  for (let index = 0; index < androidOtherCount; index++) {
    const card = androidOthers.nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }

  const { page: desktopPage } = await harness.guest();
  await addNavigatorOverrides(desktopPage, {
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  await desktopPage.goto("/install");

  await expect(deviceCards(desktopPage).first()).toHaveAttribute(
    "data-cy",
    "install-device-desktop",
  );
  await expect(
    desktopPage.locator('[data-cy="install-device-desktop"]'),
  ).toHaveAttribute("data-matched", "true");
  await expect(
    desktopPage.locator('[data-cy="install-device-desktop"]'),
  ).toHaveClass(/ring-2/);
  await expect(
    desktopPage.locator('[data-cy="install-device-desktop"]'),
  ).toHaveClass(/ring-primary/);
  await expect(desktopPage.locator('[data-matched="true"]')).toHaveCount(1);
  await expect(
    desktopPage.locator('[data-cy="matched-device-badge"]'),
  ).toHaveCount(1);
  const desktopOthers = desktopPage.locator(
    '[data-cy^="install-device-"]:not([data-cy="install-device-desktop"])',
  );
  await expect(desktopOthers).toHaveCount(3);
  const desktopOtherCount = await desktopOthers.count();
  for (let index = 0; index < desktopOtherCount; index++) {
    const card = desktopOthers.nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }
});

test("shows no match and keeps fixed order for an unknown user agent", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await addNavigatorOverrides(page, { userAgent: "Unknown" });
  await page.goto("/install");

  await expect(deviceCards(page)).toHaveCount(4);
  const keys = await deviceCards(page).evaluateAll((cards) =>
    cards.map((card) => card.getAttribute("data-cy")),
  );
  expect(keys).toEqual([
    "install-device-iphone",
    "install-device-ipad",
    "install-device-android",
    "install-device-desktop",
  ]);
  const count = await deviceCards(page).count();
  for (let index = 0; index < count; index++) {
    const card = deviceCards(page).nth(index);
    await expect(card).toHaveAttribute("data-matched", "false");
    await expect(card).not.toHaveClass(/ring-2/);
    await expect(card).not.toHaveClass(/ring-primary/);
  }
  await expect(page.locator('[data-matched="true"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="matched-device-badge"]')).toHaveCount(0);
});

test("links to install from the sign-in page", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in");
  await expect(
    page.locator('[data-cy="sign-in-install-link"]'),
  ).toHaveAttribute("href", "/install");
  await page.locator('[data-cy="sign-in-install-link"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/install");
});

test("shows the mobile nav install link without auth", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/install");
  await expect(page.locator('[data-cy="nav-install-mobile"]')).toHaveAttribute(
    "href",
    "/install",
  );
});

test("shows desktop and mobile nav install links when signed in and hides them installed", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/install");
  await waitForInstallPageMounted(page);
  await mockJsonRoute(page, /\/api\/events\/active(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  let sessionResponse = waitForSessionResponse(page);
  await triggerVisibilityRefresh(page);
  await sessionResponse;
  await expect(page.locator('[data-cy="sign-out"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="nav-install-desktop"]')).toHaveAttribute(
    "href",
    "/install",
  );
  await expect(page.locator('[data-cy="nav-install-mobile"]')).toHaveAttribute(
    "href",
    "/install",
  );

  const { page: installedPage } = await harness.guest();
  await addStandaloneStub(installedPage);
  await installedPage.goto("/install");
  await expect(
    installedPage.locator('[data-cy="already-installed"]'),
  ).toHaveCount(1);
  await mockJsonRoute(installedPage, /\/api\/events\/active(?:\?|$)/, {
    body: { data: null },
  });
  await mockJsonRoute(installedPage, sessionRoute, {
    body: editorSessionPayload,
  });
  sessionResponse = waitForSessionResponse(installedPage);
  await triggerVisibilityRefresh(installedPage);
  await sessionResponse;
  await expect(installedPage.locator('[data-cy="sign-out"]')).toHaveCount(1);
  await expect(
    installedPage.locator('[data-cy="nav-install-desktop"]'),
  ).toHaveCount(0);
  await expect(
    installedPage.locator('[data-cy="nav-install-mobile"]'),
  ).toHaveCount(0);
});

test("hides install UI and steps in installed mode", async ({ harness }) => {
  const { page } = await harness.guest();
  await addStandaloneStub(page);
  await page.goto("/install");
  await expect(page.locator('[data-cy="already-installed"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="installed-home-link"]')).toHaveAttribute(
    "href",
    "/",
  );
  await expect(deviceCards(page)).toHaveCount(0);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="nav-install-mobile"]')).toHaveCount(0);

  await page.goto("/sign-in");
  await expect(page.locator('[data-cy="sign-in-install-link"]')).toHaveCount(0);
  await expect(page.locator("input[name=email]")).toHaveCount(1);
  await expect(page.locator("input[name=password]")).toHaveCount(1);
});

test("hides install UI in minimal-ui and iOS standalone modes", async ({
  harness,
}) => {
  const { page: minimalUiPage } = await harness.guest();
  await addDisplayModeStub(minimalUiPage, "(display-mode: minimal-ui)");
  await minimalUiPage.goto("/install");
  await expect(
    minimalUiPage.locator('[data-cy="already-installed"]'),
  ).toHaveCount(1);
  await expect(
    minimalUiPage.locator('[data-cy="nav-install-mobile"]'),
  ).toHaveCount(0);

  await minimalUiPage.goto("/sign-in");
  await expect(
    minimalUiPage.locator('[data-cy="sign-in-install-link"]'),
  ).toHaveCount(0);

  const { page: iosStandalonePage } = await harness.guest();
  await addNavigatorOverrides(iosStandalonePage, { standalone: true });
  await iosStandalonePage.goto("/install");
  await expect(
    iosStandalonePage.locator('[data-cy="already-installed"]'),
  ).toHaveCount(1);
  await expect(
    iosStandalonePage.locator('[data-cy="nav-install-mobile"]'),
  ).toHaveCount(0);

  await iosStandalonePage.goto("/sign-in");
  await expect(
    iosStandalonePage.locator('[data-cy="sign-in-install-link"]'),
  ).toHaveCount(0);
});

test("handles the Chromium prompt lifecycle and shared installed state across same-document navigation", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in");
  await waitForHydration(page);
  await expect(page.locator('[data-cy="sign-in-install-link"]')).toHaveCount(1);
  await page.locator('[data-cy="sign-in-install-link"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/install");
  await waitForInstallPageMounted(page);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);

  expect(await dispatchInstallPrompt(page)).toBe(true);
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
  await page.locator('[data-cy="install-button"]').click();
  expect(await getPromptCallCount(page)).toBe(1);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);

  expect(await dispatchInstallPrompt(page)).toBe(true);
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();

  await page.evaluate(() => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="already-installed"]')).toHaveCount(1);

  await page.evaluate(() => {
    window.history.back();
  });
  await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-in");
  await expect(page.locator('[data-cy="sign-in-install-link"]')).toHaveCount(0);

  expect(await dispatchInstallPrompt(page)).toBe(true);
  await page.evaluate(() => {
    window.history.forward();
  });
  await expect.poll(() => new URL(page.url()).pathname).toBe("/install");
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);
});

test("keeps a prompt captured before the install page mounts", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in");
  await waitForHydration(page);
  expect(await dispatchInstallPrompt(page)).toBe(true);
  await page.locator('[data-cy="sign-in-install-link"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/install");
  await waitForInstallPageMounted(page);
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
});

test("has no hydration warnings or new console errors", async ({ harness }) => {
  const { page } = await harness.guest();
  await captureConsole(page);
  await page.goto("/sign-in");
  await waitForHydration(page);
  const baseline = await getConsoleMessages(page);

  await page.goto("/install");
  await waitForInstallPageMounted(page);
  for (const message of await getConsoleMessages(page)) {
    expect(message).not.toMatch(/hydration/i);
    expect(baseline).toContain(message);
  }

  await addStandaloneStub(page);
  await page.goto("/install");
  await expect(page.locator('[data-cy="already-installed"]')).toHaveCount(1);
  for (const message of await getConsoleMessages(page)) {
    expect(message).not.toMatch(/hydration/i);
    expect(baseline).toContain(message);
  }
});

test("serves icons with exact dimensions, opaque backgrounds, centered ink, and maskable safe zone", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/install");
  const cases = [
    { url: "/apple-touch-icon.png", width: 180, height: 180, tolerance: 3 },
    { url: "/icons/icon-192.png", width: 192, height: 192, tolerance: 3 },
    { url: "/icons/icon-512.png", width: 512, height: 512, tolerance: 6 },
    {
      url: "/icons/icon-512-maskable.png",
      width: 512,
      height: 512,
      tolerance: 6,
      maskable: true,
    },
  ];

  for (const { url, width, height, tolerance, maskable } of cases) {
    const result = await inspectIcon(page, url);
    expect(result.width, `${url} width`).toBe(width);
    expect(result.height, `${url} height`).toBe(height);
    expect(result.alphaOk, `${url} all pixels opaque`).toBe(true);
    for (const corner of result.corners) {
      expect(corner[3], `${url} corner alpha`).toBe(255);
      for (let channel = 0; channel < 3; channel++) {
        expect(
          Math.abs(corner[channel] - result.backgroundSwatch[channel]),
          `${url} corner channel ${channel}`,
        ).toBeLessThanOrEqual(10);
      }
    }
    expect(result.inkFound, `${url} ink exists`).toBe(true);
    expect(
      Math.abs(result.leftMargin - result.rightMargin),
      `${url} centered`,
    ).toBeLessThanOrEqual(tolerance);
    if (maskable) {
      expect(result.maxRadius, `${url} safe zone`).toBeLessThanOrEqual(204.8);
    }
  }
});

test("handles dismissed prompt outcomes and prompt rejection recovery", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/install");
  await waitForInstallPageMounted(page);
  expect(await dispatchInstallPrompt(page, "dismissed")).toBe(true);
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
  await page.locator('[data-cy="install-button"]').click();
  expect(await getPromptCallCount(page)).toBe(1);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="already-installed"]')).toHaveCount(0);

  await dispatchInstallPrompt(page, "accepted");
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();

  await dispatchInstallPrompt(page, "dismissed", {
    reject: true,
    alias: "rejectStub",
  });
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
  await page.locator('[data-cy="install-button"]').click();
  expect(await getPromptCallCount(page, "rejectStub")).toBe(1);
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);

  await dispatchInstallPrompt(page, "accepted");
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
});

test("guards against double-click while the install prompt is in flight", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/install");
  await waitForInstallPageMounted(page);

  await page.evaluate(() => {
    const target = window as Window & {
      __installPromptCalls?: Record<string, number>;
      __resolveChoice?: (value: {
        outcome: "dismissed";
        platform: string;
      }) => void;
    };
    const calls = (target.__installPromptCalls ??= {});
    calls.promptStub = 0;
    const event = new Event("beforeinstallprompt", {
      cancelable: true,
    }) as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{
        outcome: "accepted" | "dismissed";
        platform: string;
      }>;
    };
    event.prompt = () => {
      calls.promptStub = (calls.promptStub ?? 0) + 1;
      return Promise.resolve();
    };
    event.userChoice = new Promise((resolve) => {
      target.__resolveChoice = resolve;
    });
    target.dispatchEvent(event);
  });

  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
  await page.locator('[data-cy="install-button"]').evaluate((element) => {
    const button = element as HTMLElement;
    button.click();
    button.click();
  });
  expect(await getPromptCallCount(page)).toBe(1);
  await expect(page.locator('[data-cy="install-button"]')).toBeDisabled();

  await page.evaluate(() => {
    (
      window as Window & {
        __resolveChoice?: (value: {
          outcome: "dismissed";
          platform: string;
        }) => void;
      }
    ).__resolveChoice?.({ outcome: "dismissed", platform: "web" });
  });
  await expect(page.locator('[data-cy="install-button"]')).toHaveCount(0);

  await dispatchInstallPrompt(page, "accepted");
  await expect(page.locator('[data-cy="install-button"]')).toBeVisible();
  await expect(page.locator('[data-cy="install-button"]')).toBeEnabled();
});
