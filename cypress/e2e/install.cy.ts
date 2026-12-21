/// <reference types="cypress" />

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

function makeMatchMediaResult(query: string, matches: boolean) {
  return {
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
  } as MediaQueryList;
}

function stubDisplayMode(win: Window, matchedQuery: string) {
  const originalMatchMedia = win.matchMedia?.bind(win);
  win.matchMedia = ((query: string) => {
    if (query === matchedQuery) {
      return makeMatchMediaResult(query, true);
    }
    if (originalMatchMedia) {
      return originalMatchMedia(query);
    }
    return makeMatchMediaResult(query, false);
  }) as typeof win.matchMedia;
}

function setUserAgent(win: Window, userAgent: string) {
  Object.defineProperty(win.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });
}

function stubStandalone(win: Window) {
  stubDisplayMode(win, "(display-mode: standalone)");
}

function deviceCards() {
  return cy.get('[data-cy^="install-device-"]');
}

function waitForHydration() {
  cy.get("#__nuxt").should(($el) => {
    expect(
      ($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__,
      "Nuxt app mounted",
    ).to.exist;
  });
}

function waitForInstallPageMounted() {
  cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
    "exist",
  );
}

type BrowserWindow = {
  Image: new () => {
    naturalWidth: number;
    naturalHeight: number;
    onload: (() => void) | null;
    onerror: (() => void) | null;
    src: string;
  };
  document: {
    createElement(tag: string): {
      width: number;
      height: number;
      getContext(id: string): {
        drawImage(img: unknown, x: number, y: number): void;
        fillRect(x: number, y: number, w: number, h: number): void;
        fillStyle: string;
        getImageData(
          x: number,
          y: number,
          w: number,
          h: number,
        ): { data: Uint8ClampedArray };
      } | null;
    };
  };
};

function dispatchInstallPrompt(
  win: Window,
  outcome: "accepted" | "dismissed" = "accepted",
  options: { reject?: boolean; alias?: string } = {},
) {
  const promptStub = cy.stub().as(options.alias ?? "promptStub");
  if (options.reject) {
    promptStub.rejects(new Error("stale prompt"));
  }
  const event = new Event("beforeinstallprompt", {
    cancelable: true,
  }) as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{
      outcome: "accepted" | "dismissed";
      platform: string;
    }>;
  };
  event.prompt = promptStub;
  event.userChoice = Promise.resolve({ outcome, platform: "web" });
  win.dispatchEvent(event);
  return event;
}

function triggerVisibilityRefresh() {
  cy.window().then((win) => {
    const doc = (win as unknown as { document: Document }).document;
    Object.defineProperty(doc, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    doc.dispatchEvent(new Event("visibilitychange"));
  });
}

function inspectIcon(url: string) {
  return cy.window().then((win) => {
    const browser = win as unknown as BrowserWindow;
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
      const img = new browser.Image();
      img.onload = () => {
        const width = img.naturalWidth;
        const height = img.naturalHeight;
        const canvas = browser.document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error(`No 2d context for ${url}`));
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
        const swatchCanvas = browser.document.createElement("canvas");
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
      img.onerror = () => reject(new Error(`Failed to load ${url}`));
      img.src = url;
    });
  });
}

function captureConsole(win: Window) {
  const messages: string[] = [];
  (win as unknown as { __consoleMessages: string[] }).__consoleMessages =
    messages;
  const winConsole = (
    win as unknown as {
      console: Pick<Console, "warn" | "error">;
    }
  ).console;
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
}

function getConsoleMessages(win: Window): string[] {
  return (
    (win as unknown as { __consoleMessages?: string[] }).__consoleMessages ?? []
  );
}

describe("Installable app", () => {
  it("serves manifest and icons with expected status and content types", () => {
    cy.request("/manifest.webmanifest").its("status").should("eq", 200);
    cy.request("/manifest.webmanifest")
      .its("headers")
      .its("content-type")
      .should("include", "application/manifest+json");

    ["/apple-touch-icon.png", ...expectedIcons.map((icon) => icon.src)].forEach(
      (url) => {
        cy.request(url).its("status").should("eq", 200);
        cy.request(url)
          .its("headers")
          .its("content-type")
          .should("include", "image/png");
      },
    );
  });

  it("manifest matches the install contract", () => {
    cy.request("/manifest.webmanifest").then((response) => {
      const manifest =
        typeof response.body === "string"
          ? JSON.parse(response.body)
          : response.body;

      expect(manifest.name).to.eq("Basement of Stinkology");
      expect(manifest.short_name).to.eq("Stinkology");
      expect(manifest.start_url).to.eq("/");
      expect(manifest.scope).to.eq("/");
      expect(manifest.display).to.eq("standalone");
      expect(manifest.display_override).to.deep.eq(["standalone"]);
      expect(manifest.theme_color).to.eq("#1c4f82");
      expect(manifest.background_color).to.eq("#ffffff");
      expect(manifest.icons).to.deep.eq(expectedIcons);
    });
  });

  it("includes exact head metadata and preserves analytics on anonymous pages", () => {
    cy.visit("/sign-in");
    cy.get('head link[rel="manifest"]').should(
      "have.attr",
      "href",
      "/manifest.webmanifest",
    );
    cy.get('head link[rel="apple-touch-icon"]')
      .should("have.attr", "href", "/apple-touch-icon.png")
      .and("have.attr", "sizes", "180x180");
    cy.get('head meta[name="theme-color"]').should(
      "have.attr",
      "content",
      "#1c4f82",
    );
    cy.get('head meta[name="apple-mobile-web-app-title"]').should(
      "have.attr",
      "content",
      "Stinkology",
    );
    cy.get('head meta[name="apple-mobile-web-app-capable"]').should(
      "have.attr",
      "content",
      "yes",
    );
    cy.get('head meta[name="apple-mobile-web-app-status-bar-style"]').should(
      "have.attr",
      "content",
      "default",
    );
    cy.get('head script[src*="analytics.dierkens.dev/script.js"]').should(
      "exist",
    );
    cy.request("/sign-in")
      .its("body")
      .should("include", "analytics.dierkens.dev/script.js");
  });

  it("renders the public install page with all device sections server-side", () => {
    cy.request({ url: "/install", followRedirect: false }).then((response) => {
      expect(response.status).to.eq(200);
      const html = response.body as string;
      const order = [
        'data-cy="install-device-iphone"',
        'data-cy="install-device-ipad"',
        'data-cy="install-device-android"',
        'data-cy="install-device-desktop"',
      ];
      order.forEach((marker) => {
        expect(html).to.include(marker);
      });
      const indexes = order.map((marker) => html.indexOf(marker));
      expect(indexes).to.deep.eq([...indexes].sort((a, b) => a - b));
      expect(html).to.not.include('data-matched="true"');
    });

    cy.visit("/install");
    cy.location("pathname").should("eq", "/install");
    cy.get("h1").should(
      "contain.text",
      "Add Basement of Stinkology to your home screen",
    );
    deviceCards().should("have.length", 4);
    cy.get('[data-cy="install-button"]').should("not.exist");
  });

  it("matches an iPhone user agent first", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        );
      },
    });

    deviceCards().should("have.length", 4);
    deviceCards()
      .first()
      .should("have.attr", "data-cy", "install-device-iphone");
    cy.get('[data-cy="install-device-iphone"]')
      .should("have.attr", "data-matched", "true")
      .and("have.class", "ring-2")
      .and("have.class", "ring-primary");
    cy.get('[data-matched="true"]').should("have.length", 1);
    cy.get('[data-cy="matched-device-badge"]').should("have.length", 1);
    cy.get('[data-cy="install-device-iphone"]')
      .nextAll('[data-cy^="install-device-"]')
      .should("have.length", 3)
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });
  });

  it("matches literal iPad user agent and respects touch-point boundary", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        );
        Object.defineProperty(win.navigator, "platform", {
          value: "iPad",
          configurable: true,
        });
        Object.defineProperty(win.navigator, "maxTouchPoints", {
          value: 5,
          configurable: true,
        });
      },
    });

    deviceCards().first().should("have.attr", "data-cy", "install-device-ipad");
    cy.get('[data-cy="install-device-ipad"]')
      .should("have.attr", "data-matched", "true")
      .and("have.class", "ring-2")
      .and("have.class", "ring-primary");
    cy.get('[data-matched="true"]').should("have.length", 1);
    cy.get('[data-cy="matched-device-badge"]').should("have.length", 1);
    cy.get('[data-cy="install-device-ipad"]')
      .nextAll('[data-cy^="install-device-"]')
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });

    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        );
        Object.defineProperty(win.navigator, "platform", {
          value: "MacIntel",
          configurable: true,
        });
        Object.defineProperty(win.navigator, "maxTouchPoints", {
          value: 5,
          configurable: true,
        });
      },
    });

    deviceCards().first().should("have.attr", "data-cy", "install-device-ipad");
    cy.get('[data-cy="install-device-ipad"]')
      .should("have.attr", "data-matched", "true")
      .and("have.class", "ring-2")
      .and("have.class", "ring-primary");
    cy.get('[data-matched="true"]').should("have.length", 1);
    cy.get('[data-cy="matched-device-badge"]').should("have.length", 1);
    cy.get('[data-cy="install-device-desktop"]')
      .should("have.attr", "data-matched", "false")
      .and("not.have.class", "ring-2")
      .and("not.have.class", "ring-primary");
    cy.get('[data-cy="install-device-ipad"]')
      .nextAll('[data-cy^="install-device-"]')
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });

    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        );
        Object.defineProperty(win.navigator, "platform", {
          value: "MacIntel",
          configurable: true,
        });
        Object.defineProperty(win.navigator, "maxTouchPoints", {
          value: 1,
          configurable: true,
        });
      },
    });

    deviceCards()
      .first()
      .should("have.attr", "data-cy", "install-device-desktop");
    cy.get('[data-cy="install-device-desktop"]').should(
      "have.attr",
      "data-matched",
      "true",
    );
    cy.get('[data-cy="install-device-ipad"]').should(
      "have.attr",
      "data-matched",
      "false",
    );
  });

  it("matches Android and desktop user agents first", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        );
      },
    });
    deviceCards()
      .first()
      .should("have.attr", "data-cy", "install-device-android");
    cy.get('[data-cy="install-device-android"]')
      .should("have.attr", "data-matched", "true")
      .and("have.class", "ring-2")
      .and("have.class", "ring-primary");
    cy.get('[data-matched="true"]').should("have.length", 1);
    cy.get('[data-cy="matched-device-badge"]').should("have.length", 1);
    cy.get('[data-cy^="install-device-"]')
      .not('[data-cy="install-device-android"]')
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });

    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(
          win,
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        );
      },
    });
    deviceCards()
      .first()
      .should("have.attr", "data-cy", "install-device-desktop");
    cy.get('[data-cy="install-device-desktop"]')
      .should("have.attr", "data-matched", "true")
      .and("have.class", "ring-2")
      .and("have.class", "ring-primary");
    cy.get('[data-matched="true"]').should("have.length", 1);
    cy.get('[data-cy="matched-device-badge"]').should("have.length", 1);
    cy.get('[data-cy^="install-device-"]')
      .not('[data-cy="install-device-desktop"]')
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });
  });

  it("shows no match and keeps fixed order for an unknown user agent", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        setUserAgent(win, "Unknown");
      },
    });

    deviceCards().should("have.length", 4);
    cy.get('[data-cy^="install-device-"]').then(($cards) => {
      const keys = [...$cards].map((card) => card.getAttribute("data-cy"));
      expect(keys).to.deep.eq([
        "install-device-iphone",
        "install-device-ipad",
        "install-device-android",
        "install-device-desktop",
      ]);
    });
    cy.get('[data-cy^="install-device-"]').each((card) => {
      cy.wrap(card).should("have.attr", "data-matched", "false");
      cy.wrap(card).should("not.have.class", "ring-2");
      cy.wrap(card).should("not.have.class", "ring-primary");
    });
    cy.get('[data-matched="true"]').should("not.exist");
    cy.get('[data-cy="matched-device-badge"]').should("not.exist");
  });

  it("links to install from the sign-in page", () => {
    cy.visit("/sign-in");
    cy.get('[data-cy="sign-in-install-link"]')
      .should("have.attr", "href", "/install")
      .click();
    cy.location("pathname").should("eq", "/install");
  });

  it("shows the mobile nav install link without auth", () => {
    cy.visit("/install");
    cy.get('[data-cy="nav-install-mobile"]').should(
      "have.attr",
      "href",
      "/install",
    );
  });

  it("shows desktop and mobile nav install links when signed in and hides them installed", () => {
    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: {
        user: {
          id: "test-editor",
          email: "editor@example.com",
          name: "Editor",
          role: "EDITOR",
          emailVerified: true,
          avatar: null,
        },
      },
    }).as("session");

    cy.visit("/install");
    waitForInstallPageMounted();
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="sign-out"]').should("exist");
    cy.get('[data-cy="nav-install-desktop"]').should(
      "have.attr",
      "href",
      "/install",
    );
    cy.get('[data-cy="nav-install-mobile"]').should(
      "have.attr",
      "href",
      "/install",
    );

    cy.visit("/install", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="already-installed"]').should("exist");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="sign-out"]').should("exist");
    cy.get('[data-cy="nav-install-desktop"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");
  });

  it("hides install UI and steps in installed mode", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="already-installed"]').should("exist");
    cy.get('[data-cy="installed-home-link"]').should("have.attr", "href", "/");
    cy.get('[data-cy^="install-device-"]').should("not.exist");
    cy.get('[data-cy="install-button"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");

    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");
    cy.get("input[name=email]").should("exist");
    cy.get("input[name=password]").should("exist");
  });

  it("hides install UI in minimal-ui and iOS standalone modes", () => {
    cy.visit("/install", {
      onBeforeLoad(win) {
        stubDisplayMode(win, "(display-mode: minimal-ui)");
      },
    });
    cy.get('[data-cy="already-installed"]').should("exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");

    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        stubDisplayMode(win, "(display-mode: minimal-ui)");
      },
    });
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");

    cy.visit("/install", {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, "standalone", {
          value: true,
          configurable: true,
        });
      },
    });
    cy.get('[data-cy="already-installed"]').should("exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");

    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, "standalone", {
          value: true,
          configurable: true,
        });
      },
    });
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");
  });

  it("handles the Chromium prompt lifecycle and shared installed state across same-document navigation", () => {
    cy.visit("/sign-in");
    waitForHydration();
    cy.get('[data-cy="sign-in-install-link"]').should("exist").click();
    cy.location("pathname").should("eq", "/install");
    waitForInstallPageMounted();
    cy.get('[data-cy="install-button"]').should("not.exist");

    cy.window().then((win) => {
      const event = dispatchInstallPrompt(win);
      expect(event.defaultPrevented).to.eq(true);
    });
    cy.get('[data-cy="install-button"]').should("be.visible").click();
    cy.get("@promptStub").should("have.been.calledOnce");
    cy.get('[data-cy="install-button"]').should("not.exist");

    cy.window().then((win) => {
      const event = dispatchInstallPrompt(win);
      expect(event.defaultPrevented).to.eq(true);
    });
    cy.get('[data-cy="install-button"]').should("be.visible");

    cy.window().then((win) => {
      win.dispatchEvent(new Event("appinstalled"));
    });
    cy.get('[data-cy="install-button"]').should("not.exist");
    cy.get('[data-cy="already-installed"]').should("exist");

    cy.go("back");
    cy.location("pathname").should("eq", "/sign-in");
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");

    cy.window().then((win) => {
      dispatchInstallPrompt(win);
    });
    cy.go("forward");
    cy.location("pathname").should("eq", "/install");
    cy.get('[data-cy="install-button"]').should("not.exist");
  });

  it("keeps a prompt captured before the install page mounts", () => {
    cy.visit("/sign-in");
    waitForHydration();
    cy.window().then((win) => {
      const event = dispatchInstallPrompt(win);
      expect(event.defaultPrevented).to.eq(true);
    });
    cy.get('[data-cy="sign-in-install-link"]').click();
    cy.location("pathname").should("eq", "/install");
    waitForInstallPageMounted();
    cy.get('[data-cy="install-button"]').should("be.visible");
  });

  it("has no hydration warnings or new console errors", () => {
    let baseline: string[] = [];

    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForHydration();
    cy.window().then((win) => {
      baseline = getConsoleMessages(win);
    });

    cy.visit("/install", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForInstallPageMounted();
    cy.window().then((win) => {
      const messages = getConsoleMessages(win);
      messages.forEach((message) => {
        expect(message).to.not.match(/hydration/i);
        expect(baseline).to.include(message);
      });
    });

    cy.visit("/install", {
      onBeforeLoad(win) {
        captureConsole(win);
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="already-installed"]').should("exist");
    cy.window().then((win) => {
      const messages = getConsoleMessages(win);
      messages.forEach((message) => {
        expect(message).to.not.match(/hydration/i);
        expect(baseline).to.include(message);
      });
    });
  });

  it("serves icons with exact dimensions, opaque backgrounds, centered ink, and maskable safe zone", () => {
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

    cases.forEach(({ url, width, height, tolerance, maskable }) => {
      inspectIcon(url).then((result) => {
        expect(result.width, `${url} width`).to.eq(width);
        expect(result.height, `${url} height`).to.eq(height);
        expect(result.alphaOk, `${url} all pixels opaque`).to.eq(true);
        result.corners.forEach((corner) => {
          expect(corner[3], `${url} corner alpha`).to.eq(255);
          for (let channel = 0; channel < 3; channel++) {
            expect(
              Math.abs(corner[channel] - result.backgroundSwatch[channel]),
              `${url} corner channel ${channel}`,
            ).to.be.at.most(10);
          }
        });
        expect(result.inkFound, `${url} ink exists`).to.eq(true);
        expect(
          Math.abs(result.leftMargin - result.rightMargin),
          `${url} centered`,
        ).to.be.at.most(tolerance);
        if (maskable) {
          expect(result.maxRadius, `${url} safe zone`).to.be.at.most(204.8);
        }
      });
    });
  });

  it("handles dismissed prompt outcomes and prompt rejection recovery", () => {
    cy.visit("/install");
    waitForInstallPageMounted();
    cy.window().then((win) => {
      const event = dispatchInstallPrompt(win, "dismissed");
      expect(event.defaultPrevented).to.eq(true);
    });
    cy.get('[data-cy="install-button"]').should("be.visible").click();
    cy.get("@promptStub").should("have.been.calledOnce");
    cy.get('[data-cy="install-button"]').should("not.exist");
    cy.get('[data-cy="already-installed"]').should("not.exist");

    cy.window().then((win) => {
      dispatchInstallPrompt(win, "accepted");
    });
    cy.get('[data-cy="install-button"]').should("be.visible");

    cy.window().then((win) => {
      // Replace the stored prompt with one whose prompt() rejects.
      dispatchInstallPrompt(win, "dismissed", {
        reject: true,
        alias: "rejectStub",
      });
    });
    cy.get('[data-cy="install-button"]').should("be.visible").click();
    cy.get("@rejectStub").should("have.been.calledOnce");
    cy.get('[data-cy="install-button"]').should("not.exist");

    cy.window().then((win) => {
      dispatchInstallPrompt(win, "accepted");
    });
    cy.get('[data-cy="install-button"]').should("be.visible");
  });

  it("guards against double-click while the install prompt is in flight", () => {
    cy.visit("/install");
    waitForInstallPageMounted();

    cy.window().then((win) => {
      const promptStub = cy.stub().as("promptStub");
      const event = new Event("beforeinstallprompt", {
        cancelable: true,
      }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{
          outcome: "accepted" | "dismissed";
          platform: string;
        }>;
      };
      event.prompt = promptStub;
      event.userChoice = new Promise((resolve) => {
        (
          win as unknown as {
            __resolveChoice: (value: {
              outcome: "dismissed";
              platform: string;
            }) => void;
          }
        ).__resolveChoice = resolve;
      });
      win.dispatchEvent(event);
    });

    cy.get('[data-cy="install-button"]').should("be.visible");
    cy.get('[data-cy="install-button"]').then(($btn) => {
      const el = $btn[0] as unknown as { click(): void };
      el.click();
      el.click();
    });
    cy.get("@promptStub").should("have.been.calledOnce");
    cy.get('[data-cy="install-button"]').should("be.disabled");

    cy.window().then((win) => {
      (
        win as unknown as {
          __resolveChoice: (value: {
            outcome: "dismissed";
            platform: string;
          }) => void;
        }
      ).__resolveChoice({ outcome: "dismissed", platform: "web" });
    });
    cy.get('[data-cy="install-button"]').should("not.exist");

    cy.window().then((win) => {
      dispatchInstallPrompt(win, "accepted");
    });
    cy.get('[data-cy="install-button"]').should("be.visible").and("be.enabled");
  });
});
