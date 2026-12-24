/// <reference types="cypress" />

import {
  activeEventFixture,
  archiveEventFixture,
  emptyMoviesFixture,
  eventDetailFixture,
  makeGate,
  matrixMovie,
  requireSessionToken,
  type InterceptHandler,
} from "./member-page-fixtures";

function visitLogMovie(
  searchHandler: object | InterceptHandler = { body: { results: [] } },
) {
  cy.viewport(1280, 800);
  cy.setCookie(
    "next-auth.session-token",
    Cypress.env("BOS_TEST_SESSION_TOKEN"),
  );
  cy.visit("/install");
  cy.intercept("GET", "/api/events", {
    body: { data: [archiveEventFixture] },
  }).as("events");
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.get('a[href="/events"]:visible').first().click();
  cy.intercept("GET", "/api/events/stinkfest-25", {
    body: eventDetailFixture,
  }).as("eventDetail");
  cy.intercept("GET", "/api/events/stinkfest-25/movies", {
    body: emptyMoviesFixture,
  }).as("eventMovies");
  cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
    body: [],
  }).as("eventWatchList");
  cy.get('a[href="/events/stinkfest-25"]').click();
  cy.intercept("GET", "/api/movies/search*", searchHandler).as("searchRequest");
  cy.get('a[href="/events/stinkfest-25/log-movie"]').click();
  cy.get("dialog").should("exist");
  cy.get('input[name="search"]').should("exist");
}

describe("Log Movie states", () => {
  it("opens idle and sends no request for empty or whitespace input", function () {
    requireSessionToken.call(this);
    visitLogMovie();

    cy.get('[data-cy="log-movie-idle"]')
      .should("be.visible")
      .and("contain", "Search by title to log a movie.");
    cy.get('input[name="search"]').type("   ");
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
    cy.get('[data-cy="log-movie-loading"]').should("not.exist");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");
    cy.get('[data-cy="log-movie-no-results"]').should("not.exist");
  });

  it("shows loading then results and keeps selection", function () {
    requireSessionToken.call(this);
    const { gate, release } = makeGate();
    visitLogMovie((req) =>
      gate.then(() => {
        req.reply({ body: { results: [matrixMovie] } });
      }),
    );

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-loading"]').should("be.visible");
    cy.then(() => release());
    cy.get('[data-cy="log-movie-loading"]').should("not.exist");
    cy.get('[data-cy="log-movie-results"]')
      .should("exist")
      .and("contain", "The Matrix");
    cy.get('[data-cy="log-movie-idle"]').should("not.exist");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");
    cy.get('[data-cy="log-movie-no-results"]').should("not.exist");
    cy.get('[data-cy="log-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.get('[data-cy="log-movie-selected"]')
      .should("be.visible")
      .and("contain", "The Matrix");
  });

  it("shows no-results copy", function () {
    requireSessionToken.call(this);
    visitLogMovie({ body: { results: [] } });

    cy.get('input[name="search"]').type("zzzzzz");
    cy.get('[data-cy="log-movie-no-results"]')
      .should("be.visible")
      .and("contain", "No movies found for that title. Try another title.");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
  });

  it("shows search error and retries successfully", function () {
    requireSessionToken.call(this);
    let failSearch = true;
    visitLogMovie((req) => {
      if (failSearch) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: { results: [matrixMovie] } });
      }
    });

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-error"]')
      .should("be.visible")
      .and("contain", "Couldn't search movies right now.");
    cy.then(() => {
      failSearch = false;
    });
    cy.get('[data-cy="log-movie-retry"]').click();
    cy.get('[data-cy="log-movie-results"]').should("contain", "The Matrix");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");
  });

  it("returns to idle when clearing results and failed searches without new requests", function () {
    requireSessionToken.call(this);
    let failSearch = false;
    let requestCountAfterResults = 0;
    let requestCountAfterError = 0;

    visitLogMovie((req) => {
      if (failSearch) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: { results: [matrixMovie] } });
      }
    });

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-results"]').should("exist");
    cy.get("@searchRequest.all")
      .its("length")
      .then((count) => {
        requestCountAfterResults = count;
        expect(count).to.be.at.least(1);
      });
    cy.get('input[name="search"]').clear();
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
    cy.get("@searchRequest.all")
      .its("length")
      .should((count) => {
        expect(count).to.equal(requestCountAfterResults);
      });

    cy.then(() => {
      failSearch = true;
    });
    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-error"]').should("be.visible");
    cy.get("@searchRequest.all")
      .its("length")
      .then((count) => {
        requestCountAfterError = count;
        expect(count).to.be.greaterThan(requestCountAfterResults);
      });
    cy.get('input[name="search"]').clear();
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");
    cy.get("@searchRequest.all")
      .its("length")
      .should((count) => {
        expect(count).to.equal(requestCountAfterError);
      });
  });

  it("shows inline alert on failed log submit and stays on modal route", function () {
    requireSessionToken.call(this);
    visitLogMovie({ body: { results: [matrixMovie] } });

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.intercept("POST", "/api/movies/log", {
      statusCode: 500,
      body: { statusCode: 500, statusMessage: "Internal Server Error" },
    }).as("logMovie");
    cy.contains("button", "Log Movie").click();
    cy.get('[data-cy="log-movie-submit-error"]')
      .should("be.visible")
      .and("contain", "Couldn't log this movie. Try again.");
    cy.location("pathname").should("eq", "/events/stinkfest-25/log-movie");
    cy.contains("button", "Log Movie").should("not.be.disabled");
    cy.get("dialog").should("exist");
  });

  it("trims surrounding whitespace before searching movies", function () {
    requireSessionToken.call(this);
    const requestedSearches: string[] = [];
    visitLogMovie((req) => {
      const search = String(req.query.search ?? "");
      requestedSearches.push(search);
      if (search === "matrix") {
        req.reply({ body: { results: [matrixMovie] } });
      } else {
        req.reply({ body: { results: [] } });
      }
    });

    cy.get('input[name="search"]').type(" matrix ");
    cy.get('[data-cy="log-movie-results"]').should("contain", "The Matrix");
    cy.then(() => {
      expect(requestedSearches.length).to.be.greaterThan(0);
      requestedSearches.forEach((value) => {
        expect(value).to.equal(value.trim());
      });
      expect(requestedSearches).not.to.include(" matrix ");
      expect(requestedSearches).not.to.include("matrix ");
      expect(requestedSearches[requestedSearches.length - 1]).to.equal(
        "matrix",
      );
    });
  });
});
