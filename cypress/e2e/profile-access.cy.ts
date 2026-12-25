/// <reference types="cypress" />

import {
  requireSessionToken,
  triggerVisibilityRefresh,
  unverifiedViewerSession,
  viewerSession,
} from "./member-page-fixtures";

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

function visitInstallWithSession(session: object) {
  cy.viewport(1280, 800);
  cy.setSessionTokenCookie();
  cy.visit("/install");
  cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
    "exist",
  );
  cy.intercept("GET", "**/api/auth/session*", { body: session }).as("session");
  triggerVisibilityRefresh();
  cy.wait("@session");
}

const unverifiedProfile = {
  id: "viewer-1",
  email: "viewer@example.com",
  emailVerified: false,
  role: "VIEWER",
  name: "Viewer",
  nickname: null,
  avatar: null,
};

const verifiedProfile = {
  id: "viewer-1",
  email: "viewer@example.com",
  emailVerified: true,
  role: "VIEWER",
  name: "Viewer",
  nickname: null,
  avatar: null,
};

describe("Profile access controls", () => {
  it("hides profile edit and avatar controls for an unverified viewer", function () {
    requireSessionToken.call(this);
    cy.intercept("GET", "/api/users/me", { body: unverifiedProfile }).as("me");
    visitInstallWithSession(unverifiedViewerSession);

    pushClientRoute("/users/me/profile");
    cy.wait("@me");
    cy.get('[data-cy="profile-edit-link"]').should("not.exist");
    cy.get('[data-cy="profile-upload-avatar-link"]').should("not.exist");
    cy.get('[data-cy="profile-verify-email-note"]')
      .should("be.visible")
      .and(
        "contain",
        "Verify your email to edit your profile or upload an avatar.",
      );

    pushClientRoute("/users/me/profile/edit");
    cy.get('[data-cy="profile-edit-verify-message"]')
      .should("be.visible")
      .and(
        "contain",
        "Verify your email to edit your profile or upload an avatar.",
      );
    cy.get('input[name="name"]').should("not.exist");

    pushClientRoute("/users/me/profile/upload-avatar");
    cy.get('[data-cy="profile-avatar-verify-message"]')
      .should("be.visible")
      .and(
        "contain",
        "Verify your email to edit your profile or upload an avatar.",
      );
    cy.get('input[type="file"]').should("not.exist");
  });

  it("updates profile controls and card icon when an unverified viewer verifies in place", function () {
    requireSessionToken.call(this);
    cy.intercept("GET", "/api/users/me", { body: unverifiedProfile }).as("me");
    visitInstallWithSession(unverifiedViewerSession);

    pushClientRoute("/users/me/profile");
    cy.wait("@me");
    cy.get('[data-cy="profile-verify-email-note"]').should("be.visible");
    cy.get('[data-cy="profile-unverified-icon"]').should("exist");
    cy.get('[data-cy="profile-verified-icon"]').should("not.exist");
    cy.get('[data-cy="profile-edit-link"]').should("not.exist");
    cy.get('[data-cy="profile-upload-avatar-link"]').should("not.exist");

    cy.intercept("GET", "**/api/auth/session*", {
      body: viewerSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");

    cy.get('[data-cy="profile-edit-link"]').should("be.visible");
    cy.get('[data-cy="profile-upload-avatar-link"]').should("be.visible");
    cy.get('[data-cy="profile-verify-email-note"]').should("not.exist");
    cy.get('[data-cy="profile-unverified-icon"]').should("not.exist");
    cy.get('[data-cy="profile-verified-icon"]').should("be.visible");
  });

  it("updates a mounted guarded profile route when an unverified viewer verifies in place", function () {
    requireSessionToken.call(this);
    cy.intercept("GET", "/api/users/me", { body: unverifiedProfile }).as("me");
    visitInstallWithSession(unverifiedViewerSession);

    pushClientRoute("/users/me/profile/edit");
    cy.get('[data-cy="profile-edit-verify-message"]').should("be.visible");
    cy.get('input[name="name"]').should("not.exist");

    cy.intercept("GET", "**/api/auth/session*", {
      body: viewerSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");

    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="profile-edit-verify-message"]').should("not.exist");
  });

  it("updates a mounted upload-avatar route when an unverified viewer verifies in place", function () {
    requireSessionToken.call(this);
    cy.intercept("GET", "/api/users/me", { body: unverifiedProfile }).as("me");
    visitInstallWithSession(unverifiedViewerSession);

    pushClientRoute("/users/me/profile/upload-avatar");
    cy.get('[data-cy="profile-avatar-verify-message"]').should("be.visible");
    cy.get('input[type="file"]').should("not.exist");

    cy.intercept("GET", "**/api/auth/session*", {
      body: viewerSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");

    cy.get('input[type="file"]').should("exist");
    cy.get('[data-cy="profile-avatar-verify-message"]').should("not.exist");
  });

  it("keeps profile edit and avatar controls for a verified viewer", function () {
    requireSessionToken.call(this);
    cy.intercept("GET", "/api/users/me", { body: verifiedProfile }).as("me");
    visitInstallWithSession(viewerSession);

    pushClientRoute("/users/me/profile");
    cy.wait("@me");
    cy.get('[data-cy="profile-edit-link"]').should("be.visible");
    cy.get('[data-cy="profile-upload-avatar-link"]').should("be.visible");
    cy.get('[data-cy="profile-verify-email-note"]').should("not.exist");

    pushClientRoute("/users/me/profile/edit");
    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="profile-edit-verify-message"]').should("not.exist");

    pushClientRoute("/users/me/profile/upload-avatar");
    cy.get('input[type="file"]').should("exist");
    cy.get('[data-cy="profile-avatar-verify-message"]').should("not.exist");
  });
});
