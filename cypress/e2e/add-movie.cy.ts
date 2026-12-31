/// <reference types="cypress" />

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
};

function requireAdmin(this: Mocha.Context) {
  if (!Cypress.expose("hasAdminCredentials")) {
    this.skip();
  }
}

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

function assertNoHydrationMessages() {
  cy.window().then((win) => {
    const messages = (win as CapturedWindow).__consoleMessages ?? [];
    expect(messages.join("\n")).not.to.match(/hydration/i);
  });
}

const matrixMovie = {
  tmdbId: 1,
  title: "The Matrix",
  poster: "https://image.tmdb.org/t/p/w185/m.jpg",
  overview: "Neo",
  releaseDate: "1999-03-31",
};

const noPosterMovie = {
  tmdbId: 2,
  title: "No Poster Movie",
  poster: null,
  overview: "No image",
  releaseDate: null,
};

function visitAddMovie() {
  cy.loginAsAdmin();
  cy.viewport(1280, 800);
  cy.visit("/users/me/watch-list/add-movie");
}

describe("Add movie search states", () => {
  it("shows idle for empty and whitespace input and sends no request", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*").as("searchRequest");

    cy.get('[data-cy="add-movie-idle"]')
      .should("be.visible")
      .and("contain", "Search by title to add a movie.");
    cy.get("input[name=search]").type("   ");
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
    cy.get('[data-cy="add-movie-loading"]').should("not.exist");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
  });

  it("sends no request on client navigation to add-movie", function () {
    requireAdmin.call(this);
    cy.loginAsAdmin();
    cy.viewport(1280, 800);
    cy.visit("/users/me/watch-list");
    cy.intercept("GET", "/api/movies/search*").as("searchRequest");
    cy.get('a[href="/users/me/watch-list/add-movie"]:visible').first().click();

    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);
    cy.get("input[name=search]").type("   ");
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);
  });

  it("shows loading then results when typing", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      delay: 400,
      body: {
        results: [
          matrixMovie,
          {
            tmdbId: 3,
            title: "The Matrix Reloaded",
            poster: "https://image.tmdb.org/t/p/w185/m2.jpg",
            overview: "More",
            releaseDate: "2003-05-15",
          },
        ],
      },
    }).as("searchRequest");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-loading"]').should("be.visible");
    cy.get('[data-cy="add-movie-results"]')
      .should("exist")
      .and("contain", "The Matrix")
      .and("contain", "The Matrix Reloaded");
    cy.get('[data-cy="add-movie-idle"]').should("not.exist");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
  });

  it("shows the no-results message", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [] },
    }).as("searchRequest");

    cy.get("input[name=search]").type("zzzzzz");
    cy.get('[data-cy="add-movie-no-results"]')
      .should("be.visible")
      .and("contain", "No movies found for that title.");
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
  });

  it("shows an error and retries", function () {
    requireAdmin.call(this);
    visitAddMovie();
    let failFinalSearch = true;
    cy.intercept("GET", "/api/movies/search*", (req) => {
      const search = String(req.query.search ?? "");
      if (search !== "matrix") {
        req.reply({ body: { results: [] } });
        return;
      }
      if (failFinalSearch) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: { results: [matrixMovie] } });
      }
    }).as("searchRequest");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-error"]')
      .should("be.visible")
      .and("contain", "Couldn't search movies right now.")
      .then(() => {
        failFinalSearch = false;
      });
    cy.get('[data-cy="add-movie-retry"]').click();
    cy.get('[data-cy="add-movie-results"]')
      .should("exist")
      .and("contain", "The Matrix");
  });

  it("returns to idle when clearing the search without an empty request", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("searchRequest");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-results"]').should("exist");
    cy.get("@searchRequest.all")
      .its("length")
      .then((requestCountBeforeClear) => {
        cy.get("input[name=search]").clear();
        cy.get('[data-cy="add-movie-idle"]').should("be.visible");
        cy.get('[data-cy="add-movie-results"]').should("not.exist");
        cy.get('[data-cy="add-movie-loading"]').should("not.exist");
        cy.get('[data-cy="add-movie-error"]').should("not.exist");
        cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
        cy.get("@searchRequest.all")
          .its("length")
          .should("eq", requestCountBeforeClear);
      });
  });

  it("returns to idle when clearing a failed search", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      statusCode: 500,
      body: { statusCode: 500, statusMessage: "Internal Server Error" },
    }).as("searchRequest");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-error"]').should("be.visible");
    cy.get("@searchRequest.all")
      .its("length")
      .then((requestCountBeforeClear) => {
        cy.get("input[name=search]").clear();
        cy.get('[data-cy="add-movie-idle"]').should("be.visible");
        cy.get('[data-cy="add-movie-error"]').should("not.exist");
        cy.get('[data-cy="add-movie-results"]').should("not.exist");
        cy.get('[data-cy="add-movie-loading"]').should("not.exist");
        cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
        cy.get("@searchRequest.all")
          .its("length")
          .should("eq", requestCountBeforeClear);
      });
  });

  it("keeps the existing add flow working", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("searchRequest");
    cy.intercept("POST", "/api/users/me/watch-list", (req) => {
      expect(req.body).to.deep.equal({ moviedbId: 1 });
      req.reply({ body: { result: { movie: { id: "movie-uuid-1" } } } });
    }).as("addMovie");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.contains("button", "Add Movie").click();
    cy.wait("@addMovie");
    cy.url().should("include", "/users/me/watch-list#movie-uuid-1");
  });

  it("renders a null-poster search result without a broken image", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie, noPosterMovie] },
    }).as("searchRequest");

    cy.get("input[name=search]").type("movie");
    cy.get('[data-cy="add-movie-results"]')
      .should("contain", "No Poster Movie")
      .and("contain", "The Matrix");
    cy.get('[data-cy="add-movie-results"] li')
      .eq(1)
      .find("img")
      .should("not.exist");
    cy.get(
      '[data-cy="add-movie-results"] img[src*="undefined"], [data-cy="add-movie-results"] img[src*="null"]',
    ).should("not.exist");
  });

  it("shows an inline submit error when adding a movie fails", function () {
    requireAdmin.call(this);
    visitAddMovie();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("searchRequest");
    cy.intercept("POST", "/api/users/me/watch-list", {
      statusCode: 502,
      body: { statusCode: 502, statusMessage: "Movie data unavailable" },
    }).as("addMovie");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.contains("button", "Add Movie").click();
    cy.wait("@addMovie");

    cy.get('[data-cy="add-movie-submit-error"]')
      .should("be.visible")
      .and("contain", "Couldn't add this movie. Try again.");
    cy.contains("button", "Add Movie").should("not.be.disabled");
    cy.get("dialog").should("exist");
  });

  it("renders the modal states without hydration warnings", function () {
    requireAdmin.call(this);
    cy.loginAsAdmin();
    cy.viewport(1280, 800);
    cy.on("uncaught:exception", (err) => {
      throw err;
    });
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("searchRequest");
    cy.visit("/users/me/watch-list/add-movie", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-results"]').should("exist");
    assertNoHydrationMessages();
  });
});
