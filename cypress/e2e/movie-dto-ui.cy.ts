/// <reference types="cypress" />

import {
  activeEventFixture,
  emptyMoviesFixture,
  eventDetailFixture,
  matrixMovie,
  noPosterMovie,
  nullImageWhatToWatchFixture,
} from "./member-page-fixtures";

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

function pushClientRoute(path: string) {
  cy.get("#__nuxt")
    .should(($el) => {
      expect(($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__).to
        .exist;
    })
    .then(($el) => {
      const app = (
        $el[0] as unknown as {
          __vue_app__: {
            config: {
              globalProperties: {
                $router: { push: (path: string) => Promise<unknown> };
              };
            };
          };
        }
      ).__vue_app__;
      return app.config.globalProperties.$router.push(path);
    });
  cy.location("pathname").should("eq", path);
}

function visitAdminArea() {
  cy.viewport(1280, 800);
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
}

describe("Movie DTO UI states", () => {
  it("shows Add Movie null poster safely and displays submit errors", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie, noPosterMovie] },
    }).as("search");
    pushClientRoute("/users/me/watch-list/add-movie");

    cy.get("input[name=search]").type("movie");
    cy.get('[data-cy="add-movie-results"]')
      .should("contain", "The Matrix")
      .and("contain", "No Poster Movie");
    cy.get('[data-cy="add-movie-results"] li')
      .eq(1)
      .find("img")
      .should("not.exist");
    cy.get(
      '[data-cy="add-movie-results"] img[src*="undefined"], [data-cy="add-movie-results"] img[src*="null"]',
    ).should("not.exist");

    cy.get('[data-cy="add-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.intercept("POST", "/api/users/me/watch-list", {
      statusCode: 502,
      body: { statusCode: 502, statusMessage: "Movie data unavailable" },
    }).as("addMovie");
    cy.contains("button", "Add Movie").click();
    cy.wait("@addMovie");
    cy.get('[data-cy="add-movie-submit-error"]')
      .should("be.visible")
      .and("contain", "Couldn't add this movie. Try again.");
    cy.contains("button", "Add Movie").should("not.be.disabled");
  });

  it("renders Log Movie search results and selection with the app DTO", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: [],
    }).as("watchList");
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie, noPosterMovie] },
    }).as("search");
    pushClientRoute("/events/stinkfest-25/log-movie");

    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get('input[name="search"]').type("movie");
    cy.get('[data-cy="log-movie-results"]')
      .should("contain", "The Matrix")
      .and("contain", "No Poster Movie");
    cy.get('[data-cy="log-movie-results"] li')
      .eq(1)
      .find("img")
      .should("not.exist");
    cy.get('[data-cy="log-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.get('[data-cy="log-movie-selected"]')
      .should("be.visible")
      .and("contain", "The Matrix");
  });

  it("renders What to Watch null poster/backdrop without broken images", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: nullImageWhatToWatchFixture,
    }).as("watchList");
    pushClientRoute("/movies/what-to-watch");

    cy.get('[data-cy="what-to-watch-card"]')
      .should("be.visible")
      .and("contain", "No Poster Movie");
    cy.get('[data-cy="what-to-watch-card"] figure img').should("not.exist");
    cy.get(
      '[data-cy="what-to-watch-card"] img[src*="undefined"], [data-cy="what-to-watch-card"] img[src*="null"]',
    ).should("not.exist");
  });

  it("renders a MovieCard with null poster without a broken image", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/users/me/watch-list", {
      body: [
        {
          id: "watch-null",
          movie: {
            id: "movie-null",
            title: "No Poster Movie",
            poster: null,
            backdrop: null,
          },
        },
      ],
    }).as("watchList");
    pushClientRoute("/users/me/watch-list");

    cy.contains("Remove No Poster Movie").should("exist");
    cy.get(
      'img[src*="undefined"], img[src*="null"], img[src="/null"], img[src="/undefined"]',
    ).should("not.exist");
  });
});
