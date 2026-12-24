/// <reference types="cypress" />

import {
  activeEventFixture,
  makeGate,
  requireSessionToken,
  triggerVisibilityRefresh,
  unverifiedEditorSession,
  viewerSession,
  whatToWatchAllWatchedFixture,
  whatToWatchEmptyFixture,
  whatToWatchNoActiveEventFixture,
  whatToWatchSuccessFixture,
  type InterceptHandler,
} from "./member-page-fixtures";

function visitWhatToWatch(watchListHandler: object | InterceptHandler) {
  cy.viewport(1280, 800);
  cy.setCookie(
    "next-auth.session-token",
    Cypress.env("BOS_TEST_SESSION_TOKEN"),
  );
  cy.visit("/install");
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.intercept("GET", "/api/watch-lists/movies", watchListHandler).as(
    "watchList",
  );
  cy.get('a[href="/movies/what-to-watch"]:visible').first().click();
}

function openAddMovieModal() {
  cy.get('a[href="/movies/what-to-watch/add-movie"]:visible')
    .should("be.visible")
    .click();
  cy.location("pathname").should("eq", "/movies/what-to-watch/add-movie");
  cy.get("dialog").should("exist");
  cy.get('[data-cy="add-movie-idle"]')
    .should("be.visible")
    .and("contain", "Search by title to add a movie.");
  cy.get('input[name="search"]').should("exist");
}

describe("What to Watch states", () => {
  it("shows loading and keeps Add Movie modal while loading", function () {
    requireSessionToken.call(this);
    const { gate, release } = makeGate();
    visitWhatToWatch((req) =>
      gate.then(() => {
        req.reply({ body: whatToWatchSuccessFixture });
      }),
    );

    cy.get('[data-cy="what-to-watch-loading"]').should("be.visible");
    cy.get('a[href="/movies/what-to-watch/add-movie"]:visible').should(
      "be.visible",
    );
    cy.get('[data-cy="what-to-watch-card"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-empty"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-error"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-no-active-event"]').should("not.exist");
    openAddMovieModal();
    cy.get('[data-cy="what-to-watch-loading"]').should("be.visible");
    cy.then(() => release());
    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/movies/what-to-watch");
    cy.get('[data-cy="what-to-watch-card"]').should("contain", "The Matrix");
  });

  it("renders cards for an active event with picks", function () {
    requireSessionToken.call(this);
    visitWhatToWatch({ body: whatToWatchSuccessFixture });

    cy.get('[data-cy="what-to-watch-loading"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-card"]')
      .should("have.length", 1)
      .and("contain", "The Matrix");
    cy.get('[data-cy="what-to-watch-error"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-empty"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-no-active-event"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-all-watched"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-readonly-note"]').should("not.exist");
    cy.get('a[href="/movies/what-to-watch/add-movie"]:visible').should(
      "be.visible",
    );
  });

  it("shows active-event empty state and keeps Add Movie modal", function () {
    requireSessionToken.call(this);
    visitWhatToWatch({ body: whatToWatchEmptyFixture });

    cy.get('[data-cy="what-to-watch-empty"]')
      .should("be.visible")
      .and("contain", "No movies on the watch list yet.");
    cy.get('[data-cy="what-to-watch-card"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-no-active-event"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-error"]').should("not.exist");
    openAddMovieModal();
  });

  it("shows no-active-event state and keeps Add Movie modal", function () {
    requireSessionToken.call(this);
    visitWhatToWatch({ body: whatToWatchNoActiveEventFixture });

    cy.get('[data-cy="what-to-watch-no-active-event"]')
      .should("be.visible")
      .and("contain", "No active event yet.")
      .and("contain", "An admin can set an active event from an event page.");
    cy.get('[data-cy="what-to-watch-no-active-event-link"]').should(
      "have.attr",
      "href",
      "/events",
    );
    cy.get('[data-cy="what-to-watch-card"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-empty"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-error"]').should("not.exist");
    openAddMovieModal();
  });

  it("shows all-watched guidance with Show Watched off and cards when on", function () {
    requireSessionToken.call(this);
    visitWhatToWatch({ body: whatToWatchAllWatchedFixture });

    cy.get('[data-cy="what-to-watch-all-watched"]')
      .should("be.visible")
      .and(
        "contain",
        "All picks have been watched. Turn on Show Watched to see them.",
      );
    cy.get('[data-cy="what-to-watch-card"]').should("not.exist");
    cy.get('a[href="/movies/what-to-watch/add-movie"]:visible').should(
      "be.visible",
    );
    openAddMovieModal();
    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/movies/what-to-watch");
    cy.get('[data-cy="what-to-watch-show-watched"]').click();
    cy.location("search").should("include", "showWatched=true");
    cy.get('[data-cy="what-to-watch-card"]')
      .should("be.visible")
      .and("have.class", "grayscale")
      .and("contain", "Watched");
    cy.get('[data-cy="what-to-watch-all-watched"]').should("not.exist");
  });

  it("shows request error, keeps Add Movie modal, and retries successfully", function () {
    requireSessionToken.call(this);
    let failRequest = true;
    visitWhatToWatch((req) => {
      if (failRequest) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: whatToWatchSuccessFixture });
      }
    });

    cy.get('[data-cy="what-to-watch-error"]')
      .should("be.visible")
      .and("contain", "Couldn't load What to Watch right now.");
    cy.get('a[href="/movies/what-to-watch/add-movie"]:visible').should(
      "be.visible",
    );
    openAddMovieModal();
    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/movies/what-to-watch");
    cy.then(() => {
      failRequest = false;
    });
    cy.get('[data-cy="what-to-watch-retry"]').click();
    cy.get('[data-cy="what-to-watch-card"]').should("contain", "The Matrix");
    cy.get('[data-cy="what-to-watch-error"]').should("not.exist");
  });

  it("shows inline alert on failed add and allows retry", function () {
    requireSessionToken.call(this);
    visitWhatToWatch({ body: whatToWatchSuccessFixture });
    let failAdd = true;
    cy.intercept("POST", "/api/users/me/watch-list", (req) => {
      if (failAdd) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: { result: { movie: { id: "movie-1" } } } });
      }
    }).as("addMovie");

    cy.get('[data-cy="what-to-watch-card"]').should("have.length", 1);
    cy.get('[data-cy="what-to-watch-add"]').click();
    cy.get('[data-cy="what-to-watch-action-error"]')
      .should("be.visible")
      .and("contain", "Couldn't add this movie. Try again.");
    cy.get('[data-cy="what-to-watch-card"]').should("exist");
    cy.get('[data-cy="what-to-watch-add"]').should("not.be.disabled");
    cy.then(() => {
      failAdd = false;
    });
    cy.get('[data-cy="what-to-watch-add"]').click();
    cy.get("@addMovie.all").should("have.length", 2);
    cy.get('[data-cy="what-to-watch-action-error"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-card"]').should("exist");
  });

  it("shows read-only note and no add button for a viewer", function () {
    requireSessionToken.call(this);
    cy.viewport(1280, 800);
    cy.setCookie(
      "next-auth.session-token",
      Cypress.env("BOS_TEST_SESSION_TOKEN"),
    );
    cy.visit("/install");
    cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
      "exist",
    );
    cy.intercept("GET", "**/api/auth/session*", {
      body: viewerSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies", {
      body: whatToWatchSuccessFixture,
    }).as("watchList");
    cy.get('a[href="/movies/what-to-watch"]:visible').first().click();
    cy.get('[data-cy="what-to-watch-readonly-note"]')
      .should("be.visible")
      .and("contain", "can't add or vote");
    cy.get('[data-cy="what-to-watch-add"]').should("not.exist");
    cy.get('a[href="/movies/what-to-watch/add-movie"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-card"]').should("exist");
  });

  it("shows read-only note and no add button for an unverified editor", function () {
    requireSessionToken.call(this);
    cy.viewport(1280, 800);
    cy.setCookie(
      "next-auth.session-token",
      Cypress.env("BOS_TEST_SESSION_TOKEN"),
    );
    cy.visit("/install");
    cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
      "exist",
    );
    cy.intercept("GET", "**/api/auth/session*", {
      body: unverifiedEditorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies", {
      body: whatToWatchSuccessFixture,
    }).as("watchList");
    cy.get('a[href="/movies/what-to-watch"]:visible').first().click();
    cy.get('[data-cy="what-to-watch-readonly-note"]')
      .should("be.visible")
      .and("contain", "can't add or vote");
    cy.get('[data-cy="what-to-watch-add"]').should("not.exist");
    cy.get('a[href="/movies/what-to-watch/add-movie"]').should("not.exist");
    cy.get('[data-cy="what-to-watch-card"]').should("exist");
  });

  it("matches the live API contract to active-event state", function () {
    requireSessionToken.call(this);
    cy.viewport(1280, 800);
    cy.setCookie(
      "next-auth.session-token",
      Cypress.env("BOS_TEST_SESSION_TOKEN"),
    );
    cy.visit("/install");
    cy.get("#__nuxt").should(($el) => {
      expect(($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__).to
        .exist;
    });
    cy.request("/api/events/active").then((activeResponse) => {
      cy.request("/api/watch-lists/movies").then((watchListResponse) => {
        expect(watchListResponse.status).to.equal(200);
        expect(watchListResponse.body.results).to.be.an("object");
        expect(watchListResponse.body.hasActiveEvent).to.be.a("boolean");
        expect(watchListResponse.body.hasActiveEvent).to.equal(
          activeResponse.body.data !== null,
        );
        if (!watchListResponse.body.hasActiveEvent) {
          expect(watchListResponse.body.results).to.deep.equal({});
        }
      });
    });
  });
});
