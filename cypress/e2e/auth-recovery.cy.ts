/// <reference types="cypress" />

function waitForHydration() {
  cy.get("#__nuxt").should(($el) => {
    expect(
      ($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__,
      "Nuxt app mounted",
    ).to.exist;
  });
}

function bodyValue(body: unknown, key: string): string | null {
  if (typeof body === "string") {
    return new URLSearchParams(body).get(key);
  }
  if (body && typeof body === "object" && key in body) {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  }
  return null;
}

function callbackUrlFromBody(body: unknown): string | null {
  return bodyValue(body, "callbackUrl");
}

describe("Auth recovery UI and endpoints", () => {
  it("shows the email-link entry on /sign-in", () => {
    cy.visit("/sign-in");
    cy.contains("a", "Email me a sign-in link")
      .should("be.visible")
      .and("have.attr", "href", "/sign-in-with-email");
  });

  it("shows the email-link request form on /sign-in-with-email without link params", () => {
    cy.visit("/sign-in-with-email");
    cy.get("input[name=email]").should("be.visible");
    cy.get("button[type=submit]").should("contain.text", "Send sign-in link");
  });

  it("shows an invalid-link message for an invalid email-link code", () => {
    cy.visit(
      "/sign-in-with-email?mode=signIn&oobCode=invalid&email=friend%40example.com",
    );
    cy.contains(
      "This sign-in link is invalid or expired. Request a new link.",
    ).should("be.visible");
    cy.contains("a", "Request a new link").should(
      "have.attr",
      "href",
      "/sign-in-with-email",
    );
  });

  it("shows an invalid-link message when email param is missing", () => {
    cy.visit("/sign-in-with-email?mode=signIn&oobCode=valid-without-email");
    cy.contains(
      "This sign-in link is invalid or expired. Request a new link.",
    ).should("be.visible");
  });

  it("completes a valid email-link sign-in and keeps the callback destination", () => {
    cy.intercept("POST", "/api/auth/callback/email*", {
      statusCode: 200,
      body: { url: `${Cypress.config("baseUrl")}/` },
    }).as("emailSignIn");
    cy.visit(
      "/sign-in-with-email?mode=signIn&oobCode=valid-code&email=friend%40example.com&callbackUrl=%2Fprivacy%3Ferror%3Dold",
    );
    waitForHydration();
    cy.wait("@emailSignIn").then(({ request }) => {
      expect(bodyValue(request.body, "callbackUrl")).to.eq("/");
      expect(bodyValue(request.body, "email")).to.eq("friend@example.com");
    });
    cy.location("pathname").should("eq", "/privacy");
    cy.location("search").should("eq", "?error=old");
    cy.contains(
      "This sign-in link is invalid or expired. Request a new link.",
    ).should("not.exist");
  });

  it("shows neutral password-reset confirmation copy with spam hint", () => {
    cy.intercept("POST", "/api/auth/password-reset", { statusCode: 204 }).as(
      "reset",
    );
    cy.visit("/sign-in");
    cy.contains("a", "Reset Password").click();
    cy.url().should("include", "/password-reset");
    waitForHydration();
    cy.get("input[name=email]").should("be.visible").type("friend@example.com");
    cy.contains("button", "Reset Password").should("be.visible").click();
    cy.wait("@reset");
    cy.contains(
      "If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.",
    ).should("be.visible");
  });

  it("accepts sign-in-link requests with neutral 204 and validates input", () => {
    cy.request({
      method: "POST",
      url: "/api/auth/sign-in-link",
      body: { email: "missing@example.com" },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(204);
    });

    cy.request({
      method: "POST",
      url: "/api/auth/sign-in-link",
      body: { email: "not-an-email" },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(400);
    });

    cy.request({
      method: "POST",
      url: "/api/auth/sign-in-link",
      body: { email: "missing@example.com", callbackUrl: "/movies" },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(204);
    });

    for (const callbackUrl of [
      "//evil.example",
      "https://evil.example",
      "movies",
      "/\n/evil.example",
      "/\t/evil.example",
    ]) {
      cy.request({
        method: "POST",
        url: "/api/auth/sign-in-link",
        body: { email: "friend@example.com", callbackUrl },
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.eq(400);
        expect(response.body.data.fieldErrors.callbackUrl).to.exist;
      });
    }
  });

  it("returns neutral 204 for unknown password-reset emails", () => {
    cy.request({
      method: "POST",
      url: "/api/auth/password-reset",
      body: { email: "missing@example.com" },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(204);
      expect(
        response.body == null || response.body === ""
          ? ""
          : JSON.stringify(response.body),
      ).to.eq("");
    });
  });

  it("hides the Google button when the provider is not configured", () => {
    cy.intercept("GET", "/api/auth/providers", {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
    }).as("providers");
    cy.visit("/sign-in");
    cy.wait("@providers");
    cy.contains("button", "Sign in with Google").should("not.exist");
  });

  it("shows the Google button when the provider is configured", () => {
    cy.intercept("GET", "/api/auth/providers", {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
      google: { id: "google", name: "Google", type: "oauth" },
    }).as("providers");
    cy.visit("/sign-in");
    cy.wait("@providers");
    cy.contains("button", "Sign in with Google").should("be.visible");
  });

  it("submits, confirms, and resends an email sign-in link", () => {
    cy.intercept("POST", "/api/auth/sign-in-link", { statusCode: 204 }).as(
      "signInLink",
    );
    cy.visit("/sign-in-with-email?callbackUrl=/movies");
    waitForHydration();
    cy.get("input[name=email]").type("Friend@Example.com");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLink").its("request.body").should("deep.equal", {
      email: "Friend@Example.com",
      callbackUrl: "/movies",
    });
    cy.contains(
      "If an account exists for that email, check your inbox for a sign-in link.",
    ).should("be.visible");
    cy.contains("button", "Resend link").click();
    cy.wait("@signInLink").its("request.body").should("deep.equal", {
      email: "friend@example.com",
      callbackUrl: "/movies",
    });
  });

  it("renders formErrors from a 400 response", () => {
    cy.intercept("POST", "/api/auth/sign-in-link", {
      statusCode: 400,
      body: { data: { formErrors: ["Bad email."], fieldErrors: {} } },
    }).as("signInLink");
    cy.visit("/sign-in-with-email");
    waitForHydration();
    cy.get("input[name=email]").type("friend@example.com");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLink");
    cy.get(".alert-error").should("contain.text", "Bad email.");
  });

  it("renders fieldErrors from a 400 response", () => {
    cy.intercept("POST", "/api/auth/sign-in-link", {
      statusCode: 400,
      body: {
        data: {
          formErrors: [],
          fieldErrors: { email: ["Email is invalid."] },
        },
      },
    }).as("signInLink");
    cy.visit("/sign-in-with-email");
    waitForHydration();
    cy.get("input[name=email]").type("friend@example.com");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLink");
    cy.get("input[name=email]")
      .closest("div")
      .parent()
      .find(".text-error")
      .should("contain.text", "Email is invalid.");
    cy.get(".alert-error").should("not.exist");
  });

  it("shows a generic error for 500 and network failures", () => {
    cy.intercept("POST", "/api/auth/sign-in-link", {
      statusCode: 500,
      body: { statusMessage: "Server Error" },
    }).as("signInLink");
    cy.visit("/sign-in-with-email");
    waitForHydration();
    cy.get("input[name=email]").type("friend@example.com");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLink");
    cy.contains("Could not send link. Try again.").should("be.visible");

    cy.intercept("POST", "/api/auth/sign-in-link", {
      forceNetworkError: true,
    }).as("signInLinkNetwork");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLinkNetwork");
    cy.contains("Could not send link. Try again.").should("be.visible");
  });

  it("forwards safe callbackUrl and omits unsafe values", () => {
    cy.intercept("POST", "/api/auth/sign-in-link", { statusCode: 204 }).as(
      "signInLink",
    );
    cy.visit("/sign-in-with-email?callbackUrl=/movies");
    waitForHydration();
    cy.get("input[name=email]").type("friend@example.com");
    cy.contains("button", "Send sign-in link").click();
    cy.wait("@signInLink")
      .its("request.body.callbackUrl")
      .should("eq", "/movies");

    const sameOriginDoubleSlash = encodeURIComponent(
      `${Cypress.config("baseUrl")}//evil.example`,
    );
    for (const unsafe of [
      "%2F%2Fevil.example",
      "https%3A%2F%2Fevil.example",
      "movies",
      "%2F%0A%2Fevil.example",
      "%2F%09%2Fevil.example",
      sameOriginDoubleSlash,
    ]) {
      cy.visit(`/sign-in-with-email?callbackUrl=${unsafe}`);
      waitForHydration();
      cy.get("input[name=email]").type("friend@example.com");
      cy.contains("button", "Send sign-in link").click();
      cy.wait("@signInLink")
        .its("request.body.callbackUrl")
        .should("be.undefined");
    }
  });

  it("shows the request form when mode or oobCode is missing", () => {
    cy.visit("/sign-in-with-email?mode=signIn");
    cy.get("input[name=email]").should("be.visible");
    cy.get("button[type=submit]").should("contain.text", "Send sign-in link");

    cy.visit("/sign-in-with-email?oobCode=abc");
    cy.get("input[name=email]").should("be.visible");
    cy.get("button[type=submit]").should("contain.text", "Send sign-in link");
  });

  it("renders password-reset fieldErrors from a 400 response", () => {
    cy.intercept("POST", "/api/auth/password-reset", {
      statusCode: 400,
      body: {
        data: {
          formErrors: [],
          fieldErrors: { email: ["Email is invalid."] },
        },
      },
    }).as("passwordReset");
    cy.visit("/password-reset");
    waitForHydration();
    cy.get("input[name=email]").type("friend@example.com");
    cy.get("button[type=submit]").click();
    cy.wait("@passwordReset");
    cy.get("input[name=email]")
      .closest("div")
      .parent()
      .find(".text-error")
      .should("contain.text", "Email is invalid.");
    cy.get(".alert-error").should("not.exist");
  });

  it("rejects invalid password-reset payloads", () => {
    cy.request({
      method: "POST",
      url: "/api/auth/password-reset",
      body: { email: "not-an-email" },
      failOnStatusCode: false,
    }).then((response) => {
      expect(response.status).to.eq(400);
    });
  });

  it("shows known sign-in error copy on /sign-in", () => {
    cy.visit("/sign-in?error=CredentialsSignin");
    cy.contains("Incorrect sign in credentials.").should("be.visible");

    cy.visit("/sign-in?error=GoogleNoAccount");
    cy.contains(
      "No account found for that Google email. Ask for an invite or sign in with your password.",
    ).should("be.visible");

    cy.visit("/sign-in?error=InviteRequired");
    cy.contains(
      "This account hasn't been invited. Ask a group admin for an invitation.",
    ).should("be.visible");
    cy.contains("Sign in could not be completed. Try again.").should(
      "not.exist",
    );
    cy.get(".alert-error").should("not.exist");

    cy.visit("/sign-in?error=unexpected");
    cy.contains("Sign in could not be completed. Try again.").should(
      "be.visible",
    );
  });

  it("forwards safe Google callbackUrl and normalizes unsafe values", () => {
    cy.intercept("GET", "/api/auth/providers", {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
      google: { id: "google", name: "Google", type: "oauth" },
    }).as("providers");
    cy.intercept("POST", "/api/auth/signin/google*", {
      statusCode: 200,
      body: { url: "/sign-in?googleIntercepted=1" },
    }).as("googleSignIn");

    cy.visit("/sign-in?callbackUrl=/movies");
    waitForHydration();
    cy.wait("@providers");
    cy.contains("button", "Sign in with Google").click();
    cy.wait("@googleSignIn").then(({ request }) => {
      expect(callbackUrlFromBody(request.body)).to.eq("/movies");
    });

    const sameOriginCallback = `${Cypress.config("baseUrl")}/events?view=upcoming`;
    cy.visit(`/sign-in?callbackUrl=${encodeURIComponent(sameOriginCallback)}`);
    waitForHydration();
    cy.wait("@providers");
    cy.contains("button", "Sign in with Google").click();
    cy.wait("@googleSignIn").then(({ request }) => {
      expect(callbackUrlFromBody(request.body)).to.eq("/events?view=upcoming");
    });

    for (const unsafe of ["%2F%2Fevil.example", "movies"]) {
      cy.visit(`/sign-in?callbackUrl=${unsafe}`);
      waitForHydration();
      cy.wait("@providers");
      cy.contains("button", "Sign in with Google").click();
      cy.wait("@googleSignIn").then(({ request }) => {
        expect(callbackUrlFromBody(request.body)).to.eq("/");
      });
    }
  });

  it("preserves safe callbackUrl on email-link entry and retry links", () => {
    cy.visit("/sign-in?callbackUrl=%2Fmovies%3Fview%3Dupcoming");
    waitForHydration();
    cy.contains("a", "Email me a sign-in link").should(
      "have.attr",
      "href",
      "/sign-in-with-email?callbackUrl=/movies?view=upcoming",
    );

    const sameOriginCallback = `${Cypress.config("baseUrl")}/events`;
    cy.visit(`/sign-in?callbackUrl=${encodeURIComponent(sameOriginCallback)}`);
    waitForHydration();
    cy.contains("a", "Email me a sign-in link").should(
      "have.attr",
      "href",
      "/sign-in-with-email?callbackUrl=/events",
    );

    cy.visit(
      "/sign-in-with-email?mode=signIn&oobCode=invalid&email=friend%40example.com&callbackUrl=%2Fmovies",
    );
    cy.contains("a", "Request a new link").should(
      "have.attr",
      "href",
      "/sign-in-with-email?callbackUrl=/movies",
    );
  });

  it("normalizes malformed credentials callbackUrl before submitting", () => {
    cy.intercept("POST", "/api/auth/callback/credentials*", {
      statusCode: 200,
      body: { url: "/sign-in?error=CredentialsSignin" },
    }).as("credentials");
    cy.visit("/sign-in?callbackUrl=movies");
    waitForHydration();
    cy.get("input[name=email]").type("missing@example.com");
    cy.get("input[name=password]").type("password123");
    cy.contains("button", "Sign In").click();
    cy.wait("@credentials").then(({ request }) => {
      expect(callbackUrlFromBody(request.body)).to.eq("/");
    });
  });
});
