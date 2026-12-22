/// <reference types="cypress" />

function requireAdmin(this: Mocha.Context) {
  if (!Cypress.env("admin_user") || !Cypress.env("admin_password")) {
    this.skip();
  }
}

const eventsFixture = {
  data: [
    {
      id: "e1",
      name: "Stinkfest 25",
      slug: "stinkfest-25",
      year: 2025,
      isLocked: false,
      _count: { movieViewing: 2 },
      _sum: { runtime: 240 },
    },
  ],
};

const playlistUrl =
  "https://embed.music.apple.com/us/playlist/stinkfest-25/pl.u-kv9lKEVC7e33Dr";

describe("Events playlist", () => {
  it("renders the playlist below event cards", function () {
    requireAdmin.call(this);
    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
    cy.viewport(1280, 800);
    cy.visit("/users/me/profile");
    cy.intercept("GET", "/api/events", { body: eventsFixture }).as("events");
    cy.get('a[href="/events"]:visible').first().click();

    cy.get('[data-cy="events-playlist"]').should("exist");
    cy.get('[data-cy="events-playlist"] h2').should("contain", "Playlist");
    cy.get('[data-cy="events-playlist"]')
      .prevAll()
      .should("contain", "Stinkfest 25");
    cy.get('iframe[title="Stinkfest Playlist"]')
      .should("exist")
      .and("have.attr", "src", playlistUrl)
      .and("have.class", "h-[450px]");
  });

  it("renders the playlist when there are no events", function () {
    requireAdmin.call(this);
    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
    cy.viewport(1280, 800);
    cy.visit("/users/me/profile");
    cy.intercept("GET", "/api/events", { body: { data: [] } }).as("events");
    cy.on("uncaught:exception", (err) => {
      throw err;
    });
    cy.get('a[href="/events"]:visible').first().click();

    cy.get('[data-cy="events-playlist"] h2').should("contain", "Playlist");
    cy.get('iframe[title="Stinkfest Playlist"]')
      .should("exist")
      .and("have.attr", "src", playlistUrl);
  });
});
