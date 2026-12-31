/// <reference types="cypress" />

import { activeEventFixture, makeGate } from "./member-page-fixtures";

const adminSession = {
  user: {
    id: "test-admin",
    email: "admin@example.com",
    name: "Admin",
    role: "ADMIN",
    emailVerified: true,
    avatar: null,
  },
};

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

function visitAdminHome(options: { desktop?: boolean } = {}) {
  if (options.desktop) {
    cy.viewport(1280, 800);
  } else {
    cy.viewport(375, 812);
  }
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.intercept("GET", "/api/watch-lists/movies*", {
    body: { results: {} },
  }).as("preview");
  cy.visit("/");
  waitForHydration();
  cy.intercept("GET", "/api/auth/session*", {
    statusCode: 200,
    body: adminSession,
  }).as("session");
  triggerVisibilityRefresh();
  cy.wait("@session");
  cy.wait("@activeEvent");
  cy.get('[data-cy="home-hub"]').should("be.visible");
  if (options.desktop) {
    cy.get(".dropdown-end > label").click();
    cy.get('[data-cy="refresh-movie-json"]').should("be.visible");
    return;
  }
  cy.get('[data-cy="main-nav-drawer"]').click();
  cy.get(".drawer-side").should(($side) => {
    const side = $side[0] as HTMLElement;
    const style = side.ownerDocument.defaultView?.getComputedStyle(side);
    expect(style?.visibility).to.eq("visible");
    expect(Number.parseFloat(style?.opacity ?? "0")).to.eq(1);
  });
}

function interceptOldSync() {
  cy.intercept("GET", "/api/admin/sync/sync").as("oldSync");
}

describe("Admin movie refresh", () => {
  it("posts a bounded refresh, disables the button while pending, and shows success", () => {
    const { gate, release } = makeGate();
    cy.intercept("POST", "/api/admin/movies/refresh", (req) => {
      expect(req.body).to.deep.equal({});
      return gate.then(() => {
        req.reply({
          body: {
            checked: 2,
            updated: 2,
            failed: [],
            deferred: 0,
            watchProviders: {
              checked: 1,
              updated: 1,
              failed: [],
              deferred: 0,
            },
          },
        });
      });
    }).as("refresh");
    interceptOldSync();
    visitAdminHome();

    cy.get('[data-cy="refresh-movie-json-mobile"]')
      .should("not.be.disabled")
      .click();
    cy.get('[data-cy="refresh-movie-json-mobile"]').should("be.disabled");
    cy.then(() => release());
    cy.wait("@refresh");

    cy.contains("Movie data refreshed").should("be.visible");
    cy.contains("2 movies updated.").should("be.visible");
    cy.contains("Streaming availability: 1 updated.").should("be.visible");
    cy.get('[data-cy="refresh-movie-json-mobile"]').should("not.be.disabled");
    cy.get("@oldSync.all").should("have.length", 0);
  });

  it("shows the up-to-date toast when no stale movies exist (legacy response without watchProviders)", () => {
    cy.intercept("POST", "/api/admin/movies/refresh", {
      body: { checked: 0, updated: 0, failed: [], deferred: 0 },
    }).as("refresh");
    interceptOldSync();
    visitAdminHome();

    cy.get('[data-cy="refresh-movie-json-mobile"]').click();
    cy.contains("Movie data is up to date").should("be.visible");
    cy.contains("No stale movies to refresh.").should("be.visible");
    cy.get("@oldSync.all").should("have.length", 0);
  });

  it("shows partial failure and deferred counts without leaking failure reasons", () => {
    cy.intercept("POST", "/api/admin/movies/refresh", {
      body: {
        checked: 3,
        updated: 1,
        failed: [{ tmdbId: 2, reason: "unavailable" }],
        deferred: 1,
        watchProviders: {
          checked: 1,
          updated: 0,
          failed: [{ tmdbId: 9, reason: "invalid_response" }],
          deferred: 0,
        },
      },
    }).as("refresh");
    visitAdminHome();

    cy.get('[data-cy="refresh-movie-json-mobile"]').click();
    cy.contains("Movie refresh finished").should("be.visible");
    cy.contains(
      "1 updated, 1 failed, 1 deferred. Refresh again to continue. Streaming availability: 0 updated, 1 failed.",
    ).should("be.visible");
    cy.get("body").should("not.contain", "unavailable");
    cy.get("body").should("not.contain", "invalid_response");
  });

  it("shows a request failure toast and re-enables the button", () => {
    cy.intercept("POST", "/api/admin/movies/refresh", {
      statusCode: 502,
      body: { statusCode: 502, statusMessage: "Movie data unavailable" },
    }).as("refresh");
    visitAdminHome();

    cy.get('[data-cy="refresh-movie-json-mobile"]').click();
    cy.contains("Couldn't refresh movie data").should("be.visible");
    cy.contains("Try again in a moment.").should("be.visible");
    cy.get('[data-cy="refresh-movie-json-mobile"]').should("not.be.disabled");
  });

  it("shows provider-only success when core data is up to date", () => {
    cy.intercept("POST", "/api/admin/movies/refresh", {
      body: {
        checked: 0,
        updated: 0,
        failed: [],
        deferred: 0,
        watchProviders: {
          checked: 2,
          updated: 2,
          failed: [],
          deferred: 0,
        },
      },
    }).as("refresh");
    interceptOldSync();
    visitAdminHome();

    cy.get('[data-cy="refresh-movie-json-mobile"]').click();
    cy.contains("Streaming availability refreshed").should("be.visible");
    cy.contains("2 updated.").should("be.visible");
    cy.get('[data-cy="refresh-movie-json-mobile"]').should("not.be.disabled");
  });

  it("works from the desktop admin dropdown", () => {
    const { gate, release } = makeGate();
    cy.intercept("POST", "/api/admin/movies/refresh", (req) => {
      expect(req.body).to.deep.equal({});
      return gate.then(() => {
        req.reply({
          body: {
            checked: 1,
            updated: 1,
            failed: [],
            deferred: 0,
            watchProviders: {
              checked: 0,
              updated: 0,
              failed: [],
              deferred: 0,
            },
          },
        });
      });
    }).as("refresh");
    interceptOldSync();
    visitAdminHome({ desktop: true });

    cy.get('[data-cy="refresh-movie-json"]').click();
    cy.get('[data-cy="refresh-movie-json"]').should("be.disabled");
    cy.then(() => release());
    cy.wait("@refresh");

    cy.contains("Movie data refreshed").should("be.visible");
    cy.contains("1 movie updated.").should("be.visible");
    cy.get('[data-cy="refresh-movie-json"]').should("not.be.disabled");
    cy.get("@oldSync.all").should("have.length", 0);
  });
});
