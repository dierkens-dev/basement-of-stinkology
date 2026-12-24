/// <reference types="cypress" />

const baseUrl = Cypress.config("baseUrl");

describe("Auth", () => {
  it("When I Sign out And Sign Back in I should be redirected to the original URL", () => {
    cy.env<{ admin_user: string; admin_password: string }>([
      "admin_user",
      "admin_password",
    ]).then(({ admin_user, admin_password }) => {
      cy.login(admin_user, admin_password);

      cy.visit("/events");

      cy.getByDataCy("main-nav-drawer").click();
      cy.getByDataCy("sign-out-mobile").click();

      cy.get("#submitButton").should("be.visible").click();

      cy.url().should(
        "eq",
        `${baseUrl}/sign-in?callbackUrl=${baseUrl}/events&error=undefined`,
      );

      cy.get("input[name=email]").type(admin_user);
      cy.get("input[name=password]").type(admin_password);
      cy.get("button[type=submit]").click();

      cy.url().should("eq", `${baseUrl}/events`);
    });
  });
});
