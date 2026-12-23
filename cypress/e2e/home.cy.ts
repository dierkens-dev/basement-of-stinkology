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

function signInAndOpenEvents() {
  cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
  cy.viewport(1280, 800);
  cy.visit("/events");
}

type InterceptHandler = (req: {
  reply: (response: { statusCode?: number; body?: unknown }) => void;
}) => void;

function toResponse(route: unknown): InterceptHandler | object {
  if (typeof route === "function") {
    return route as InterceptHandler;
  }
  if (
    route &&
    typeof route === "object" &&
    ("body" in route || "statusCode" in route || "delay" in route)
  ) {
    return route;
  }
  return { body: route };
}

function navigateHomeFromEvents(activeRoute: unknown, previewRoute: unknown) {
  cy.intercept("GET", "/api/events/active*", toResponse(activeRoute)).as(
    "activeEvent",
  );
  cy.intercept("GET", "/api/watch-lists/movies*", toResponse(previewRoute)).as(
    "preview",
  );
  cy.get('a[href="/"]:visible').first().click();
}

const activeEventFixture = {
  data: {
    name: "Stinkfest 26",
    slug: "stinkfest-26",
    year: 2026,
    isLocked: false,
    _count: { movieViewing: 3 },
    _sum: { runtime: 330 },
  },
};

const previewFixture = {
  results: {
    m1: {
      movieId: "m1",
      users: [
        { id: "u1", email: "hidden1@example.com", role: "ADMIN" },
        { id: "u2", email: "hidden2@example.com", role: "EDITOR" },
      ],
      movie: {
        id: "m1",
        title: "Movie One",
        poster: "/m1.jpg",
        releaseDate: "2020-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m2: {
      movieId: "m2",
      users: [{ id: "u3", email: "hidden3@example.com", role: "VIEWER" }],
      movie: {
        id: "m2",
        title: "Movie Two",
        poster: "/m2.jpg",
        releaseDate: "2021-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m3: {
      movieId: "m3",
      users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }],
      movie: {
        id: "m3",
        title: "Movie Three",
        poster: "/m3.jpg",
        releaseDate: "2022-01-01",
        _count: { movieViewing: 0 },
      },
    },
    m4: {
      movieId: "m4",
      users: [{ id: "u4", email: "hidden4@example.com", role: "VIEWER" }],
      movie: {
        id: "m4",
        title: "Movie Four",
        poster: "/m4.jpg",
        releaseDate: "2023-01-01",
        _count: { movieViewing: 0 },
      },
    },
    watched: {
      movieId: "watched",
      users: [{ id: "u1", email: "hidden1@example.com", role: "ADMIN" }],
      movie: {
        id: "watched",
        title: "Watched Movie",
        poster: "/w.jpg",
        releaseDate: "2019-01-01",
        _count: { movieViewing: 2 },
      },
    },
  },
};

describe("Home hub", () => {
  it("shows the editor hub with preview and links", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    cy.intercept("GET", "/api/events").as("archive");
    navigateHomeFromEvents(activeEventFixture, previewFixture);

    cy.get('[data-cy="home-event-name"]')
      .should("contain", "Stinkfest 26")
      .and("contain", "2026");
    cy.get('[data-cy="home-watched-count"]').should("have.text", "3");
    cy.get('[data-cy="home-hours-watched"]').should("have.text", "6");
    cy.get('[data-cy="home-event-locked"]').should("not.exist");
    cy.get('[data-cy="home-what-to-watch"]').should(
      "have.attr",
      "href",
      "/movies/what-to-watch",
    );
    cy.get('[data-cy="home-add-movie"]').should(
      "have.attr",
      "href",
      "/users/me/watch-list/add-movie",
    );
    cy.get('[data-cy="home-your-watch-list"]').should(
      "have.attr",
      "href",
      "/users/me/watch-list",
    );
    cy.get('[data-cy="home-events"]').should("have.attr", "href", "/events");
    cy.get('[data-cy="home-event-detail"]').should(
      "have.attr",
      "href",
      "/events/stinkfest-26",
    );
    cy.get('[data-cy="home-readonly-note"]').should("not.exist");
    cy.get("@archive.all").should("have.length", 0);
    cy.get('iframe[title="Stinkfest Playlist"]').should("not.exist");
  });

  it("shows the preview contents and limit", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(activeEventFixture, previewFixture);
    cy.wait("@preview");

    cy.get('[data-cy="home-preview-movie"]').should("have.length", 3);
    cy.get('[data-cy="home-preview-movie"]')
      .eq(0)
      .should("contain", "Movie One");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(1)
      .should("contain", "Movie Two");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(2)
      .should("contain", "Movie Three");
    cy.get('[data-cy="home-preview-list"]').should("not.contain", "Movie Four");
    cy.get('[data-cy="home-preview-list"]').should(
      "not.contain",
      "Watched Movie",
    );
    cy.get('[data-cy="home-preview-contributors"]')
      .eq(0)
      .should("have.text", "2 interested");
    cy.get('[data-cy="home-preview-contributors"]')
      .eq(1)
      .should("have.text", "1 interested");
    cy.get('[data-cy="home-preview-contributors"]')
      .eq(2)
      .should("have.text", "1 interested");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(0)
      .find("img")
      .should("have.attr", "alt", "Movie One")
      .and("have.attr", "src")
      .and("include", "/m1.jpg");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(1)
      .find("img")
      .should("have.attr", "alt", "Movie Two")
      .and("have.attr", "src")
      .and("include", "/m2.jpg");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(2)
      .find("img")
      .should("have.attr", "alt", "Movie Three")
      .and("have.attr", "src")
      .and("include", "/m3.jpg");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(0)
      .find("p")
      .should("have.text", "2020 2 interested");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(1)
      .find("p")
      .should("have.text", "2021 1 interested");
    cy.get('[data-cy="home-preview-movie"]')
      .eq(2)
      .find("p")
      .should("have.text", "2022 1 interested");
    cy.get('[data-cy="home-preview-list"]').should("exist");
    cy.get('[data-cy="home-preview-empty"]').should("not.exist");
    cy.get('[data-cy="home-preview-link"]')
      .should("have.attr", "href", "/movies/what-to-watch")
      .and("contain", "Open What to Watch");
  });

  it("renders metadata without a release year and no leading space", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(activeEventFixture, {
      results: {
        bare: {
          movieId: "bare",
          users: [{ id: "u1" }],
          movie: {
            id: "bare",
            title: "Bare Movie",
            poster: null,
            releaseDate: null,
            _count: { movieViewing: 0 },
          },
        },
      },
    });

    cy.get('[data-cy="home-preview-movie"] p').should(
      "have.text",
      "1 interested",
    );
    cy.get('[data-cy="home-preview-year"]').should("not.exist");
    cy.get('[data-cy="home-preview-contributors"]').should(
      "have.text",
      "1 interested",
    );
  });

  it("shows the locked event indicator", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(
      {
        ...activeEventFixture,
        data: { ...activeEventFixture.data, isLocked: true },
      },
      previewFixture,
    );

    cy.get('[data-cy="home-event-locked"]').should("exist");
    cy.get('[data-cy="home-event-locked"] svg').should("exist");
  });

  it("shows the active-event loading state", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(
      { body: activeEventFixture, delay: 500 },
      previewFixture,
    );

    cy.get('[data-cy="home-loading"]').should("be.visible");
    cy.get('[data-cy="home-loading"]').should("not.exist");
    cy.get('[data-cy="home-event-name"]').should("contain", "Stinkfest 26");
    cy.get('[data-cy="home-hub"]').should("exist");
  });

  it("shows the preview loading state", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(activeEventFixture, {
      body: previewFixture,
      delay: 500,
    });

    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="home-preview-loading"]').should("be.visible");
    cy.get('[data-cy="home-preview-loading"]').should("not.exist");
    cy.get('[data-cy="home-preview-list"]').should("exist");
  });

  it("gates actions for a viewer using the session override", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    cy.intercept("GET", "**/api/auth/session*", {
      user: {
        id: "viewer-1",
        email: "viewer@example.com",
        emailVerified: true,
        role: "VIEWER",
        name: "Viewer",
      },
      expires: "2099-01-01T00:00:00.000Z",
    }).as("session");
    cy.window().then((win) => {
      Object.defineProperty(win.document, "visibilityState", {
        value: "visible",
        configurable: true,
      });
      win.document.dispatchEvent(new Event("visibilitychange"));
    });
    cy.wait("@session");
    navigateHomeFromEvents(activeEventFixture, previewFixture);

    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="home-what-to-watch"]').should("exist");
    cy.get('[data-cy="home-events"]').should("exist");
    cy.get('[data-cy="home-readonly-note"]')
      .should("exist")
      .and("contain", "can't add or vote");
    cy.get('[data-cy="home-add-movie"]').should("not.exist");
    cy.get('[data-cy="home-your-watch-list"]').should("not.exist");
  });

  it("gates actions for an unverified editor using the session override", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    cy.intercept("GET", "**/api/auth/session*", {
      user: {
        id: "unverified-1",
        email: "unverified@example.com",
        emailVerified: false,
        role: "EDITOR",
        name: "Unverified",
      },
      expires: "2099-01-01T00:00:00.000Z",
    }).as("session");
    cy.window().then((win) => {
      Object.defineProperty(win.document, "visibilityState", {
        value: "visible",
        configurable: true,
      });
      win.document.dispatchEvent(new Event("visibilitychange"));
    });
    cy.wait("@session");
    navigateHomeFromEvents(activeEventFixture, previewFixture);

    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="home-readonly-note"]').should("exist");
    cy.get('[data-cy="home-add-movie"]').should("not.exist");
    cy.get('[data-cy="home-your-watch-list"]').should("not.exist");
  });

  it("shows the no-active-event state without requesting the preview", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents({ data: null }, previewFixture);

    cy.get('[data-cy="home-no-active-event"]')
      .should("exist")
      .and("contain", "No active event yet");
    cy.get('[data-cy="home-no-active-events-link"]').should(
      "have.attr",
      "href",
      "/events",
    );
    cy.get('[data-cy="home-hub"]').should("not.exist");
    cy.get("@preview.all").should("have.length", 0);
  });

  it("shows an active-event error and retries", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    let failActiveEvent = true;
    const activeHandler: InterceptHandler = (req) => {
      if (failActiveEvent) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: activeEventFixture });
      }
    };
    navigateHomeFromEvents(activeHandler, previewFixture);
    cy.get('[data-cy="home-error"]')
      .should("exist")
      .and("contain", "Couldn't load the active event.")
      .then(() => {
        failActiveEvent = false;
      });
    cy.get('[data-cy="home-error-retry"]').click();
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="home-event-name"]').should("contain", "Stinkfest 26");
    cy.get('[data-cy="home-preview-list"]').should("exist");
  });

  it("shows a preview error and retries", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    let failPreview = true;
    const previewHandler: InterceptHandler = (req) => {
      if (failPreview) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: previewFixture });
      }
    };
    navigateHomeFromEvents(activeEventFixture, previewHandler);
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="home-preview-error"]')
      .should("exist")
      .and("contain", "Couldn't load What to Watch right now.")
      .then(() => {
        failPreview = false;
      });
    cy.get('[data-cy="home-preview-error-retry"]').click();
    cy.get('[data-cy="home-preview-list"]').should("exist");
    cy.get('[data-cy="home-preview-movie"]').should("have.length", 3);
  });

  it("shows the preview empty state for an empty list", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(activeEventFixture, { results: {} });

    cy.get('[data-cy="home-preview-empty"]').should("exist");
    cy.get('[data-cy="home-preview-movie"]').should("not.exist");
  });

  it("shows the preview empty state when every movie is watched", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    navigateHomeFromEvents(activeEventFixture, {
      results: { watched: previewFixture.results.watched },
    });

    cy.get('[data-cy="home-preview-empty"]').should("exist");
    cy.get('[data-cy="home-preview-list"]').should("not.exist");
    cy.get('[data-cy="home-preview"]').should("not.contain", "Watched Movie");
  });

  it("renders the editor home through client navigation without hydration warnings", function () {
    requireAdmin.call(this);
    signInAndOpenEvents();
    cy.window().then((win) => captureConsole(win));
    cy.on("uncaught:exception", (err) => {
      throw err;
    });
    navigateHomeFromEvents(activeEventFixture, previewFixture);
    cy.get('[data-cy="home-preview-list"]').should("exist");
    assertNoHydrationMessages();
  });

  it("hydrates a direct / load with a required active event without mismatch", function () {
    requireAdmin.call(this);
    cy.login(Cypress.env("admin_user"), Cypress.env("admin_password"));
    cy.viewport(1280, 800);
    cy.request("/api/events/active").its("body.data").should("not.be.null");
    cy.on("uncaught:exception", (err) => {
      throw err;
    });
    cy.visit("/", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get('[data-cy="public-landing"]').should("not.exist");
    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="public-footer"]').should("not.exist");
    cy.get('[data-cy="home-preview-loading"]').should("not.exist");
    cy.get(
      '[data-cy="home-preview-list"], [data-cy="home-preview-empty"]',
    ).should("exist");
    assertNoHydrationMessages();
  });
});
