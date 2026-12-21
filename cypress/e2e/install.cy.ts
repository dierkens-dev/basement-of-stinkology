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

function dispatchInstallPrompt(win: Window) {
  const promptStub = cy.stub().as("promptStub");
  const event = new Event("beforeinstallprompt") as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{
      outcome: "accepted" | "dismissed";
      platform: string;
    }>;
  };
  event.prompt = promptStub;
  event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
  win.dispatchEvent(event);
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

  it("includes install head metadata and preserves analytics on anonymous pages", () => {
    cy.request("/sign-in").then((response) => {
      const html = response.body as string;
      expect(html).to.include('rel="manifest"');
      expect(html).to.include("/manifest.webmanifest");
      expect(html).to.include("/apple-touch-icon.png");
      expect(html).to.include("theme-color");
      expect(html).to.include("#1c4f82");
      expect(html).to.include("apple-mobile-web-app-title");
      expect(html).to.include("Stinkology");
      expect(html).to.include("analytics.dierkens.dev/script.js");
    });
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

  it("matches an iPad user agent first", () => {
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
    cy.get('[data-cy="install-device-ipad"]')
      .nextAll('[data-cy^="install-device-"]')
      .each((card) => {
        cy.wrap(card).should("have.attr", "data-matched", "false");
        cy.wrap(card).should("not.have.class", "ring-2");
        cy.wrap(card).should("not.have.class", "ring-primary");
      });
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

  it("shows desktop and mobile nav install links when signed in and hides them installed", function () {
    if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) {
      this.skip();
    }

    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
    cy.visit("/install");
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
    cy.get('[data-cy="nav-install-desktop"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");
    cy.get('[data-cy="already-installed"]').should("exist");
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
      dispatchInstallPrompt(win);
    });
    cy.get('[data-cy="install-button"]').should("be.visible").click();
    cy.get("@promptStub").should("have.been.calledOnce");
    cy.get('[data-cy="install-button"]').should("not.exist");

    cy.window().then((win) => {
      dispatchInstallPrompt(win);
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
      dispatchInstallPrompt(win);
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
});
