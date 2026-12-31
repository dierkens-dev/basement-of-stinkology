/// <reference types="cypress" />

import {
  activeEventFixture,
  archiveEventsFixture,
  emptyMoviesFixture,
  eventDetailFixture,
  makeGate,
  moviesFixture,
  nullPosterMoviesFixture,
  nullPosterWatchListFixture,
  requireSessionToken,
  triggerVisibilityRefresh,
  unverifiedEditorSession,
  verifiedEditorSession,
  watchListFixture,
  type InterceptHandler,
} from "./member-page-fixtures";

function visitInstallWithEvents(
  eventsHandler: object | InterceptHandler,
  waitForArchive = true,
) {
  cy.viewport(1280, 800);
  cy.setSessionTokenCookie();
  cy.visit("/install");
  cy.intercept("GET", "/api/events/active*", {
    body: activeEventFixture,
  }).as("activeEvent");
  cy.intercept("GET", "/api/events", eventsHandler).as("events");
  cy.get('a[href="/events"]:visible').first().click();
  cy.location("pathname").should("eq", "/events");
  if (waitForArchive) {
    cy.wait("@events");
  }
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

function visitInstallForChildRoute() {
  cy.viewport(1280, 800);
  cy.setSessionTokenCookie();
  cy.visit("/install");
  cy.get("#__nuxt").should(($el) => {
    expect(($el[0] as unknown as { __vue_app__?: unknown }).__vue_app__).to
      .exist;
  });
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

describe("Events archive and detail states", () => {
  it("keeps playlist and Add Event link during archive loading and opens Add Event dialog", function () {
    requireSessionToken.call(this);
    const { gate, release } = makeGate();
    visitInstallWithEvents(
      (req) =>
        gate.then(() => {
          req.reply({ body: archiveEventsFixture });
        }),
      false,
    );

    cy.get('[data-cy="events-loading"]').should("be.visible");
    cy.get('[data-cy="events-playlist"]').should("exist");
    cy.get('a[href="/events/add-event"]:visible').should("be.visible");
    cy.then(() => release());
    cy.get('[data-cy="events-loading"]').should("not.exist");
    cy.get('[data-cy="events-list"]').should("exist");
    cy.get('a[href="/events/add-event"]:visible').first().click();
    cy.location("pathname").should("eq", "/events/add-event");
    cy.get("dialog h2").should("contain", "Add Event");
    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="events-loading"]').should("not.exist");
    cy.get('[data-cy="events-list"]').should("not.exist");
  });

  it("shows archive success cards and playlist and opens Add Event dialog", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });

    cy.get('[data-cy="events-list"]').should("exist");
    cy.get('a[href="/events/stinkfest-25"]').should("exist");
    cy.get('a[href="/events/missing-event"]').should("exist");
    cy.get('[data-cy="events-playlist"]').should("exist");
    cy.get('[data-cy="events-playlist"]')
      .prevAll()
      .should("contain", "Stinkfest 25");
    cy.get('[data-cy="events-error"]').should("not.exist");
    cy.get('[data-cy="events-empty"]').should("not.exist");
    cy.get('[data-cy="events-loading"]').should("not.exist");
    cy.get('a[href="/events/add-event"]:visible').should("be.visible");
    cy.get('a[href="/events/add-event"]:visible').first().click();
    cy.location("pathname").should("eq", "/events/add-event");
    cy.get("dialog h2").should("contain", "Add Event");
    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="events-playlist"]').should("not.exist");
    cy.get('[data-cy="events-list"]').should("not.exist");
  });

  it("keeps playlist and Add Event link during archive empty state and opens dialog", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: { data: [] } });

    cy.get('[data-cy="events-empty"]')
      .should("be.visible")
      .and("contain", "No events yet.");
    cy.get('[data-cy="events-list"]').should("not.exist");
    cy.get('[data-cy="events-playlist"]').should("exist");
    cy.get('a[href="/events/add-event"]:visible').should("be.visible");
    cy.get('a[href="/events/add-event"]:visible').first().click();
    cy.location("pathname").should("eq", "/events/add-event");
    cy.get("dialog h2").should("contain", "Add Event");
    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="events-empty"]').should("not.exist");
  });

  it("keeps playlist and Add Event link during archive error state and opens dialog", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({
      statusCode: 500,
      body: { statusCode: 500, statusMessage: "Internal Server Error" },
    });

    cy.get('[data-cy="events-error"]')
      .should("be.visible")
      .and("contain", "Couldn't load events right now.");
    cy.get('[data-cy="events-error-retry"]').should("exist");
    cy.get('[data-cy="events-list"]').should("not.exist");
    cy.get('[data-cy="events-playlist"]').should("exist");
    cy.get('a[href="/events/add-event"]:visible').should("be.visible");
    cy.get('a[href="/events/add-event"]:visible').first().click();
    cy.location("pathname").should("eq", "/events/add-event");
    cy.get("dialog h2").should("contain", "Add Event");
    cy.get('input[name="name"]').should("exist");
    cy.get('[data-cy="events-error"]').should("not.exist");
  });

  it("retries archive error successfully", function () {
    requireSessionToken.call(this);
    let failEvents = true;
    visitInstallWithEvents((req) => {
      if (failEvents) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: archiveEventsFixture });
      }
    });

    cy.get('[data-cy="events-error"]').should("be.visible");
    cy.then(() => {
      failEvents = false;
    });
    cy.get('[data-cy="events-error-retry"]').click();
    cy.get('[data-cy="events-list"]').should("exist");
    cy.get('[data-cy="events-list"] a[href="/events/stinkfest-25"]').should(
      "exist",
    );
    cy.get('[data-cy="events-error"]').should("not.exist");
    cy.get('[data-cy="events-playlist"]').should("exist");
  });

  it("shows event detail loading states and hides controls until event loads", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });
    const eventGate = makeGate();
    const moviesGate = makeGate();
    const watchListGate = makeGate();

    cy.intercept("GET", "/api/events/stinkfest-25", (req) =>
      eventGate.gate.then(() => {
        req.reply({ body: eventDetailFixture });
      }),
    ).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", (req) =>
      moviesGate.gate.then(() => {
        req.reply({ body: emptyMoviesFixture });
      }),
    ).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", (req) =>
      watchListGate.gate.then(() => {
        req.reply({ body: [] });
      }),
    ).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.get('[data-cy="event-loading"]').should("be.visible");
    cy.get('a[href="/events/stinkfest-25/log-movie"]').should("not.exist");
    cy.get('[data-cy="event-not-found"]').should("not.exist");
    cy.get('[data-cy="event-error"]').should("not.exist");
    cy.get('[data-cy="event-movies-error"]').should("not.exist");
    cy.get('[data-cy="event-watch-list-error"]').should("not.exist");

    cy.then(() => eventGate.release());
    cy.get('[data-cy="event-loading"]').should("not.exist");
    cy.get("h1").should("contain", "Stinkfest 25");
    cy.get('a[href="/events/stinkfest-25/log-movie"]').should("be.visible");
    cy.get('[data-cy="event-movies-loading"]').should("be.visible");
    cy.get('[data-cy="event-watch-list-loading"]').should("be.visible");

    cy.then(() => {
      moviesGate.release();
      watchListGate.release();
    });
    cy.get('[data-cy="event-movies-loading"]').should("not.exist");
    cy.get('[data-cy="event-watch-list-loading"]').should("not.exist");
    cy.contains("No movies watched yet").should("exist");
    cy.contains("No movies in your watch list").should("exist");
  });

  it("shows not found for a null event response", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/missing-event", {
      body: { data: null },
    }).as("event");
    cy.intercept("GET", "/api/events/missing-event/movies", {
      body: { data: null },
    }).as("movies");
    cy.intercept("GET", "/api/events/missing-event/watch-list", {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Event not found" },
    }).as("watchList");
    cy.get('a[href="/events/missing-event"]').click();

    cy.get('[data-cy="event-not-found"]')
      .should("be.visible")
      .and("contain", "Event not found");
    cy.get('[data-cy="event-not-found-back"]').should(
      "have.attr",
      "href",
      "/events",
    );
    cy.get('a[href="/events/missing-event/log-movie"]').should("not.exist");
    cy.get('[data-cy="event-error"]').should("not.exist");
    cy.get('[data-cy="event-movies-error"]').should("not.exist");
    cy.get('[data-cy="event-watch-list-error"]').should("not.exist");
  });

  it("shows not found for a 404 event response", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/missing-event", {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Not Found" },
    }).as("event");
    cy.intercept("GET", "/api/events/missing-event/movies", {
      body: { data: null },
    }).as("movies");
    cy.intercept("GET", "/api/events/missing-event/watch-list", {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Event not found" },
    }).as("watchList");
    cy.get('a[href="/events/missing-event"]').click();

    cy.get('[data-cy="event-not-found"]')
      .should("be.visible")
      .and("contain", "Event not found");
    cy.get('[data-cy="event-not-found-back"]').should(
      "have.attr",
      "href",
      "/events",
    );
    cy.get('[data-cy="event-error"]').should("not.exist");
    cy.get('[data-cy="event-movies-error"]').should("not.exist");
    cy.get('[data-cy="event-watch-list-error"]').should("not.exist");
  });

  it("shows event error, hides controls, and retries all reads", function () {
    requireSessionToken.call(this);
    let failEvent = true;
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/stinkfest-25", (req) => {
      if (failEvent) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: eventDetailFixture });
      }
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: [],
    }).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.get('[data-cy="event-error"]')
      .should("be.visible")
      .and("contain", "Couldn't load this event.");
    cy.get('a[href="/events/stinkfest-25/log-movie"]').should("not.exist");
    cy.get("h1").should("not.exist");
    cy.get('[data-cy="event-error-retry"]').should("exist");
    cy.get("@event.all").should("have.length", 2);
    cy.get("@movies.all").should("have.length", 1);
    cy.get("@watchList.all").should("have.length", 1);
    cy.then(() => {
      failEvent = false;
    });
    cy.get('[data-cy="event-error-retry"]').click();
    cy.get("h1").should("contain", "Stinkfest 25");
    cy.get('a[href="/events/stinkfest-25/log-movie"]').should("be.visible");
    cy.get('[data-cy="event-error"]').should("not.exist");
    cy.get("@event.all").should("have.length", 3);
    cy.get("@movies.all").should("have.length", 2);
    cy.get("@watchList.all").should("have.length", 2);
  });

  it("shows isolated Movies Watched error and retries", function () {
    requireSessionToken.call(this);
    let failMovies = true;
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", (req) => {
      if (failMovies) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: emptyMoviesFixture });
      }
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: [],
    }).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.get('[data-cy="event-movies-error"]')
      .should("be.visible")
      .and("contain", "Couldn't load watched movies.");
    cy.get('[data-cy="event-movies-error-retry"]').should("exist");
    cy.contains("No movies in your watch list").should("exist");
    cy.get("h1").should("contain", "Stinkfest 25");
    cy.get('[data-cy="event-watch-list-error"]').should("not.exist");
    cy.then(() => {
      failMovies = false;
    });
    cy.get('[data-cy="event-movies-error-retry"]').click();
    cy.get('[data-cy="event-movies-error"]').should("not.exist");
    cy.contains("No movies watched yet").should("exist");
    cy.contains("No movies in your watch list").should("exist");
  });

  it("shows isolated Your Watch List error and retries", function () {
    requireSessionToken.call(this);
    let failWatchList = true;
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", (req) => {
      if (failWatchList) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: [] });
      }
    }).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.get('[data-cy="event-watch-list-error"]')
      .should("be.visible")
      .and("contain", "Couldn't load the watch list.");
    cy.get('[data-cy="event-watch-list-error-retry"]').should("exist");
    cy.contains("No movies watched yet").should("exist");
    cy.get("h1").should("contain", "Stinkfest 25");
    cy.get('[data-cy="event-movies-error"]').should("not.exist");
    cy.then(() => {
      failWatchList = false;
    });
    cy.get('[data-cy="event-watch-list-error-retry"]').click();
    cy.get('[data-cy="event-watch-list-error"]').should("not.exist");
    cy.contains("No movies in your watch list").should("exist");
    cy.contains("No movies watched yet").should("exist");
  });

  it("renders child modal while parent event detail is loading", function () {
    requireSessionToken.call(this);
    visitInstallForChildRoute();
    const { gate, release } = makeGate();

    cy.intercept("GET", "/api/events/stinkfest-25", (req) =>
      gate.then(() => {
        req.reply({ body: eventDetailFixture });
      }),
    ).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: [],
    }).as("watchList");
    pushClientRoute("/events/stinkfest-25/log-movie");

    cy.get('[data-cy="event-loading"]').should("be.visible");
    cy.get("dialog").should("exist");
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.then(() => release());
    cy.get('[data-cy="event-loading"]').should("not.exist");
    cy.get("dialog").should("exist");
  });

  it("renders child modal while parent event detail errors", function () {
    requireSessionToken.call(this);
    visitInstallForChildRoute();

    cy.intercept("GET", "/api/events/stinkfest-25", {
      statusCode: 500,
      body: { statusCode: 500, statusMessage: "Internal Server Error" },
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: [],
    }).as("watchList");
    pushClientRoute("/events/stinkfest-25/log-movie");

    cy.get('[data-cy="event-error"]').should("be.visible");
    cy.get("dialog").should("exist");
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
  });

  it("renders child modal when parent event detail is not found", function () {
    requireSessionToken.call(this);
    visitInstallForChildRoute();

    cy.intercept("GET", "/api/events/stinkfest-25", {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Not Found" },
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: { data: null },
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      statusCode: 404,
      body: { statusCode: 404, statusMessage: "Event not found" },
    }).as("watchList");
    pushClientRoute("/events/stinkfest-25/log-movie");

    cy.get('[data-cy="event-not-found"]').should("be.visible");
    cy.get("dialog").should("exist");
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
  });

  it("refreshes layout active event after an unverified editor verifies in place", function () {
    requireSessionToken.call(this);
    let activeRequests = 0;
    cy.intercept("GET", "/api/events/active*", (req) => {
      activeRequests += 1;
      if (activeRequests === 1) {
        req.reply({
          statusCode: 400,
          body: { statusCode: 400, statusMessage: "Unauthorized" },
        });
      } else {
        req.reply({ body: activeEventFixture });
      }
    }).as("activeEvent");
    visitInstallWithSession(unverifiedEditorSession);
    cy.wait("@activeEvent");
    cy.contains("summary", "Watch Lists").should("not.exist");

    cy.intercept("GET", "**/api/auth/session*", {
      body: verifiedEditorSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");
    cy.wait("@activeEvent");

    cy.get("@activeEvent.all").should("have.length", 2);
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Stinkfest 25").should("be.visible");

    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {}, hasActiveEvent: true },
    }).as("preview");
    pushClientRoute("/");
    cy.wait("@preview");
    cy.get('[data-cy="home-hub"]').should("be.visible");
    cy.get('[data-cy="home-error"]').should("not.exist");
  });

  it("reveals Add Event after an unverified editor refreshes to verified", function () {
    requireSessionToken.call(this);
    visitInstallWithSession(unverifiedEditorSession);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/events", { body: archiveEventsFixture }).as(
      "events",
    );
    pushClientRoute("/events");
    cy.wait("@events");

    cy.get('a[href="/events/add-event"]:visible').should("not.exist");

    cy.intercept("GET", "**/api/auth/session*", {
      body: verifiedEditorSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");

    cy.get('a[href="/events/add-event"]:visible').should("be.visible");
  });

  it("reveals event editor controls after an unverified editor refreshes to verified", function () {
    requireSessionToken.call(this);
    visitInstallWithSession(unverifiedEditorSession);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("eventDetail");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: emptyMoviesFixture,
    }).as("eventMovies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: watchListFixture,
    }).as("eventWatchList");
    pushClientRoute("/events/stinkfest-25");
    cy.wait("@eventDetail");

    cy.get('a[href="/events/stinkfest-25/log-movie"]:visible').should(
      "not.exist",
    );

    cy.intercept("GET", "**/api/auth/session*", {
      body: verifiedEditorSession,
    }).as("verifiedSession");
    triggerVisibilityRefresh();
    cy.wait("@verifiedSession");

    cy.get('a[href="/events/stinkfest-25/log-movie"]:visible').should(
      "be.visible",
    );
  });

  it("renders populated Movies Watched and Your Watch List cards", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: moviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: watchListFixture,
    }).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.contains("Edit The Matrix.").should("exist");
    cy.contains("Remove The Matrix.").should("exist");
    cy.get("img").then(($images) => {
      const sources = Array.from(
        $images,
        (element) => element.getAttribute("src") ?? "",
      );
      expect(sources.some((src) => src.includes("/m.jpg"))).to.equal(true);
      expect(sources.some((src) => src.includes("/p.jpg"))).to.equal(true);
    });
    cy.contains("No movies watched yet").should("not.exist");
    cy.contains("No movies in your watch list").should("not.exist");
  });

  it("renders MovieCard null-poster entries without broken images", function () {
    requireSessionToken.call(this);
    visitInstallWithEvents({ body: archiveEventsFixture });
    cy.intercept("GET", "/api/events/stinkfest-25", {
      body: eventDetailFixture,
    }).as("event");
    cy.intercept("GET", "/api/events/stinkfest-25/movies", {
      body: nullPosterMoviesFixture,
    }).as("movies");
    cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
      body: nullPosterWatchListFixture,
    }).as("watchList");
    cy.get('a[href="/events/stinkfest-25"]').click();

    cy.contains("No Poster Movie").should("exist");
    cy.get(
      'img[src*="undefined"], img[src*="null"], img[src="/null"], img[src="/undefined"]',
    ).should("not.exist");
  });
});
