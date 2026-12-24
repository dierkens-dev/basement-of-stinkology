/// <reference types="cypress" />

function requireAdmin(this: Mocha.Context) {
  if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) {
    this.skip();
  }
}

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

const eventsFixture = {
  data: [
    {
      id: "e1",
      name: "Stinkfest 26",
      slug: "stinkfest-26",
      year: 2026,
      isLocked: false,
      _count: { movieViewing: 1 },
      _sum: { runtime: 120 },
    },
  ],
};

const eventDetailFixture = {
  data: {
    id: "e1",
    name: "Stinkfest 26",
    slug: "stinkfest-26",
    year: 2026,
    isLocked: false,
    backdropUrl: null,
  },
};

const movieFixture = {
  id: "movie-1",
  title: "The Matrix",
  releaseDate: "1999-03-31",
  tagline: "",
  overview: "",
  poster: "/p.jpg",
};

const eventMoviesFixture = {
  data: {
    movieViewing: [
      {
        id: "viewing-1",
        viewingTime: "2026-12-23T12:00:00.000Z",
        movie: movieFixture,
      },
    ],
  },
};

const eventMovieViewingFixture = {
  id: "viewing-1",
  movie: movieFixture,
  viewingTime: "2026-12-23T12:00:00.000Z",
};

const watchListFixture = [
  {
    id: "watch-1",
    movie: movieFixture,
  },
];

const watchListMovieFixture = {
  id: "watch-1",
  movie: movieFixture,
};

function visitSignedInHome() {
  cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
  cy.viewport(1280, 800);
  cy.visit("/");
}

function interceptEventNavigation() {
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.intercept("GET", /\/api\/events$/, { body: eventsFixture }).as("events");
  cy.intercept("GET", /\/api\/events\/stinkfest-26$/, {
    body: eventDetailFixture,
  }).as("eventDetail");
  cy.intercept("GET", /\/api\/events\/stinkfest-26\/movies$/, {
    body: eventMoviesFixture,
  }).as("eventMovies");
  cy.intercept("GET", /\/api\/events\/stinkfest-26\/watch-list$/, {
    body: [],
  }).as("eventWatchList");
}

function openEventRemoveMovieModal() {
  interceptEventNavigation();
  cy.get('.navbar a[href="/events"]:visible').first().click();
  cy.wait("@events");
  cy.get('a[href="/events/stinkfest-26"]:visible').first().click();
  cy.wait("@eventDetail");
  cy.wait("@eventMovies");

  const removeLink = 'a[href="/events/stinkfest-26/remove-movie?id=viewing-1"]';
  cy.get(removeLink).should("exist");
  cy.get(removeLink).parents(".group").first().focus();
  cy.get(removeLink).should("be.visible").click();
}

function openWatchListRemoveMovieModal() {
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.intercept("GET", /\/api\/users\/me\/watch-list$/, {
    body: watchListFixture,
  }).as("watchList");

  cy.contains("summary", "Watch Lists").click();
  cy.get('.dropdown-content a[href="/users/me/watch-list"]').click();
  cy.wait("@watchList");

  const removeLink = 'a[href="/users/me/watch-list/remove-movie?id=watch-1"]';
  cy.get(removeLink).should("exist");
  cy.get(removeLink).parents(".group").first().focus();
  cy.get(removeLink).should("be.visible").click();
}

describe("Remove Movie modal close links", () => {
  it("event Remove Movie backdrop and Cancel point to the event page, and the backdrop navigates there", function () {
    requireAdmin.call(this);
    visitSignedInHome();
    cy.intercept("GET", /\/api\/movie-viewings\/viewing-1$/, {
      body: eventMovieViewingFixture,
    }).as("eventViewing");

    openEventRemoveMovieModal();
    cy.wait("@eventViewing");

    cy.get("dialog[open]").should("exist");
    cy.get("dialog .modal-backdrop a")
      .should("contain", "Close Modal")
      .and("have.attr", "href", "/events/stinkfest-26");
    cy.get('dialog .modal-action a[href="/events/stinkfest-26"]').should(
      "contain",
      "Cancel",
    );
    cy.get('dialog a[href^="/admin"]').should("not.exist");

    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/events/stinkfest-26");
  });

  it("watch-list Remove Movie backdrop and Cancel point to the watch list, and the backdrop navigates there", function () {
    requireAdmin.call(this);
    visitSignedInHome();
    cy.intercept("GET", /\/api\/users\/me\/watch-list\/movies\/watch-1$/, {
      body: watchListMovieFixture,
    }).as("watchListMovie");

    openWatchListRemoveMovieModal();
    cy.wait("@watchListMovie");

    cy.get("dialog[open]").should("exist");
    cy.get("dialog .modal-backdrop a")
      .should("contain", "Close Modal")
      .and("have.attr", "href", "/users/me/watch-list");
    cy.get('dialog .modal-action a[href="/users/me/watch-list"]').should(
      "contain",
      "Cancel",
    );
    cy.get('dialog a[href^="/admin"]').should("not.exist");

    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/users/me/watch-list");
  });

  it("event Remove Movie backdrop stays correct when modal data is missing or fails", function () {
    requireAdmin.call(this);
    visitSignedInHome();
    cy.intercept("GET", /\/api\/movie-viewings\/viewing-1$/, {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Not Found" },
    }).as("eventViewing");

    openEventRemoveMovieModal();
    cy.wait("@eventViewing");

    cy.get("dialog[open]").should("exist");
    cy.get("dialog .modal-box").should("not.exist");
    cy.get("dialog .modal-backdrop a")
      .should("contain", "Close Modal")
      .and("have.attr", "href", "/events/stinkfest-26");
    cy.get('dialog a[href^="/admin"]').should("not.exist");

    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/events/stinkfest-26");
  });

  it("watch-list Remove Movie backdrop stays correct when modal data is missing or fails", function () {
    requireAdmin.call(this);
    visitSignedInHome();
    cy.intercept("GET", /\/api\/users\/me\/watch-list\/movies\/watch-1$/, {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Not Found" },
    }).as("watchListMovie");

    openWatchListRemoveMovieModal();
    cy.wait("@watchListMovie");

    cy.get("dialog[open]").should("exist");
    cy.get("dialog .modal-box").should("not.exist");
    cy.get("dialog .modal-backdrop a")
      .should("contain", "Close Modal")
      .and("have.attr", "href", "/users/me/watch-list");
    cy.get('dialog a[href^="/admin"]').should("not.exist");

    cy.get("dialog .modal-backdrop a").click({ force: true });
    cy.location("pathname").should("eq", "/users/me/watch-list");
  });
});
