/// <reference types="cypress" />

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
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

describe("Release notes page", () => {
  it("renders /changelog signed out with public shell, entries, and no API or auth shell", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*").as("preview");
    cy.visit("/changelog", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    waitForHydration();

    cy.title().should("eq", "Release Notes - Basement of Stinkology");
    cy.get('meta[name="description"]').should(
      "have.attr",
      "content",
      "Notable user-facing changes and release notes for Basement of Stinkology.",
    );
    cy.get('[data-cy="changelog-page"]').should("be.visible");
    cy.get("article.prose h1").should("contain", "Release Notes");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get('[data-cy="public-footer-changelog"]')
      .should("have.attr", "href", "/changelog")
      .and("have.text", "Release notes");
    cy.get(
      '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], [data-cy="public-header"] a[href="/users/me/profile"], [data-cy="public-header"] a[href="/admin/users"], [data-cy="public-header"] a[href^="/api/auth"]',
    ).should("not.exist");

    const knownVersions = [
      "v1.5.26",
      "v1.5.25",
      "v1.5.24",
      "v1.5.23",
      "v1.5.22",
    ];
    cy.get('[data-cy^="changelog-release-"]').should(($sections) => {
      expect($sections.length).to.be.at.least(knownVersions.length);
      const versions = Array.from($sections, (section) =>
        (section.getAttribute("data-cy") ?? "").replace(
          "changelog-release-",
          "",
        ),
      );
      expect(versions).to.include.members(knownVersions);
      const sorted = [...versions].sort((left, right) => {
        const leftParts = left.replace(/^v/, "").split(".").map(Number);
        const rightParts = right.replace(/^v/, "").split(".").map(Number);
        return (
          (rightParts[0] ?? 0) - (leftParts[0] ?? 0) ||
          (rightParts[1] ?? 0) - (leftParts[1] ?? 0) ||
          (rightParts[2] ?? 0) - (leftParts[2] ?? 0)
        );
      });
      expect(versions).to.deep.eq(sorted);
    });
    knownVersions.forEach((version) => {
      cy.get(`[data-cy="changelog-release-${version}"]`).should("be.visible");
    });

    cy.get('[data-cy="changelog-release-v1.5.26"]')
      .should("contain", "December 30, 2026")
      .and("contain", "New Release Notes page at")
      .and("contain", "/changelog");
    cy.get('[data-cy="changelog-release-v1.5.25"]')
      .should("contain", "December 30, 2026")
      .and("contain", "Navigation now fits on every screen size.");
    cy.get('[data-cy="changelog-release-v1.5.24"]')
      .should("contain", "December 27, 2026")
      .and("contain", "New Help & FAQ page at");
    cy.get('[data-cy="changelog-release-v1.5.24"] code').should(
      "have.text",
      "/faq",
    );
    cy.get('[data-cy="changelog-release-v1.5.23"]')
      .should("contain", "December 26, 2026")
      .and("contain", "Sign in with Google");
    cy.get('[data-cy="changelog-release-v1.5.22"]')
      .should("contain", "December 25, 2026")
      .and("contain", "Access is now invite-only.");

    cy.get("@activeEvent.all").should("have.length", 0);
    cy.get("@preview.all").should("have.length", 0);

    cy.request({
      url: "/changelog",
      headers: { Accept: "text/html" },
    }).then((response) => {
      expect(response.status).to.eq(200);
      [
        'data-cy="public-header"',
        'data-cy="changelog-page"',
        'data-cy="public-footer"',
        'data-cy="public-footer-changelog"',
        "v1.5.26",
        "v1.5.25",
        "v1.5.22",
      ].forEach((text) => {
        expect(response.body).to.contain(text);
      });
      expect(response.body).not.to.contain("api/events/active");
      expect(response.body).not.to.contain("Unauthenticated");
      expect(response.body).not.to.contain('data-cy="main-nav-drawer"');
    });

    assertNoHydrationOrConsoleErrors();
  });

  it("reaches /changelog from the public footer and FAQ", () => {
    cy.visit("/privacy");
    cy.get('[data-cy="public-footer-changelog"]').click();
    cy.location("pathname").should("eq", "/changelog");
    cy.get('[data-cy="changelog-page"]').should("be.visible");

    cy.visit("/faq");
    cy.get('[data-cy="faq-changelog-link"]').click();
    cy.location("pathname").should("eq", "/changelog");
    cy.get('[data-cy="changelog-page"]').should("be.visible");
  });

  it("renders signed-in /changelog under the app shell with a footer link", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", { body: { data: null } }).as(
      "activeEvent",
    );
    cy.visit("/changelog");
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
    cy.get('[data-cy="changelog-page"]').should("be.visible");
    cy.get('[data-cy="signed-in-footer"]').should("be.visible");
    cy.get('[data-cy="signed-in-footer-changelog"]')
      .should("have.attr", "href", "/changelog")
      .and("contain.text", "Release notes");
    cy.get('[data-cy="changelog-release-v1.5.25"]').should("be.visible");
  });
});
