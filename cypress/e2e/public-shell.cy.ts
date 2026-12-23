/// <reference types="cypress" />

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
};

type BrowserWindow = Window & {
  matchMedia: (query: string) => MediaQueryList;
};

function captureConsole(win: Window) {
  const target = win as CapturedWindow;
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
}

function assertNoHydrationOrConsoleErrors() {
  cy.window().then((win) => {
    const messages = (win as CapturedWindow).__consoleMessages ?? [];
    expect(messages.join("\n")).not.to.match(/hydration/i);
    expect(
      messages.filter((message) => message.startsWith("error:")),
    ).to.deep.eq([]);
  });
}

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

function stubStandalone(win: Window) {
  const browserWindow = win as unknown as BrowserWindow;
  const originalMatchMedia = browserWindow.matchMedia?.bind(win);
  browserWindow.matchMedia = ((query: string) => {
    if (query === "(display-mode: standalone)") {
      return makeMatchMediaResult(query, true);
    }
    if (originalMatchMedia) {
      return originalMatchMedia(query);
    }
    return makeMatchMediaResult(query, false);
  }) as typeof win.matchMedia;
}

function waitForHydration() {
  cy.get("#__nuxt").should(($el) => {
    expect(
      ($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__,
      "Nuxt app mounted",
    ).to.exist;
  });
}

function triggerVisibilityRefresh() {
  cy.window().then((win) => {
    Object.defineProperty(win.document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    win.document.dispatchEvent(new Event("visibilitychange"));
  });
}

function waitForInstallPageMounted() {
  cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
    "exist",
  );
}

const publicShellRoutes = [
  "/sign-in",
  "/sign-up",
  "/password-reset",
  "/password-update",
  "/sign-in-with-email",
  "/email-verified",
  "/install",
  "/privacy",
];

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

const editorSession = {
  user: {
    id: "test-editor",
    email: "editor@example.com",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
};

describe("Signed-out public shell and landing", () => {
  it("shows public shell links and no auth-only links on every signed-out page", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");

    publicShellRoutes.forEach((route) => {
      cy.visit(route);
      cy.get('[data-cy="public-header"]').should("be.visible");
      cy.get('[data-cy="public-footer"]').should("be.visible");
      cy.get('[data-cy="public-brand"]').should("have.attr", "href", "/");
      cy.get('[data-cy="public-sign-in"]').should(
        "have.attr",
        "href",
        "/sign-in",
      );
      cy.get('[data-cy="public-nav-sign-in-mobile"]').should(
        "have.attr",
        "href",
        "/sign-in",
      );
      cy.get('[data-cy="public-nav-privacy-desktop"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-nav-privacy-mobile"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-footer-privacy"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-footer-home"]').should("have.attr", "href", "/");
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
      cy.get(
        '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], a[href="/events"], a[href="/movies/what-to-watch"]',
      ).should("not.exist");
      cy.get(
        '[data-cy="public-header"] a[href="/sign-up"], [data-cy="public-header"] a[href="/faq"], [data-cy="public-header"] a[href="/help"], [data-cy="public-header"] a[href="/status"], [data-cy="public-footer"] a[href="/sign-up"], [data-cy="public-footer"] a[href="/faq"], [data-cy="public-footer"] a[href="/help"], [data-cy="public-footer"] a[href="/status"]',
      ).should("not.exist");
      cy.get("@activeEvent.all").should("have.length", 0);
      cy.request(route)
        .its("body")
        .should("contain", 'data-cy="public-header"')
        .and("not.contain", "api/events/active")
        .and("not.contain", "Unauthenticated");
    });
  });

  it("keeps privacy article content under the shared shell", () => {
    cy.visit("/privacy");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get("header").should("have.length", 1);
    cy.get("article.prose h1").should("contain", "Privacy notice");
    cy.get("article.prose")
      .should("contain", "Effective December 22, 2026")
      .and("contain", "Who is responsible")
      .and("contain", "cjdierkens@gmail.com");
  });

  it("opens the mobile menu, supports keyboard toggle, and closes on link and route change", () => {
    cy.viewport(375, 812);
    cy.visit("/privacy");

    cy.get('[data-cy="public-mobile-menu"]').should(($el) => {
      expect($el[0].tagName).to.eq("DETAILS");
    });
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-menu"]').should("be.visible");
    cy.get('[data-cy="public-nav-privacy-desktop"]').should("not.be.visible");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-privacy-mobile"]').should("be.visible");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("be.visible");

    cy.get('[data-cy="public-nav-sign-in-mobile"]').click();
    cy.location("pathname").should("eq", "/sign-in");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-brand"]').click();
    cy.location("pathname").should("eq", "/");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");

    cy.get('[data-cy="public-nav-menu"]').focus().type("{enter}");
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("be.visible");
    cy.get('[data-cy="public-nav-menu"]').focus().type("{enter}");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("not.be.visible");
  });

  it("wraps signed-out 404 responses in the public shell", () => {
    cy.request({
      url: "/missing-public-shell-test",
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(404);
      expect(response.body).to.contain('data-cy="public-header"');
      expect(response.body).to.contain('data-cy="public-footer"');
      expect(response.body).to.not.contain('data-cy="main-nav-drawer"');
      expect(response.body).to.not.contain("api/events/active");
      expect(response.body).to.not.contain("Unauthenticated");
    });

    cy.visit("/missing-public-shell-test", { failOnStatusCode: false });
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
  });

  it("hides public install links and landing install button in installed mode", () => {
    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="nav-install-desktop"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");
    cy.get('[data-cy="public-sign-in"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );

    cy.visit("/", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="public-landing"]').should("be.visible");
    cy.get('[data-cy="public-landing-install"]').should("not.exist");
    cy.get('[data-cy="public-landing-sign-in"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
  });

  it("renders the approved landing copy and makes no active-event or preview requests signed out", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*").as("preview");
    cy.visit("/");

    cy.location("pathname").should("eq", "/");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get('[data-cy="public-landing"]').should("be.visible");
    cy.get('[data-cy="public-landing-heading"]').should(($heading) => {
      expect($heading.text().trim()).to.eq(
        "A private movie club for our friends.",
      );
    });
    cy.get('[data-cy="public-landing-intro"]')
      .should(
        "contain",
        "Basement of Stinkology is where we add movies to the group watchlist",
      )
      .and("contain", "keep a log of what we've watched together.");
    cy.get('[data-cy="public-landing-sign-in"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
    cy.get('[data-cy="public-landing-install"]').should(
      "have.attr",
      "href",
      "/install",
    );

    cy.get('[data-cy="public-landing-step"]').should("have.length", 3);
    cy.get('[data-cy="public-landing-step"]')
      .eq(0)
      .should("contain", "Add picks")
      .and("contain", "Put movies you want to see on the group watchlist.");
    cy.get('[data-cy="public-landing-step"]')
      .eq(1)
      .should("contain", "See what's next")
      .and(
        "contain",
        "Check what everyone is interested in before movie night.",
      );
    cy.get('[data-cy="public-landing-step"]')
      .eq(2)
      .should("contain", "Keep the log")
      .and(
        "contain",
        "Record what we watched at each event so we remember over the years.",
      );

    cy.get(
      '[data-cy="home-hub"], [data-cy="home-loading"], [data-cy="home-no-active-event"]',
    ).should("not.exist");
    cy.get('[data-cy="public-landing"] img').should("not.exist");
    cy.get('[data-cy="public-landing"]')
      .invoke("text")
      .should("not.match", /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
      .and("not.contain", "Stinkfest");
    cy.get(
      '[data-cy="public-landing"] a[href="/events"], [data-cy="public-landing"] a[href="/movies/what-to-watch"]',
    ).should("not.exist");
    ["public-landing", "public-header", "public-footer"].forEach((shell) => {
      cy.get(`[data-cy="${shell}"]`)
        .find(
          'a[href="/sign-up"], a[href="/faq"], a[href="/help"], a[href="/status"]',
        )
        .should("not.exist");
    });
    cy.get("body")
      .invoke("text")
      .should(
        "not.match",
        /invite[\s-]?only|request an invite|ask for an invite/i,
      );

    cy.get("@activeEvent.all").should("have.length", 0);
    cy.get("@preview.all").should("have.length", 0);
    cy.request("/")
      .its("body")
      .should("contain", 'data-cy="public-landing"')
      .and("not.contain", "api/events/active")
      .and("not.contain", "Unauthenticated");
  });

  it("navigates from the landing Sign in button to sign-in", () => {
    cy.visit("/");
    cy.get('[data-cy="public-landing-sign-in"]').click();
    cy.location("pathname").should("eq", "/sign-in");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get("input[name=email]").should("exist");
  });

  it("renders signed-out public pages without hydration warnings or console errors", () => {
    ["/", "/sign-in", "/install", "/privacy"].forEach((route) => {
      cy.visit(route, {
        onBeforeLoad(win) {
          captureConsole(win);
        },
      });
      cy.get('[data-cy="public-header"]').should("be.visible");
      if (route === "/") {
        cy.get('[data-cy="public-landing"]').should("be.visible");
      }
      waitForHydration();
      assertNoHydrationOrConsoleErrors();
    });
  });

  it("fetches the active event once when a mounted signed-out layout acquires a session", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.visit("/install");
    waitForInstallPageMounted();
    cy.get("@activeEvent.all").should("have.length", 0);

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.wait("@activeEvent");
    cy.get("@activeEvent.all").should("have.length", 1);
    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");

    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Stinkfest 26").should("be.visible");

    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get("@activeEvent.all").should("have.length", 1);
  });
});
