/// <reference types="cypress" />

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
};

function requireAdmin(this: Mocha.Context) {
  if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) {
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
  id: 1,
  title: "The Matrix",
  poster_path: "/m.jpg",
  overview: "Neo",
  release_date: "1999-03-31",
};

function visitAddMovie() {
  cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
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
    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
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
            id: 2,
            title: "The Matrix Reloaded",
            poster_path: "/m2.jpg",
            overview: "More",
            release_date: "2003-05-15",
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

  it("renders the modal states without hydration warnings", function () {
    requireAdmin.call(this);
    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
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
