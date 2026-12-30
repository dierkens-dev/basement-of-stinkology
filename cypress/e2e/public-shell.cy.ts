/// <reference types="cypress" />

type CapturedWindow = Window & {
  console: Console;
  __consoleMessages?: string[];
};

type BrowserWindow = Window & {
  matchMedia: (query: string) => MediaQueryList;
};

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

function assertNoHydrationOrConsoleErrors() {
  cy.window().then((win) => {
    const messages = (win as CapturedWindow).__consoleMessages ?? [];
    expect(messages.join("\n")).not.to.match(/hydration/i);
    expect(
      messages.filter((message) => message.startsWith("error:")),
    ).to.deep.eq([]);
  });
}

function makeMatchMediaResult(query: string, matches: boolean) {
  return {
    matches,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  } as MediaQueryList;
}

function stubStandalone(win: Window) {
  const browserWindow = win as unknown as BrowserWindow;
  const originalMatchMedia = browserWindow.matchMedia?.bind(win);
  browserWindow.matchMedia = ((query: string) => {
    if (query === "(display-mode: standalone)") {
      return makeMatchMediaResult(query, true);
    }
    if (originalMatchMedia) {
      return originalMatchMedia(query);
    }
    return makeMatchMediaResult(query, false);
  }) as typeof win.matchMedia;
}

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

function waitForInstallPageMounted() {
  cy.get('[data-cy="install-device-desktop"][data-matched="true"]').should(
    "exist",
  );
}

function assertUniqueHrefs(selector: string, expected: string[]) {
  cy.get(selector).then(($links) => {
    const hrefs = Array.from(
      $links,
      (element) => element.getAttribute("href") ?? "",
    );
    expect(Array.from(new Set(hrefs)).sort()).to.deep.eq(expected);
  });
}

function assertNoForbiddenShellLinks() {
  cy.get(
    '[data-cy="public-header"] a[href="/users/me/profile"], [data-cy="public-header"] a[href="/admin/users"], [data-cy="public-header"] a[href^="/api/auth"], [data-cy="public-footer"] a[href="/users/me/profile"], [data-cy="public-footer"] a[href="/admin/users"], [data-cy="public-footer"] a[href^="/api/auth"]',
  ).should("not.exist");
}

const publicShellRoutes = [
  {
    path: "/sign-in",
    assertContent: () => {
      cy.get("h1.card-title").should("contain", "Sign In");
      cy.get('input[name="email"]').should("exist");
      cy.get('input[name="password"]').should("exist");
      cy.get('[data-cy="invite-only-note"]')
        .should("be.visible")
        .and(
          "contain",
          "Accounts are invite-only. Ask a group admin for an invitation.",
        );
      cy.get('a[href="/sign-up"]').should("not.exist");
      cy.get('a[href="/password-reset"]').should("exist");
    },
  },
  {
    path: "/sign-up",
    assertContent: () => {
      cy.get("h1.card-title").should("contain", "Invite Only");
      cy.contains(
        "Basement of Stinkology is a private group. Ask a group admin for an invitation.",
      ).should("be.visible");
      cy.get('[data-cy="sign-up-sign-in-link"]')
        .should("be.visible")
        .and("have.attr", "href", "/sign-in");
      cy.get("form").should("not.exist");
      cy.get('input[name="email"]').should("not.exist");
      cy.get('input[name="password"]').should("not.exist");
    },
  },
  {
    path: "/password-reset",
    assertContent: () => {
      cy.get("h1.card-title").should("contain", "Reset Password");
      cy.get('input[name="email"]').should("exist");
      cy.get('a[href="/sign-up"]').should("not.exist");
      cy.get('a[href="/sign-in"]').should("exist");
    },
  },
  {
    path: "/password-update",
    assertContent: () => {
      cy.get("h1.card-title").should("contain", "Update Password");
      cy.get('input[name="password"]').should("exist");
    },
  },
  {
    path: "/sign-in-with-email",
    assertContent: () => {
      cy.get("h1.card-title").should("contain", "Sign In");
      cy.get('input[name="email"]').should("exist");
      cy.get('a[href="/sign-up"]').should("not.exist");
      cy.get('a[href="/password-reset"]').should("exist");
    },
  },
  {
    path: "/email-verified",
    assertContent: () => {
      cy.get(".alert.alert-success").should("contain", "verified");
    },
  },
  {
    path: "/install",
    assertContent: () => {
      cy.get("h1").should(
        "contain",
        "Add Basement of Stinkology to your home screen",
      );
      cy.get('[data-cy="install-device-iphone"]').should("exist");
    },
  },
  {
    path: "/privacy",
    assertContent: () => {
      cy.get("article.prose h1").should("contain", "Privacy notice");
    },
  },
  {
    path: "/changelog",
    assertContent: () => {
      cy.get('[data-cy="changelog-page"]').should("be.visible");
      cy.get("article.prose h1").should("contain", "Release Notes");
    },
  },
];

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

const editorSession = {
  user: {
    id: "test-editor",
    email: "editor@example.com",
    name: "Editor",
    role: "EDITOR",
    emailVerified: true,
    avatar: null,
  },
};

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

function activeEventResponse(name: string) {
  return {
    data: {
      ...activeEventFixture.data,
      name,
    },
  };
}

function visitSignedInHome(session: Record<string, unknown> = editorSession) {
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
    body: session,
  }).as("session");
  triggerVisibilityRefresh();
  cy.wait("@session");
  cy.wait("@activeEvent");
  cy.get('[data-cy="home-hub"]').should("be.visible");
}

function assertSsrMobileMenuMarkup(body: string) {
  const doc = new DOMParser().parseFromString(body, "text/html");
  const details = doc.querySelector('[data-cy="public-mobile-menu"]');
  expect(details, "SSR mobile menu details").not.to.be.null;
  expect(details?.tagName).to.eq("DETAILS");
  expect(details?.classList.contains("group")).to.eq(true);
  const list = details?.querySelector("ul");
  expect(list, "SSR mobile menu list").not.to.be.null;
  expect(list?.classList.contains("hidden")).to.eq(true);
  expect(list?.classList.contains("group-open:block")).to.eq(true);
  const style = list?.getAttribute("style") ?? "";
  expect(style).not.to.match(/display\s*:\s*none/i);
}

describe("Signed-out public shell and landing", () => {
  it("shows public shell links, route content, exact links, and no auth-only links on every signed-out page", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");

    publicShellRoutes.forEach((route) => {
      cy.visit(route.path);
      cy.location("pathname").should("eq", route.path);
      route.assertContent();
      cy.get('[data-cy="public-header"]').should("be.visible");
      cy.get('[data-cy="public-footer"]').should("be.visible");
      cy.get('[data-cy="public-brand"]').should("have.attr", "href", "/");
      cy.get('[data-cy="public-sign-in"]').should(
        "have.attr",
        "href",
        "/sign-in",
      );
      cy.get('[data-cy="public-nav-sign-in-mobile"]').should(
        "have.attr",
        "href",
        "/sign-in",
      );
      cy.get('[data-cy="public-nav-privacy-desktop"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-nav-privacy-mobile"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-footer-privacy"]').should(
        "have.attr",
        "href",
        "/privacy",
      );
      cy.get('[data-cy="public-footer-home"]').should("have.attr", "href", "/");
      cy.get('[data-cy="public-nav-faq-desktop"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
      cy.get('[data-cy="public-nav-faq-mobile"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
      cy.get('[data-cy="public-footer-faq"]')
        .should("have.attr", "href", "/faq")
        .and("have.text", "FAQ");
      cy.get('[data-cy="public-footer-changelog"]')
        .should("have.attr", "href", "/changelog")
        .and("have.text", "Release notes");
      cy.get('[data-cy="nav-install-desktop"]').should(
        "have.attr",
        "href",
        "/install",
      );
      cy.get('[data-cy="nav-install-mobile"]').should(
        "have.attr",
        "href",
        "/install",
      );
      cy.get(
        '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], a[href="/events"], a[href="/movies/what-to-watch"]',
      ).should("not.exist");
      assertNoForbiddenShellLinks();
      assertUniqueHrefs(
        '[data-cy="public-header"] a, [data-cy="public-footer"] a',
        ["/", "/changelog", "/faq", "/install", "/privacy", "/sign-in"],
      );
      cy.get("@activeEvent.all").should("have.length", 0);
      cy.request({
        url: route.path,
        followRedirect: false,
        headers: { Accept: "text/html" },
      }).then((response) => {
        expect(response.status).to.eq(200);
        expect(response.body).to.contain('data-cy="public-header"');
        expect(response.body).to.contain('data-cy="public-footer"');
        expect(response.body).to.not.contain("api/events/active");
        expect(response.body).to.not.contain("Unauthenticated");
        assertSsrMobileMenuMarkup(response.body);
      });
    });
  });

  it("keeps privacy article content under the shared shell", () => {
    cy.visit("/privacy");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get("header").should("have.length", 1);
    cy.get("article.prose h1").should("contain", "Privacy notice");
    cy.get("article.prose")
      .should("contain", "Effective December 22, 2026")
      .and("contain", "Who is responsible")
      .and("contain", "cjdierkens@gmail.com");
  });

  it("shows the invite-required alert on sign-in", () => {
    cy.visit("/sign-in?error=InviteRequired");
    cy.contains(
      "This account hasn't been invited. Ask a group admin for an invitation.",
    ).should("be.visible");
    cy.get('input[name="email"]').should("exist");
    cy.get('input[name="password"]').should("exist");
    cy.get('a[href="/sign-up"]').should("not.exist");
  });

  it("keeps password-reset sent state invite-only", () => {
    cy.intercept("POST", "/api/auth/password-reset", {
      statusCode: 204,
      body: "",
    }).as("passwordReset");
    cy.visit("/password-reset");
    waitForHydration();
    cy.get('input[name="email"]').type("person@example.com");
    cy.get('button[type="submit"]').click();
    cy.wait("@passwordReset");
    cy.contains(
      "If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.",
    ).should("be.visible");
    cy.get('a[href="/sign-in"]').should("exist");
    cy.get('a[href="/sign-up"]').should("not.exist");
  });

  it("opens the mobile menu, supports native keyboard toggle, and closes on same-route/link click and route change", () => {
    cy.viewport(375, 812);
    cy.visit("/privacy");

    cy.get('[data-cy="public-mobile-menu"]').should(($el) => {
      expect($el[0].tagName).to.eq("DETAILS");
    });
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-menu"]').should("be.visible");
    cy.get('[data-cy="public-nav-privacy-desktop"]').should("not.be.visible");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-privacy-mobile"]').should("be.visible");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("be.visible");

    cy.get('[data-cy="public-nav-privacy-mobile"]').click();
    cy.location("pathname").should("eq", "/privacy");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("not.be.visible");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-nav-sign-in-mobile"]').click();
    cy.location("pathname").should("eq", "/sign-in");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-brand"]').click();
    cy.location("pathname").should("eq", "/");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-brand"]').click();
    cy.location("pathname").should("eq", "/");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");

    cy.window().then((win) => {
      const summary = win.document.querySelector(
        '[data-cy="public-nav-menu"]',
      ) as HTMLElement | null;
      expect(summary).not.to.be.null;
      summary?.focus();
      expect(win.document.activeElement).to.eq(summary);
    });
    cy.get('[data-cy="public-nav-menu"]').then(($summary) => {
      ($summary[0] as HTMLElement).click();
    });
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("be.visible");
    cy.get('[data-cy="public-nav-menu"]').then(($summary) => {
      ($summary[0] as HTMLElement).click();
    });
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("not.be.visible");

    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-faq-mobile"]').should("be.visible").click();
    cy.location("pathname").should("eq", "/faq");
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
  });

  it("keeps the native mobile menu usable without JavaScript or hydration", () => {
    cy.viewport(375, 812);
    cy.visit("/privacy");
    cy.request({ url: "/privacy", headers: { Accept: "text/html" } }).then(
      (response) => {
        const html = response.body.replace(/<script[\s\S]*?<\/script>/gi, "");
        cy.window().then((win) => {
          win.document.open();
          win.document.write(html);
          win.document.close();
        });
      },
    );
    cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("not.be.visible");
    cy.get('[data-cy="public-nav-menu"]').click();
    cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("be.visible");
    cy.visit("/privacy");
    cy.get('[data-cy="public-header"]').should("be.visible");
  });

  it("wraps signed-out 404 responses in the public shell", () => {
    cy.request({
      url: "/missing-public-shell-test",
      failOnStatusCode: false,
      headers: { Accept: "text/html" },
    }).then((response) => {
      expect(response.status).to.eq(404);
      expect(response.body).to.contain('data-cy="public-header"');
      expect(response.body).to.contain('data-cy="public-footer"');
      expect(response.body).to.contain('data-cy="public-footer-faq"');
      expect(response.body).to.contain('href="/faq"');
      expect(response.body).to.not.contain('data-cy="main-nav-drawer"');
      expect(response.body).to.not.contain("api/events/active");
      expect(response.body).to.not.contain("Unauthenticated");
    });

    cy.visit("/missing-public-shell-test", { failOnStatusCode: false });
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
  });

  it("hides public install links and landing install button in installed mode and shows desktop nav", () => {
    cy.viewport(1280, 800);
    cy.visit("/sign-in", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="nav-install-desktop"]').should("not.exist");
    cy.get('[data-cy="nav-install-mobile"]').should("not.exist");
    cy.get('[data-cy="sign-in-install-link"]').should("not.exist");
    cy.get('[data-cy="public-nav-privacy-desktop"]').should("be.visible");
    cy.get('[data-cy="public-nav-faq-desktop"]').should("be.visible");
    cy.get('[data-cy="public-footer-faq"]').should("have.attr", "href", "/faq");
    cy.get('[data-cy="public-nav-privacy-mobile"]').should("exist");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should("exist");
    cy.get('[data-cy="public-sign-in"]')
      .should("be.visible")
      .and("have.attr", "href", "/sign-in");
    cy.get('[data-cy="public-nav-sign-in-mobile"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
    assertUniqueHrefs(
      '[data-cy="public-header"] a, [data-cy="public-footer"] a',
      ["/", "/changelog", "/faq", "/privacy", "/sign-in"],
    );

    cy.visit("/", {
      onBeforeLoad(win) {
        stubStandalone(win);
      },
    });
    cy.get('[data-cy="public-landing"]').should("be.visible");
    cy.get('[data-cy="public-landing-install"]').should("not.exist");
    cy.get('[data-cy="public-landing-sign-in"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
    assertUniqueHrefs('[data-cy="public-landing"] a', ["/sign-in"]);

    cy.visit("/install");
    cy.get('[data-cy="public-nav-privacy-desktop"]').should("be.visible");
    cy.get('[data-cy="public-sign-in"]').should("be.visible");
    cy.get('[data-cy="nav-install-desktop"]').should("be.visible");
    cy.get('[data-cy="public-mobile-menu"]').should("not.be.visible");
    cy.get('[data-cy="public-nav-privacy-desktop"]').click();
    cy.location("pathname").should("eq", "/privacy");
    cy.get('[data-cy="public-sign-in"]').click();
    cy.location("pathname").should("eq", "/sign-in");
  });

  it("renders the approved landing copy and makes no active-event or preview requests signed out", () => {
    cy.intercept("GET", "/api/events/active*").as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*").as("preview");
    cy.visit("/");

    cy.location("pathname").should("eq", "/");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get('[data-cy="public-landing"]').should("be.visible");
    cy.get('[data-cy="public-landing-heading"]').should(($heading) => {
      expect($heading.text().trim()).to.eq(
        "A private movie club for our friends.",
      );
    });
    cy.get('[data-cy="public-landing-intro"]')
      .should(
        "contain",
        "Basement of Stinkology is where we add movies to the group watchlist",
      )
      .and("contain", "keep a log of what we've watched together.");
    cy.get('[data-cy="public-landing-sign-in"]').should(
      "have.attr",
      "href",
      "/sign-in",
    );
    cy.get('[data-cy="public-landing-install"]').should(
      "have.attr",
      "href",
      "/install",
    );
    assertUniqueHrefs('[data-cy="public-landing"] a', ["/install", "/sign-in"]);
    assertUniqueHrefs(
      '[data-cy="public-header"] a, [data-cy="public-footer"] a',
      ["/", "/changelog", "/faq", "/install", "/privacy", "/sign-in"],
    );

    cy.get('[data-cy="public-landing-step"]').should("have.length", 3);
    cy.get('[data-cy="public-landing-step"]')
      .eq(0)
      .should("contain", "Add picks")
      .and("contain", "Put movies you want to see on the group watchlist.");
    cy.get('[data-cy="public-landing-step"]')
      .eq(1)
      .should("contain", "See what's next")
      .and(
        "contain",
        "Check what everyone is interested in before movie night.",
      );
    cy.get('[data-cy="public-landing-step"]')
      .eq(2)
      .should("contain", "Keep the log")
      .and(
        "contain",
        "Record what we watched at each event so we remember over the years.",
      );

    cy.get(
      '[data-cy="home-hub"], [data-cy="home-loading"], [data-cy="home-no-active-event"], [data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"]',
    ).should("not.exist");
    cy.get('[data-cy="public-landing"] img').should("not.exist");
    cy.get('[data-cy="public-landing"]')
      .invoke("text")
      .should("not.match", /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
      .and("not.contain", "Stinkfest");
    cy.get(
      '[data-cy="public-landing"] a[href="/events"], [data-cy="public-landing"] a[href="/movies/what-to-watch"]',
    ).should("not.exist");
    cy.get("body")
      .invoke("text")
      .should(
        "not.match",
        /invite[\s-]?only|request an invite|ask for an invite/i,
      );

    cy.get("@activeEvent.all").should("have.length", 0);
    cy.get("@preview.all").should("have.length", 0);
    cy.request({
      url: "/",
      followRedirect: false,
      headers: { Accept: "text/html" },
    }).then((response) => {
      expect(response.status).to.eq(200);
      expect(response.body).to.contain('data-cy="public-landing"');
      expect(response.body).to.contain('data-cy="public-header"');
      expect(response.body).to.contain('data-cy="public-footer"');
      expect(response.body).to.not.contain("api/events/active");
      expect(response.body).to.not.contain("Unauthenticated");
      expect(response.body).to.not.contain('data-cy="main-nav-drawer"');
      expect(response.body).to.not.contain('data-cy="sign-out"');
      expect(response.body).to.not.contain('data-cy="sign-out-mobile"');
      assertSsrMobileMenuMarkup(response.body);
    });
  });

  it("navigates from the landing Sign in button to sign-in", () => {
    cy.visit("/");
    cy.get('[data-cy="public-landing-sign-in"]').click();
    cy.location("pathname").should("eq", "/sign-in");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get("input[name=email]").should("exist");
  });

  it("renders signed-out public pages without hydration warnings or console errors", () => {
    ["/", "/sign-in", "/install", "/privacy", "/changelog"].forEach((route) => {
      cy.visit(route, {
        onBeforeLoad(win) {
          captureConsole(win);
        },
      });
      cy.get('[data-cy="public-header"]').should("be.visible");
      if (route === "/") {
        cy.get('[data-cy="public-landing"]').should("be.visible");
      }
      waitForHydration();
      assertNoHydrationOrConsoleErrors();
    });
  });

  it("fetches the active event once on session acquisition, not on same-id refresh, and clears on sign-out without request", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.visit("/install");
    waitForInstallPageMounted();
    cy.get("@activeEvent.all").should("have.length", 0);

    let currentSession: Record<string, unknown> = editorSession;
    cy.intercept("GET", "/api/auth/session*", (req) => {
      req.reply({ statusCode: 200, body: currentSession });
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.wait("@activeEvent");
    cy.get("@activeEvent.all").should("have.length", 1);
    cy.get('[data-cy="main-nav-drawer"]').should("exist");

    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Stinkfest 26").should("be.visible");

    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get("@activeEvent.all").should("have.length", 1);

    cy.then(() => {
      currentSession = {};
    });
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="public-header"]').should("be.visible");
    cy.get('[data-cy="public-footer"]').should("be.visible");
    cy.get('[data-cy="main-nav-drawer"]').should("not.exist");
    cy.get("@activeEvent.all").should("have.length", 1);
  });

  it("transitions the landing to the signed-in hub on session acquisition with one shared active-event request", () => {
    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventFixture,
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.visit("/", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });
    cy.get('[data-cy="public-landing"]').should("be.visible");
    cy.get('[data-cy="home-hub"]').should("not.exist");
    cy.get("@activeEvent.all").should("have.length", 0);
    waitForHydration();

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="public-header"]').should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.wait("@activeEvent");
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get(
      '[data-cy="public-landing"], [data-cy="public-header"], [data-cy="public-footer"]',
    ).should("not.exist");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.get('[data-cy="sign-out"]')
      .should("have.attr", "href")
      .and("include", "/api/auth/signout?callbackUrl=");
    cy.get("@activeEvent.all").should("have.length", 1);
    waitForHydration();
    assertNoHydrationOrConsoleErrors();
  });

  it("shares active-event error state and retries through the shared entry", () => {
    cy.viewport(1280, 800);
    let failActive = true;
    cy.intercept("GET", "/api/events/active*", (req) => {
      if (failActive) {
        req.reply({
          statusCode: 500,
          body: { statusCode: 500, statusMessage: "Internal Server Error" },
        });
      } else {
        req.reply({ body: activeEventResponse("Shared Watch Event") });
      }
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.visit("/");
    cy.get("@activeEvent.all").should("have.length", 0);
    waitForHydration();

    cy.intercept("GET", "/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.wait("@activeEvent");
    cy.get('[data-cy="home-error"]').should("exist");
    cy.get("@activeEvent.all").should("have.length", 1);

    cy.then(() => {
      failActive = false;
    });
    cy.get('[data-cy="home-error-retry"]').click();
    cy.wait("@activeEvent");
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get("@activeEvent.all").should("have.length", 2);
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Shared Watch Event").should("be.visible");
  });

  it("refetches the active event after a session switch during an in-flight watcher fetch", () => {
    cy.viewport(1280, 800);
    let activeEventRequests = 0;
    cy.intercept("GET", "/api/events/active*", (req) => {
      activeEventRequests += 1;
      if (activeEventRequests === 1) {
        req.reply({
          delay: 500,
          body: activeEventResponse("Stale Event A"),
        });
      } else {
        req.reply({ body: activeEventResponse("Fresh Event B") });
      }
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.visit("/install");
    waitForInstallPageMounted();

    let currentSession: Record<string, unknown> = editorSession;
    cy.intercept("GET", "/api/auth/session*", (req) => {
      req.reply({ statusCode: 200, body: currentSession });
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get("@activeEvent.all").should("have.length", 1);

    cy.then(() => {
      currentSession = {
        user: {
          ...editorSession.user,
          id: "test-editor-b",
          email: "editor-b@example.com",
          name: "Editor B",
        },
      };
    });
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get("@activeEvent.all").should("have.length", 2);
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Fresh Event B").should("be.visible");
  });

  it("refetches the active event when a session switch arrives during a direct initial fetch", () => {
    cy.viewport(1280, 800);
    let activeEventRequests = 0;
    cy.intercept("GET", "/api/events/active*", (req) => {
      activeEventRequests += 1;
      if (activeEventRequests === 1) {
        req.reply({
          delay: 1000,
          body: activeEventResponse("Stale Event A"),
        });
      } else {
        req.reply({ body: activeEventResponse("Fresh Event B") });
      }
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.visit("/install");
    waitForInstallPageMounted();
    cy.get("@activeEvent.all").should("have.length", 0);

    let currentSession: Record<string, unknown> = editorSession;
    cy.intercept("GET", "/api/auth/session*", (req) => {
      req.reply({ statusCode: 200, body: currentSession });
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get('[data-cy="main-nav-drawer"]').should("exist");
    cy.get("@activeEvent.all").should("have.length", 1);

    cy.get('.navbar a[href="/"]').click();
    cy.location("pathname").should("eq", "/");

    cy.then(() => {
      currentSession = {
        user: {
          ...editorSession.user,
          id: "test-editor-b",
          email: "editor-b@example.com",
          name: "Editor B",
        },
      };
    });
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.get("@activeEvent.all").should("have.length", 2);
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Fresh Event B").should("be.visible");
    cy.contains(".dropdown-content", "Stale Event A").should("not.exist");
  });

  it("makes one active-event request after a settled session switch with multiple mounted watchers", () => {
    cy.viewport(1280, 800);
    let activeEventRequests = 0;
    let currentSession: Record<string, unknown> = editorSession;
    cy.intercept("GET", "/api/events/active*", (req) => {
      activeEventRequests += 1;
      if (activeEventRequests === 1) {
        req.reply({
          delay: 100,
          body: activeEventResponse("Stale Event A"),
        });
      } else {
        req.reply({ body: activeEventResponse("Fresh Event B") });
      }
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.intercept("GET", "/api/auth/session*", (req) => {
      req.reply({ statusCode: 200, body: currentSession });
    }).as("session");
    cy.visit("/");
    waitForHydration();
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.wait("@activeEvent");
    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get("@activeEvent.all").should("have.length", 1);

    cy.then(() => {
      currentSession = {
        user: {
          ...editorSession.user,
          id: "test-editor-b",
          email: "editor-b@example.com",
          name: "Editor B",
        },
      };
    });
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.wait("@activeEvent");
    cy.get("@activeEvent.all").should("have.length", 2);
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Fresh Event B").should("be.visible");
  });

  it("renders signed-in home without public shell and reuses active-event state on watch-list navigation when a session token is provided", function () {
    if (!Cypress.expose("hasSessionToken")) this.skip();

    cy.viewport(1280, 800);
    cy.intercept("GET", "/api/events/active*", {
      body: activeEventResponse("Shared Watch Event"),
    }).as("activeEvent");
    cy.intercept("GET", "/api/watch-lists/movies*", {
      body: { results: {} },
    }).as("preview");
    cy.intercept("GET", "/api/users/me/watch-list*", { body: [] }).as(
      "watchList",
    );
    cy.setSessionTokenCookie();
    cy.visit("/", {
      onBeforeLoad(win) {
        captureConsole(win);
      },
    });

    cy.get('[data-cy="home-hub"]').should("exist");
    cy.get(
      '[data-cy="public-landing"], [data-cy="public-header"], [data-cy="public-footer"]',
    ).should("not.exist");
    waitForHydration();
    assertNoHydrationOrConsoleErrors();
    cy.get('[data-cy="sign-out"]')
      .should("have.attr", "href")
      .and("include", "/api/auth/signout?callbackUrl=");
    cy.get("@activeEvent.all").should("have.length", 0);

    cy.intercept("GET", "**/api/auth/session*", {
      statusCode: 200,
      body: editorSession,
    }).as("session");
    triggerVisibilityRefresh();
    cy.wait("@session");
    cy.wait("@activeEvent");
    cy.get("@activeEvent.all").should("have.length", 1);
    cy.get('[data-cy="home-event-name"]').should(
      "contain",
      "Shared Watch Event",
    );

    cy.contains("summary", "Watch Lists").click();
    cy.get('.dropdown-content a[href="/users/me/watch-list"]').click();
    cy.location("pathname").should("eq", "/users/me/watch-list");
    cy.get("@activeEvent.all").should("have.length", 1);
    cy.get("h1").should("contain", "Shared Watch Event");
    cy.contains("summary", "Watch Lists").then(($summary) => {
      const details = $summary.closest("details");
      if (details.attr("open") === undefined) {
        cy.wrap($summary).click();
      }
    });
    cy.contains(".dropdown-content", "Shared Watch Event").should("be.visible");
  });

  it("keeps public header brand inside narrow viewports and switches container brand size", () => {
    const compactViewports = [
      { width: 252, height: 560 },
      { width: 320, height: 568 },
      { width: 360, height: 640 },
      { width: 375, height: 812 },
    ];
    const compactRoutes = [
      "/",
      "/faq",
      "/privacy",
      "/changelog",
      "/install",
      "/sign-in",
      "/missing-public-shell-test",
    ];
    const fullViewports = [
      { width: 420, height: 800 },
      { width: 640, height: 812 },
      { width: 1280, height: 800 },
    ];

    compactViewports.forEach((viewport) => {
      cy.viewport(viewport.width, viewport.height);
      compactRoutes.forEach((route) => {
        cy.visit(route, {
          failOnStatusCode: route !== "/missing-public-shell-test",
        });
        cy.get('[data-cy="public-header"]').should("be.visible");
        waitForHydration();
        cy.window().then((win) => {
          const header = win.document.querySelector(
            '[data-cy="public-header"]',
          ) as HTMLElement;
          const brand = win.document.querySelector(
            '[data-cy="public-brand"]',
          ) as HTMLElement;
          const root = win.document.documentElement;
          const headerWidth = header.getBoundingClientRect().width;
          const fontSize = Number.parseFloat(
            win.getComputedStyle(brand).fontSize,
          );
          const brandRect = brand.getBoundingClientRect();
          const expectedFontSize = headerWidth < 304 ? 12 : 16;

          expect(headerWidth).to.be.lessThan(384);
          expect(fontSize).to.eq(expectedFontSize);
          expect(root.scrollWidth).to.be.at.most(root.clientWidth);
          expect(brandRect.left).to.be.at.least(0);
          expect(brandRect.right).to.be.at.most(root.clientWidth);
          expect(brand.textContent?.replace(/\s+/g, " ").trim()).to.eq(
            "Basement of Stinkology",
          );
          const range = win.document.createRange();
          range.selectNodeContents(brand);
          const lineRects = Array.from(range.getClientRects()).filter(
            (line) => line.width > 0 && line.height > 0,
          );
          expect(lineRects).to.have.length(1);
          expect(lineRects[0].left).to.be.at.least(brandRect.left - 1);
          expect(lineRects[0].right).to.be.at.most(brandRect.right + 1);
          expect(lineRects[0].left).to.be.at.least(0);
          expect(lineRects[0].right).to.be.at.most(root.clientWidth);
        });
      });

      cy.visit("/privacy");
      waitForHydration();
      cy.get('[data-cy="public-nav-menu"]').click();
      cy.get('[data-cy="public-mobile-menu"]').should("have.attr", "open");
      cy.get('[data-cy="public-mobile-menu"] ul').should("be.visible");
      cy.window().then((win) => {
        const menu = win.document.querySelector(
          '[data-cy="public-mobile-menu"] ul',
        ) as HTMLElement;
        const menuRect = menu.getBoundingClientRect();
        const root = win.document.documentElement;
        expect(menuRect.width).to.be.greaterThan(0);
        expect(menuRect.height).to.be.greaterThan(0);
        expect(menuRect.left).to.be.at.least(0);
        expect(menuRect.right).to.be.at.most(root.clientWidth);
        expect(menuRect.bottom).to.be.at.most(win.innerHeight);
      });
      cy.get('[data-cy="public-nav-menu"]').click();
      cy.get('[data-cy="public-mobile-menu"]').should("not.have.attr", "open");
    });

    fullViewports.forEach((viewport) => {
      cy.viewport(viewport.width, viewport.height);
      cy.visit("/privacy");
      waitForHydration();
      cy.window().then((win) => {
        const header = win.document.querySelector(
          '[data-cy="public-header"]',
        ) as HTMLElement;
        const brand = win.document.querySelector(
          '[data-cy="public-brand"]',
        ) as HTMLElement;
        const root = win.document.documentElement;
        const headerWidth = header.getBoundingClientRect().width;
        const fontSize = Number.parseFloat(
          win.getComputedStyle(brand).fontSize,
        );
        const brandRect = brand.getBoundingClientRect();

        expect(headerWidth).to.be.at.least(384);
        expect(fontSize).to.eq(20);
        expect(root.scrollWidth).to.be.at.most(root.clientWidth);
        expect(brandRect.left).to.be.at.least(0);
        expect(brandRect.right).to.be.at.most(root.clientWidth);
      });

      if (viewport.width >= 1024) {
        cy.get('[data-cy="public-nav-faq-desktop"]').should("be.visible");
        cy.get('[data-cy="public-mobile-menu"]').should("not.be.visible");
      } else {
        cy.get('[data-cy="public-nav-menu"]').should("be.visible");
      }
    });

    for (const boundary of [
      { width: 303, expectedFontSize: 12 },
      { width: 304, expectedFontSize: 16 },
    ]) {
      cy.viewport(boundary.width, 560);
      cy.visit("/privacy");
      waitForHydration();
      cy.window().then((win) => {
        const header = win.document.querySelector(
          '[data-cy="public-header"]',
        ) as HTMLElement;
        const brand = win.document.querySelector(
          '[data-cy="public-brand"]',
        ) as HTMLElement;
        const root = win.document.documentElement;
        const headerWidth = header.getBoundingClientRect().width;
        const fontSize = Number.parseFloat(
          win.getComputedStyle(brand).fontSize,
        );
        const brandRect = brand.getBoundingClientRect();
        if (boundary.width === 303) {
          expect(headerWidth).to.be.lessThan(304);
        } else {
          expect(headerWidth).to.be.at.least(304);
        }
        expect(fontSize).to.eq(boundary.expectedFontSize);
        expect(root.scrollWidth).to.be.at.most(root.clientWidth);
        expect(brandRect.left).to.be.at.least(0);
        expect(brandRect.right).to.be.at.most(root.clientWidth + 1);
        const range = win.document.createRange();
        range.selectNodeContents(brand);
        const lineRects = Array.from(range.getClientRects()).filter(
          (line) => line.width > 0 && line.height > 0,
        );
        expect(lineRects).to.have.length(1);
        expect(lineRects[0].left).to.be.at.least(brandRect.left - 1);
        expect(lineRects[0].right).to.be.at.most(brandRect.right + 1);
      });
    }
  });

  it("keeps signed-in nav mode and content clear across breakpoint widths", () => {
    cy.viewport(1280, 800);
    visitSignedInHome(adminSession);

    const drawerViewports = [
      { width: 1024, height: 768 },
      { width: 1100, height: 800 },
      { width: 1200, height: 800 },
      { width: 1279, height: 800 },
    ];

    drawerViewports.forEach((viewport) => {
      cy.viewport(viewport.width, viewport.height);
      cy.get('[data-cy="main-nav-drawer"]').should("be.visible");
      cy.get('[data-cy="nav-faq-desktop"]').should("not.be.visible");
      cy.get('[data-cy="signed-in-brand"]').should("not.be.visible");
      cy.window().then((win) => {
        const navbar = win.document.querySelector(".navbar") as HTMLElement;
        const hub = win.document.querySelector(
          '[data-cy="home-hub"]',
        ) as HTMLElement;
        const root = win.document.documentElement;
        expect(hub.getBoundingClientRect().top).to.be.at.least(
          navbar.getBoundingClientRect().bottom,
        );
        expect(root.scrollWidth).to.be.at.most(root.clientWidth);
      });
      cy.get('[data-cy="main-nav-drawer"]').click();
      cy.get(".drawer-side").should(($side) => {
        const side = $side[0] as HTMLElement;
        const style = side.ownerDocument.defaultView?.getComputedStyle(side);
        const panel = side.querySelector(":scope > ul") as HTMLElement;
        const panelRect = panel.getBoundingClientRect();
        const root = side.ownerDocument.documentElement;
        expect(style?.visibility).to.eq("visible");
        expect(Number.parseFloat(style?.opacity ?? "0")).to.eq(1);
        expect(Math.round(panelRect.left)).to.eq(0);
        expect(panelRect.left).to.be.at.least(0);
        expect(panelRect.right).to.be.at.most(root.clientWidth);
      });
      cy.get(".drawer-side").then(($side) => {
        const side = $side[0] as HTMLElement;
        side.scrollTop = side.scrollHeight;
      });
      cy.get('[data-cy="sign-out-mobile"]')
        .should("be.visible")
        .and(($link) => {
          const link = $link[0];
          const win = link.ownerDocument.defaultView;
          const root = link.ownerDocument.documentElement;
          const rect = link.getBoundingClientRect();
          expect(rect.left).to.be.at.least(0);
          expect(rect.right).to.be.at.most(root.clientWidth);
          expect(rect.top).to.be.at.least(0);
          expect(rect.bottom).to.be.at.most(win?.innerHeight ?? 0);
          expect($link.attr("href")).to.match(
            /^\/api\/auth\/signout\?callbackUrl=/,
          );
        });
      cy.get('[data-cy="refresh-movie-json-mobile"]')
        .should("be.visible")
        .and("contain", "Refresh Movie Json")
        .and(($button) => {
          const button = $button[0];
          const win = button.ownerDocument.defaultView;
          const root = button.ownerDocument.documentElement;
          const rect = button.getBoundingClientRect();
          expect(rect.left).to.be.at.least(0);
          expect(rect.right).to.be.at.most(root.clientWidth);
          expect(rect.top).to.be.at.least(0);
          expect(rect.bottom).to.be.at.most(win?.innerHeight ?? 0);
        });
      cy.get('[data-cy="main-nav-drawer"]').click();
      cy.get(".drawer-side").should("not.be.visible");
    });

    cy.viewport(1280, 800);
    cy.get('[data-cy="main-nav-drawer"]').should("not.be.visible");
    cy.get(".drawer-side").should("not.be.visible");
    cy.get('[data-cy="signed-in-brand"]').should("be.visible");
    cy.get('[data-cy="nav-faq-desktop"]').should("be.visible");
    cy.window().then((win) => {
      const navbar = win.document.querySelector(".navbar") as HTMLElement;
      const hub = win.document.querySelector(
        '[data-cy="home-hub"]',
      ) as HTMLElement;
      expect(navbar.getBoundingClientRect().height).to.be.at.most(84);
      expect(hub.getBoundingClientRect().top).to.be.at.least(
        navbar.getBoundingClientRect().bottom,
      );
    });
    cy.contains("summary", "Watch Lists").click();
    cy.contains(".dropdown-content", "Stinkfest 26").should("be.visible");
  });

  it("keeps signed-in drawer reachable on short viewports", () => {
    cy.viewport(375, 812);
    visitSignedInHome(adminSession);

    const viewports = [
      { width: 252, height: 560 },
      { width: 303, height: 560 },
      { width: 304, height: 560 },
      { width: 320, height: 568 },
      { width: 360, height: 640 },
      { width: 375, height: 667 },
      { width: 375, height: 812 },
    ];

    viewports.forEach((viewport) => {
      cy.viewport(viewport.width, viewport.height);
      cy.get('[data-cy="main-nav-drawer"]').click();
      cy.get(".drawer-side").should(($side) => {
        const side = $side[0] as HTMLElement;
        const style = side.ownerDocument.defaultView?.getComputedStyle(side);
        const panel = side.querySelector(":scope > ul") as HTMLElement;
        const panelRect = panel.getBoundingClientRect();
        const root = side.ownerDocument.documentElement;
        expect(style?.visibility).to.eq("visible");
        expect(Number.parseFloat(style?.opacity ?? "0")).to.eq(1);
        expect(Math.round(panelRect.left)).to.eq(0);
        expect(panelRect.left).to.be.at.least(0);
        expect(panelRect.right).to.be.at.most(root.clientWidth);
      });
      cy.window().then((win) => {
        const side = win.document.querySelector(".drawer-side") as HTMLElement;
        const rect = side.getBoundingClientRect();
        const style = win.getComputedStyle(side);
        const root = win.document.documentElement;
        const panel = side.querySelector(":scope > ul") as HTMLElement;
        const panelRect = panel.getBoundingClientRect();
        const panelStyle = win.getComputedStyle(panel);
        const contentWidth =
          panel.clientWidth -
          parseFloat(panelStyle.paddingLeft) -
          parseFloat(panelStyle.paddingRight);
        const drawerBrand = panel.querySelector(
          "li:first-child a",
        ) as HTMLElement;
        const brandRect = drawerBrand.getBoundingClientRect();
        const brandLi = drawerBrand.closest("li") as HTMLElement;
        const liRect = brandLi.getBoundingClientRect();
        expect(Math.round(rect.top)).to.eq(64);
        expect(Math.round(rect.bottom)).to.eq(win.innerHeight);
        expect(rect.left).to.be.at.least(0);
        expect(rect.right).to.be.at.most(root.clientWidth);
        expect(panelRect.left).to.be.at.least(0);
        expect(panelRect.right).to.be.at.most(root.clientWidth);
        expect(Math.round(panelRect.width)).to.eq(
          Math.min(320, root.clientWidth),
        );
        expect(
          Number.parseFloat(win.getComputedStyle(drawerBrand).fontSize),
        ).to.eq(contentWidth < 272 ? 14 : 20);
        expect(drawerBrand.scrollHeight).to.be.at.most(
          drawerBrand.clientHeight + 1,
        );
        expect(brandRect.left).to.be.at.least(0);
        expect(brandRect.right).to.be.at.most(root.clientWidth);
        expect(brandRect.top).to.be.at.least(64);
        expect(brandRect.top).to.be.at.least(liRect.top - 1);
        expect(brandRect.bottom).to.be.at.most(liRect.bottom + 1);
        expect(brandRect.left).to.be.at.least(liRect.left - 1);
        expect(brandRect.right).to.be.at.most(liRect.right + 1);
        if (contentWidth < 272) {
          const range = win.document.createRange();
          range.selectNodeContents(drawerBrand);
          const lineCount = Array.from(range.getClientRects()).filter(
            (line) => line.width > 0 && line.height > 0,
          ).length;
          expect(lineCount).to.eq(1);
        }
        const nextLi = brandLi.nextElementSibling as HTMLElement | null;
        if (nextLi) {
          expect(brandLi.getBoundingClientRect().bottom).to.be.at.most(
            nextLi.getBoundingClientRect().top + 1,
          );
        }
        expect(["auto", "scroll"]).to.include(style.overflowY);
        if (viewport.height <= 667) {
          expect(side.scrollHeight).to.be.greaterThan(side.clientHeight);
        } else {
          expect(side.scrollHeight).to.be.at.least(side.clientHeight);
        }
      });
      cy.get(".drawer-side").then(($side) => {
        const side = $side[0] as HTMLElement;
        side.scrollTop = side.scrollHeight;
      });
      cy.get('[data-cy="sign-out-mobile"]')
        .should("be.visible")
        .and(($link) => {
          const link = $link[0] as HTMLElement;
          const side = link.closest(".drawer-side") as HTMLElement;
          const sideRect = side.getBoundingClientRect();
          const root = link.ownerDocument.documentElement;
          const rect = link.getBoundingClientRect();
          expect(rect.width).to.be.greaterThan(0);
          expect(rect.height).to.be.greaterThan(0);
          expect(rect.top).to.be.at.least(sideRect.top);
          expect(rect.bottom).to.be.at.most(sideRect.bottom);
          expect(rect.left).to.be.at.least(0);
          expect(rect.right).to.be.at.most(root.clientWidth);
          expect($link.attr("href")).to.match(
            /^\/api\/auth\/signout\?callbackUrl=/,
          );
        });
      cy.get('[data-cy="refresh-movie-json-mobile"]')
        .should("be.visible")
        .and("contain", "Refresh Movie Json")
        .and(($button) => {
          const button = $button[0] as HTMLElement;
          const side = button.closest(".drawer-side") as HTMLElement;
          const sideRect = side.getBoundingClientRect();
          const root = button.ownerDocument.documentElement;
          const rect = button.getBoundingClientRect();
          expect(rect.width).to.be.greaterThan(0);
          expect(rect.height).to.be.greaterThan(0);
          expect(rect.top).to.be.at.least(sideRect.top);
          expect(rect.bottom).to.be.at.most(sideRect.bottom);
          expect(rect.left).to.be.at.least(0);
          expect(rect.right).to.be.at.most(root.clientWidth);
        });
      cy.get('[data-cy="main-nav-drawer"]').click();
      cy.get(".drawer-side").should("not.be.visible");
    });
  });
});
