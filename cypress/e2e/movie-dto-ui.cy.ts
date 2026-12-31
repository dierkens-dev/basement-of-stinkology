/// <reference types="cypress" />

import {
  activeEventFixture,
  emptyMoviesFixture,
  eventDetailFixture,
  makeGate,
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

const longSearchMovie = {
  tmdbId: 347,
  title: "Star Wars: Episode IV - A New Hope Long Search Result Title",
  poster: "https://image.tmdb.org/t/p/w185/m.jpg",
  overview:
    "A long overview sentence that repeats to force clamping across lines. " +
    "Supercalifragilisticexpialidocious".repeat(4),
  releaseDate: "1977-05-25",
};

const layoutViewports = [
  [320, 568],
  [375, 812],
  [768, 1024],
  [1280, 800],
] as const;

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

function visitAdminArea(width = 1280, height = 800) {
  cy.viewport(width, height);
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

function assertSearchLayout(prefix: "add-movie" | "log-movie") {
  cy.get("dialog .modal-box").should(($box) => {
    const box = $box[0] as HTMLElement;
    const boxRect = box.getBoundingClientRect();
    const win = box.ownerDocument.defaultView;
    expect(win, "window").to.exist;

    expect(box.scrollWidth, "modal box scrollWidth").to.be.at.most(
      box.clientWidth + 1,
    );

    const list = box.querySelector(
      `[data-cy="${prefix}-results"]`,
    ) as HTMLElement | null;
    expect(list, "results list").to.exist;
    if (!list) return;

    expect(list.scrollWidth, "results scrollWidth").to.be.at.most(
      list.clientWidth + 1,
    );
    const listRect = list.getBoundingClientRect();
    expect(listRect.left).to.be.at.least(boxRect.left - 1);
    expect(listRect.right).to.be.at.most(boxRect.right + 1);

    const rows = Array.from(
      box.querySelectorAll(`[data-cy="${prefix}-result"]`),
    ) as HTMLElement[];
    expect(rows.length, "result rows").to.be.greaterThan(0);

    rows.forEach((row) => {
      const li = row.closest("li") as HTMLElement | null;
      expect(li, "result li").to.exist;
      if (li) {
        expect(li.scrollWidth, "li scrollWidth").to.be.at.most(
          li.clientWidth + 1,
        );
        const liRect = li.getBoundingClientRect();
        expect(liRect.left).to.be.at.least(boxRect.left - 1);
        expect(liRect.right).to.be.at.most(boxRect.right + 1);
      }

      expect(row.scrollWidth, "row scrollWidth").to.be.at.most(
        row.clientWidth + 1,
      );
      const rowRect = row.getBoundingClientRect();
      expect(rowRect.left).to.be.at.least(boxRect.left - 1);
      expect(rowRect.right).to.be.at.most(boxRect.right + 1);

      const title = row.querySelector(
        `[data-cy="${prefix}-result-title"]`,
      ) as HTMLElement | null;
      expect(title, "result title").to.exist;
      if (title) {
        expect(title.textContent?.trim()).to.not.eq("");
        const titleRect = title.getBoundingClientRect();
        expect(titleRect.width).to.be.greaterThan(0);
        expect(titleRect.height).to.be.greaterThan(0);
        expect(titleRect.left).to.be.at.least(rowRect.left - 1);
        expect(titleRect.right).to.be.at.most(rowRect.right + 1);
      }

      const overview = row.querySelector(
        `[data-cy="${prefix}-result-overview"]`,
      ) as HTMLElement | null;
      expect(overview, "result overview").to.exist;
      if (overview) {
        const overviewRect = overview.getBoundingClientRect();
        expect(overviewRect.width).to.be.greaterThan(0);
        expect(overviewRect.height).to.be.greaterThan(0);
        expect(overviewRect.left).to.be.at.least(rowRect.left - 1);
        expect(overviewRect.right).to.be.at.most(rowRect.right + 1);
      }

      const year = row.querySelector(
        `[data-cy="${prefix}-result-year"]`,
      ) as HTMLElement | null;
      expect(year, "result year").to.exist;
      if (year) {
        const yearRect = year.getBoundingClientRect();
        expect(yearRect.width).to.be.greaterThan(0);
        expect(yearRect.height).to.be.greaterThan(0);
        expect(yearRect.left).to.be.at.least(rowRect.left - 1);
        expect(yearRect.right).to.be.at.most(rowRect.right + 1);
        expect(yearRect.left).to.be.at.least(boxRect.left - 1);
        expect(yearRect.right).to.be.at.most(boxRect.right + 1);
      }
    });

    const longRow = rows.find((row) =>
      row.textContent?.includes(longSearchMovie.title),
    );
    expect(longRow, "long movie row").to.exist;
    if (!longRow || !win) return;

    const longOverview = longRow.querySelector(
      `[data-cy="${prefix}-result-overview"]`,
    ) as HTMLElement | null;
    const longYear = longRow.querySelector(
      `[data-cy="${prefix}-result-year"]`,
    ) as HTMLElement | null;
    expect(longOverview, "long overview").to.exist;
    expect(longYear, "long year").to.exist;
    expect(longYear?.textContent).to.match(/1977/);

    if (longOverview) {
      const style = win.getComputedStyle(longOverview);
      const styled = style as CSSStyleDeclaration & {
        webkitLineClamp?: string;
        lineClamp?: string;
      };
      const clamp = styled.webkitLineClamp || styled.lineClamp;
      expect(String(clamp).trim()).to.eq("2");
      const lineHeight = Number.parseFloat(style.lineHeight);
      expect(lineHeight).to.be.greaterThan(0);
      const height = longOverview.getBoundingClientRect().height;
      expect(height).to.be.at.least(lineHeight - 1);
      expect(height).to.be.at.most(lineHeight * 2 + 2);
    }
  });
}

function openLogMovieModal() {
  cy.intercept("GET", "/api/events/stinkfest-25", {
    body: eventDetailFixture,
  }).as("event");
  cy.intercept("GET", "/api/events/stinkfest-25/movies", {
    body: emptyMoviesFixture,
  }).as("movies");
  cy.intercept("GET", "/api/events/stinkfest-25/watch-list", {
    body: [],
  }).as("watchList");
  pushClientRoute("/events/stinkfest-25/log-movie");
}

describe("Movie DTO UI states", () => {
  for (const [width, height] of layoutViewports) {
    it(`fits Add Movie search results inside the modal at ${width}x${height}`, () => {
      visitAdminArea(width, height);
      cy.intercept("GET", "/api/movies/search*", {
        body: { results: [matrixMovie, longSearchMovie] },
      }).as("search");
      pushClientRoute("/users/me/watch-list/add-movie");

      cy.get("input[name=search]").type("star");
      cy.get('[data-cy="add-movie-results"]')
        .should("be.visible")
        .and("contain", longSearchMovie.title);
      assertSearchLayout("add-movie");

      cy.contains('[data-cy="add-movie-result"]', longSearchMovie.title).click();
      cy.get('[data-cy="add-movie-selected"]')
        .should("be.visible")
        .and("contain", longSearchMovie.title);
      assertSearchLayout("add-movie");
    });
  }

  for (const [width, height] of layoutViewports) {
    it(`fits Log Movie search results inside the modal at ${width}x${height}`, () => {
      visitAdminArea(width, height);
      openLogMovieModal();
      cy.intercept("GET", "/api/movies/search*", {
        body: { results: [matrixMovie, longSearchMovie] },
      }).as("search");

      cy.get("input[name=search]").type("star");
      cy.get('[data-cy="log-movie-results"]')
        .should("be.visible")
        .and("contain", longSearchMovie.title);
      assertSearchLayout("log-movie");

      cy.contains('[data-cy="log-movie-result"]', longSearchMovie.title).click();
      cy.get('[data-cy="log-movie-selected"]')
        .should("be.visible")
        .and("contain", longSearchMovie.title);
      assertSearchLayout("log-movie");
    });
  }

  it("keeps Add Movie idle for empty and whitespace input and sends no request on client navigation", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/users/me/watch-list", { body: [] }).as(
      "watchList",
    );
    cy.intercept("GET", "/api/movies/search*").as("searchRequest");
    pushClientRoute("/users/me/watch-list");
    cy.get('a[href="/users/me/watch-list/add-movie"]:visible').first().click();

    cy.get('[data-cy="add-movie-idle"]')
      .should("be.visible")
      .and("contain", "Search by title to add a movie.");
    cy.get('input[name=search]').type("   ");
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
    cy.get('[data-cy="add-movie-loading"]').should("not.exist");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
  });

  it("shows Add Movie loading, results, no-results, and clear-to-idle", () => {
    visitAdminArea();
    const { gate, release } = makeGate();
    cy.intercept("GET", "/api/movies/search*", (req) => {
      const search = String(req.query.search ?? "");
      if (search === "matrix") {
        return gate.then(() => {
          req.reply({ body: { results: [matrixMovie] } });
        });
      }
      req.reply({ body: { results: [] } });
    }).as("searchRequest");
    pushClientRoute("/users/me/watch-list/add-movie");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-loading"]').should("be.visible");
    cy.then(() => release());
    cy.get('[data-cy="add-movie-loading"]').should("not.exist");
    cy.get('[data-cy="add-movie-results"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.get('[data-cy="add-movie-idle"]').should("not.exist");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.get('[data-cy="add-movie-no-results"]').should("not.exist");

    let requestCountAfterResults = 0;
    cy.get("@searchRequest.all").then((requests) => {
      requestCountAfterResults = requests.length;
    });
    cy.get('input[name=search]').clear();
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
    cy.get("@searchRequest.all").its("length").should((count) => {
      expect(count).to.equal(requestCountAfterResults);
    });

    cy.get('input[name=search]').type("zzzzzz");
    cy.get('[data-cy="add-movie-no-results"]')
      .should("be.visible")
      .and("contain", "No movies found for that title. Try another title.");
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
  });

  it("shows Add Movie search error, retries, and clears after error", () => {
    visitAdminArea();
    let failSearch = true;
    cy.intercept("GET", "/api/movies/search*", (req) => {
      const search = String(req.query.search ?? "");
      if (search === "matrix" && failSearch) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else if (search === "matrix") {
        req.reply({ body: { results: [matrixMovie] } });
      } else {
        req.reply({ body: { results: [] } });
      }
    }).as("searchRequest");
    pushClientRoute("/users/me/watch-list/add-movie");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-error"]')
      .should("be.visible")
      .and("contain", "Couldn't search movies right now.");
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
    cy.then(() => {
      failSearch = false;
    });
    cy.get('[data-cy="add-movie-retry"]').click();
    cy.get('[data-cy="add-movie-results"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");

    let requestCountAfterRetry = 0;
    cy.get("@searchRequest.all").then((requests) => {
      requestCountAfterRetry = requests.length;
    });
    cy.get('input[name=search]').clear();
    cy.get('[data-cy="add-movie-idle"]').should("be.visible");
    cy.get('[data-cy="add-movie-error"]').should("not.exist");
    cy.get('[data-cy="add-movie-results"]').should("not.exist");
    cy.get('[data-cy="add-movie-loading"]').should("not.exist");
    cy.get('[data-cy="add-movie-no-results"]').should("not.exist");
    cy.get("@searchRequest.all").its("length").should((count) => {
      expect(count).to.equal(requestCountAfterRetry);
    });
  });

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
    cy.get('[data-cy="add-movie-selected"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.intercept("POST", "/api/users/me/watch-list", (req) => {
      expect(req.body).to.deep.equal({ moviedbId: 1 });
      req.reply({
        statusCode: 502,
        body: { statusCode: 502, statusMessage: "Movie data unavailable" },
      });
    }).as("addMovie");
    cy.contains("button", "Add Movie").click();
    cy.wait("@addMovie");
    cy.get('[data-cy="add-movie-submit-error"]')
      .should("be.visible")
      .and("contain", "Couldn't add this movie. Try again.");
    cy.get("dialog").should("exist");
    cy.contains("button", "Add Movie").should("not.be.disabled");
  });

  it("sends the Add Movie success POST body without asserting the post-reload hash", () => {
    visitAdminArea();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("search");
    pushClientRoute("/users/me/watch-list/add-movie");

    cy.get("input[name=search]").type("matrix");
    cy.get('[data-cy="add-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.get('[data-cy="add-movie-selected"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.intercept("POST", "/api/users/me/watch-list", (req) => {
      expect(req.body).to.deep.equal({ moviedbId: 1 });
      req.reply({
        body: { result: { movie: { id: "movie-uuid-1" } } },
      });
    }).as("addMovie");
    cy.contains("button", "Add Movie").click();
    cy.wait("@addMovie");
  });

  it("renders Log Movie search results and selection with the app DTO", () => {
    visitAdminArea();
    openLogMovieModal();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie, noPosterMovie] },
    }).as("search");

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

  it("covers Log Movie idle, whitespace, loading, trimmed query, no-results, and clear", () => {
    visitAdminArea();
    openLogMovieModal();
    const { gate, release } = makeGate();
    const requestedSearches: string[] = [];
    cy.intercept("GET", "/api/movies/search*", (req) => {
      const search = String(req.query.search ?? "");
      requestedSearches.push(search);
      if (search === "matrix") {
        return gate.then(() => {
          req.reply({ body: { results: [matrixMovie] } });
        });
      }
      req.reply({ body: { results: [] } });
    }).as("searchRequest");

    cy.get('input[name="search"]').type("   ");
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get("@searchRequest.all").should("have.length", 0);

    cy.get('input[name="search"]').clear().type(" matrix ");
    cy.get('[data-cy="log-movie-loading"]').should("be.visible");
    cy.then(() => release());
    cy.get('[data-cy="log-movie-loading"]').should("not.exist");
    cy.get('[data-cy="log-movie-results"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.then(() => {
      expect(requestedSearches.length).to.be.greaterThan(0);
      requestedSearches.forEach((value) => {
        expect(value).to.equal(value.trim());
      });
      expect(requestedSearches[requestedSearches.length - 1]).to.equal(
        "matrix",
      );
    });

    let requestCountAfterResults = 0;
    cy.get("@searchRequest.all").then((requests) => {
      requestCountAfterResults = requests.length;
    });
    cy.get('input[name="search"]').clear();
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
    cy.get("@searchRequest.all").its("length").should((count) => {
      expect(count).to.equal(requestCountAfterResults);
    });

    cy.get('input[name="search"]').type("zzzzzz");
    cy.get('[data-cy="log-movie-no-results"]')
      .should("be.visible")
      .and("contain", "No movies found for that title. Try another title.");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
  });

  it("covers Log Movie search error, retry, and clear after error", () => {
    visitAdminArea();
    openLogMovieModal();
    let failSearch = true;
    cy.intercept("GET", "/api/movies/search*", (req) => {
      const search = String(req.query.search ?? "");
      if (search === "matrix" && failSearch) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else if (search === "matrix") {
        req.reply({ body: { results: [matrixMovie] } });
      } else {
        req.reply({ body: { results: [] } });
      }
    }).as("searchRequest");

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-error"]')
      .should("be.visible")
      .and("contain", "Couldn't search movies right now.");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
    cy.then(() => {
      failSearch = false;
    });
    cy.get('[data-cy="log-movie-retry"]').click();
    cy.get('[data-cy="log-movie-results"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");

    let requestCountAfterRetry = 0;
    cy.get("@searchRequest.all").then((requests) => {
      requestCountAfterRetry = requests.length;
    });
    cy.get('input[name="search"]').clear();
    cy.get('[data-cy="log-movie-idle"]').should("be.visible");
    cy.get('[data-cy="log-movie-error"]').should("not.exist");
    cy.get('[data-cy="log-movie-results"]').should("not.exist");
    cy.get('[data-cy="log-movie-loading"]').should("not.exist");
    cy.get('[data-cy="log-movie-no-results"]').should("not.exist");
    cy.get("@searchRequest.all").its("length").should((count) => {
      expect(count).to.equal(requestCountAfterRetry);
    });
  });

  it("keeps Log Movie selection and failed log submit alert in the modal", () => {
    visitAdminArea();
    openLogMovieModal();
    cy.intercept("GET", "/api/movies/search*", {
      body: { results: [matrixMovie] },
    }).as("search");

    cy.get('input[name="search"]').type("matrix");
    cy.get('[data-cy="log-movie-results"] button')
      .contains("The Matrix")
      .click();
    cy.get('[data-cy="log-movie-selected"]')
      .should("be.visible")
      .and("contain", "The Matrix");
    cy.intercept("POST", "/api/movies/log", {
      statusCode: 500,
      body: { statusCode: 500, statusMessage: "Internal Server Error" },
    }).as("logMovie");
    cy.contains("button", "Log Movie").click();
    cy.wait("@logMovie");
    cy.get('[data-cy="log-movie-submit-error"]')
      .should("be.visible")
      .and("contain", "Couldn't log this movie. Try again.");
    cy.location("pathname").should("eq", "/events/stinkfest-25/log-movie");
    cy.contains("button", "Log Movie").should("not.be.disabled");
    cy.get("dialog").should("exist");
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
