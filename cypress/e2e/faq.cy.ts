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

const sectionIds = [
  "about",
  "access",
  "sign-in",
  "install",
  "events",
  "roles",
  "privacy",
];

function assertSectionContains(selector: string, phrases: string[]) {
  cy.get(selector).should(($el) => {
    const text = $el.text().replace(/\s+/g, " ");
    phrases.forEach((phrase) => {
      expect(text, `${selector} text`).to.contain(phrase);
    });
  });
}

describe("Help/FAQ page", () => {
  it("renders /faq signed out with public shell, title, description, anchors, and no API or auth shell", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*").as("preview");
    cy.visit("/faq");
    waitForHydration();

    cy.title().should("eq", "Help & FAQ - Basement of Stinkology");
    cy.get('meta[name="description"]').should(
      "have.attr",
      "content",
      "Answers about Basement of Stinkology accounts, sign-in, home screen install, events, watch lists, roles, privacy, and contact.",
    );
    cy.get('[data-cy="faq-page"]').should("be.visible");
    cy.get("h1").should("contain", "Help & FAQ");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get(
      '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], [data-cy="public-header"] a[href="/users/me/profile"], [data-cy="public-header"] a[href="/admin/users"], [data-cy="public-header"] a[href^="/api/auth"]',
    ).should("not.exist");

    sectionIds.forEach((id) => {
      cy.get(`#${id}`).should("exist");
    });
    cy.get('[data-cy="faq-contents"] a').then(($links) => {
      expect(
        Array.from($links, (element) => element.getAttribute("href")),
      ).to.deep.eq(sectionIds.map((id) => `#${id}`));
    });
    cy.get("@activeEvent.all").should("have.length", 0);
    cy.get("@preview.all").should("have.length", 0);

    cy.request({
      url: "/faq",
      headers: { Accept: "text/html" },
    }).then((response) => {
      expect(response.status).to.eq(200);
      [
        'data-cy="public-header"',
        'data-cy="faq-page"',
        'data-cy="public-footer"',
        'name="description"',
        ...sectionIds.map((id) => `id="${id}"`),
      ].forEach((text) => {
        expect(response.body).to.contain(text);
      });
      expect(response.body).not.to.contain("api/events/active");
      expect(response.body).not.to.contain("Unauthenticated");
      expect(response.body).not.to.contain('data-cy="main-nav-drawer"');
    });
  });

  it("shows the approved copy and links in each section", () => {
    cy.visit("/faq");
    waitForHydration();

    assertSectionContains('[data-cy="faq-section-about"]', [
      "private movie club for friends",
      "group watch list",
      "log of what we watched together at events",
    ]);
    assertSectionContains('[data-cy="faq-section-access"]', [
      "Accounts are invite-only.",
      "Ask a group admin for an invitation.",
      "no public self sign-up",
    ]);
    assertSectionContains('[data-cy="faq-section-sign-in"]', [
      "password",
      "email sign-in link",
      "Google",
      "existing invited account",
    ]);
    cy.get('[data-cy="faq-section-sign-in"] a[href="/sign-in"]').should(
      "exist",
    );
    assertSectionContains('[data-cy="faq-section-install"]', [
      "home screen",
      "may ask you to sign in again",
      "Follow the steps for your device on the Add to Home Screen page. A home screen app may ask you to sign in again.",
    ]);
    cy.get('[data-cy="faq-install-link"]')
      .should("have.attr", "href", "/install")
      .and("have.text", "Add to Home Screen page");
    assertSectionContains('[data-cy="faq-section-events"]', [
      "active event",
      "What to Watch",
      "watch list",
      "watched log",
      "interested",
    ]);
    cy.get('[data-cy="faq-page"]')
      .invoke("text")
      .should("not.match", /\bvote\b/i);
    assertSectionContains('[data-cy="faq-section-roles"]', [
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
    cy.get('[data-cy="faq-section-privacy"] a[href="/privacy"]')
      .should("exist")
      .and("contain.text", "Privacy Notice");
    cy.get('[data-cy="faq-section-privacy"] a[href="mailto:help@dierkens.dev"]')
      .should("exist")
      .and("have.text", "help@dierkens.dev");
    cy.get('[data-cy="faq-changelog-link"]')
      .should("have.attr", "href", "/changelog")
      .and("have.text", "Release Notes");
  });

  it("resolves anchor hashes and contents navigation", () => {
    cy.visit("/faq#roles");
    cy.location("hash").should("eq", "#roles");
    cy.get("#roles h2").should("contain", "Who can do what?");

    cy.visit("/faq");
    cy.get('[data-cy="faq-contents"] a[href="#events"]').click();
    cy.location("hash").should("eq", "#events");
    cy.get("#events").should("be.visible");
  });

  it("shows FAQ links on public surfaces and navigates from public pages", () => {
    cy.viewport(1280, 800);
    ["/sign-in", "/sign-up", "/install", "/privacy"].forEach((route) => {
      cy.visit(route);
      cy.get('[data-cy="public-header"]').should("be.visible");
      cy.get('[data-cy="public-footer"]').should("be.visible");
      cy.get('[data-cy="public-nav-faq-desktop"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
      cy.get('[data-cy="public-nav-faq-mobile"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
      cy.get('[data-cy="public-footer-faq"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
    });

    cy.visit("/privacy");
    cy.get('[data-cy="public-footer-faq"]').click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="faq-page"]').should("be.visible");

    cy.visit("/sign-in");
    cy.get('[data-cy="public-nav-faq-desktop"]').click();
    cy.location("pathname").should("eq", "/faq");
  });

  it("closes the public mobile menu after clicking FAQ on route change and same route", () => {
    cy.viewport(375, 812);
    cy.visit("/privacy");
    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-faq-mobile"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-faq-mobile"]').should("not.be.visible");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-faq-mobile"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-faq-mobile"]').should("not.be.visible");
  });

  it("hides the FAQ install link in installed mode and shows the already-installed message", () => {
    cy.viewport(1280, 800);
    cy.visit("/faq", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    waitForHydration();

    cy.get('[data-cy="faq-already-installed"]')
      .should("be.visible")
      .and("contain", "already installed");
    cy.get('[data-cy="faq-install-link"]').should("not.exist");
    cy.get("#install").should("exist");
    cy.get("#install h2").should(
      "contain",
      "How do I add it to my home screen?",
    );
    cy.get('[data-cy="public-nav-faq-desktop"]').should("be.visible");
    cy.get('[data-cy="nav-install-desktop"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");
  });

  it("renders signed-in /faq under the app shell with FAQ links in navbar, drawer, and footer", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", { body: { data: null } }).as(
      "activeEvent",
    );
    cy.visit("/faq", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForHydration();

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");

    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="public-footer"]').should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.get('[data-cy="faq-page"]').should("be.visible");
    cy.get('[data-cy="nav-faq-desktop"]')
      .should("be.visible")
      .and("have.attr", "href", "/faq");
    cy.get('[data-cy="nav-faq-mobile"]').should("have.attr", "href", "/faq");
    cy.get('[data-cy="signed-in-footer"]').should("be.visible");
    cy.get('[data-cy="signed-in-footer-faq"]').should(
      "have.attr",
      "href",
      "/faq",
    );
    cy.get('[data-cy="signed-in-footer-privacy"]').should(
      "have.attr",
      "href",
      "/privacy",
    );
    cy.get('[data-cy="signed-in-footer-changelog"]').should(
      "have.attr",
      "href",
      "/changelog",
    );
    waitForHydration();
    assertNoHydrationOrConsoleErrors();
  });

  it("navigates from signed-in desktop navbar and footer to /faq", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", { body: { data: null } }).as(
      "activeEvent",
    );
    cy.visit("/privacy", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForHydration();

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");

    cy.get('[data-cy="nav-faq-desktop"]').should("be.visible");
    cy.get('[data-cy="signed-in-footer-faq"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="faq-page"]').should("be.visible");

    cy.get('[data-cy="signed-in-footer-privacy"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/privacy");

    cy.get('[data-cy="nav-faq-desktop"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="faq-page"]').should("be.visible");
    assertNoHydrationOrConsoleErrors();
  });

  it("navigates from the signed-in mobile drawer to /faq and closes the drawer", () => {
    cy.viewport(375, 812);
    cy.intercept("GET", "/api/events/active*", { body: { data: null } }).as(
      "activeEvent",
    );
    cy.visit("/privacy");
    waitForHydration();

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");

    cy.get('[data-cy="main-nav-drawer"]').should("exist").click();
    cy.get('[data-cy="nav-faq-mobile"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get("#main-nav-drawer").should("not.be.checked");
    cy.get('[data-cy="faq-page"]').should("be.visible");
  });

  it("renders signed-in direct /faq with a session token when provided", function () {
    if (!Cypress.expose("hasSessionToken")) this.skip();

    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", { body: { data: null } }).as(
      "activeEvent",
    );
    cy.setSessionTokenCookie();
    cy.visit("/faq", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForHydration();

    cy.get('[data-cy="faq-page"]').should("be.visible");
    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.get('[data-cy="nav-faq-desktop"]').should("have.attr", "href", "/faq");
    cy.get('[data-cy="signed-in-footer-faq"]').should(
      "have.attr",
      "href",
      "/faq",
    );
    waitForHydration();
    assertNoHydrationOrConsoleErrors();
  });

  it("renders signed-out /faq without hydration warnings or console errors", () => {
    cy.visit("/faq", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    cy.get('[data-cy="public-header"]').should("be.visible");
    waitForHydration();
    assertNoHydrationOrConsoleErrors();
  });
});
