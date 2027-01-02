import type { Request } from "@playwright/test";
import { getEmulatorUser } from "./support/auth-emulator";
import { getDb } from "./support/db";
import { fulfillJson, mockJsonRoute } from "./support/routes";
import {
  allowBrowserMessage,
  expect,
  test,
  waitForHydration,
} from "./support/test";

function parseBody(body: string | null | undefined): Record<string, unknown> {
  if (!body) {
    return {};
  }

  try {
    const parsed = JSON.parse(body) as unknown;
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall back to URL-encoded form data.
  }

  return Object.fromEntries(new URLSearchParams(body));
}

function requestBody(request: Request): Record<string, unknown> {
  return parseBody(request.postData());
}

function bodyValue(body: unknown, key: string): string | null {
  if (typeof body === "string") {
    const parsed = parseBody(body);
    const value = parsed[key];
    return typeof value === "string" ? value : null;
  }

  if (body && typeof body === "object" && key in body) {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value : null;
  }

  return null;
}

test("shows the email-link entry on /sign-in", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in");
  await waitForHydration(page);
  const link = page.getByRole("link", { name: "Email me a sign-in link" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "/sign-in-with-email");
});

test("shows the email-link request form on /sign-in-with-email without link params", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in-with-email");
  await waitForHydration(page);
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toContainText(
    "Send sign-in link",
  );
});

test("shows an invalid-link message for an invalid email-link code", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 401.*\/api\/auth\/callback\/email/i,
    "Expected invalid email-link callback rejection",
  );
  await page.goto(
    "/sign-in-with-email?mode=signIn&oobCode=invalid&email=friend%40example.com",
  );
  await waitForHydration(page);
  await expect(page.locator(".alert-error")).toContainText(
    "This sign-in link is invalid or expired. Request a new link.",
  );
  const newLink = page.getByRole("link", { name: "Request a new link" });
  await expect(newLink).toBeVisible();
  await expect(newLink).toHaveAttribute("href", "/sign-in-with-email");
});

test("shows an invalid-link message when email param is missing", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto(
    "/sign-in-with-email?mode=signIn&oobCode=valid-without-email",
  );
  await waitForHydration(page);
  await expect(page.locator(".alert-error")).toContainText(
    "This sign-in link is invalid or expired. Request a new link.",
  );
});

test("completes a valid email-link sign-in and keeps the callback destination", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  let capturedBody: Record<string, unknown> | undefined;
  await page.route(/\/api\/auth\/callback\/email/, async (route) => {
    capturedBody = parseBody(route.request().postData());
    const origin = new URL(route.request().url()).origin;
    await fulfillJson(route, 200, { url: `${origin}/` });
  });
  await page.goto(
    "/sign-in-with-email?mode=signIn&oobCode=valid-code&email=friend%40example.com&callbackUrl=%2Fprivacy%3Ferror%3Dold",
  );
  await waitForHydration(page);
  await page.waitForURL(
    (url) => url.pathname === "/privacy" && url.search === "?error=old",
  );
  expect(capturedBody).toBeDefined();
  expect(bodyValue(capturedBody, "callbackUrl")).toBe("/");
  expect(bodyValue(capturedBody, "email")).toBe("friend@example.com");
  await expect(
    page.getByText(
      "This sign-in link is invalid or expired. Request a new link.",
    ),
  ).toHaveCount(0);
});

test("shows neutral password-reset confirmation copy with spam hint", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.route(/\/api\/auth\/password-reset/, async (route) => {
    await route.fulfill({ status: 204 });
  });
  await page.goto("/sign-in");
  await waitForHydration(page);
  await page.getByRole("link", { name: "Reset Password" }).click();
  await page.waitForURL((url) => url.pathname === "/password-reset");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/password-reset") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Reset Password" }).click();
  await responsePromise;
  await expect(page.locator(".alert-info")).toContainText(
    "If an account exists for that email, we sent a link to reset your password. Check your inbox and spam folder.",
  );
});

test("accepts sign-in-link requests with neutral 204 and validates input", async ({
  harness,
}) => {
  const { context } = await harness.guest();
  const missing = await context.request.post("/api/auth/sign-in-link", {
    data: { email: "missing@example.com" },
  });
  expect(missing.status()).toBe(204);

  const invalid = await context.request.post("/api/auth/sign-in-link", {
    data: { email: "not-an-email" },
  });
  expect(invalid.status()).toBe(400);

  const withCallback = await context.request.post("/api/auth/sign-in-link", {
    data: { email: "missing@example.com", callbackUrl: "/movies" },
  });
  expect(withCallback.status()).toBe(204);

  for (const callbackUrl of [
    "//evil.example",
    "https://evil.example",
    "movies",
    "/\n/evil.example",
    "/\t/evil.example",
  ]) {
    const response = await context.request.post("/api/auth/sign-in-link", {
      data: { email: "friend@example.com", callbackUrl },
    });
    expect(response.status()).toBe(400);
    const body = (await response.json()) as {
      data?: { fieldErrors?: { callbackUrl?: unknown } };
    };
    expect(body.data?.fieldErrors?.callbackUrl).toBeDefined();
  }
});

test("returns neutral 204 for unknown password-reset emails", async ({
  harness,
}) => {
  const { context } = await harness.guest();
  const response = await context.request.post("/api/auth/password-reset", {
    data: { email: "missing@example.com" },
  });
  expect(response.status()).toBe(204);
  expect(await response.text()).toBe("");
});

test("hides the Google button when the provider is not configured", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/providers/, {
    status: 200,
    body: {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
    },
  });
  const responsePromise = page.waitForResponse((response) =>
    response.url().includes("/api/auth/providers"),
  );
  await page.goto("/sign-in");
  await responsePromise;
  await waitForHydration(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      }),
  );
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toHaveCount(0);
});

test("shows the Google button when the provider is configured", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/providers/, {
    status: 200,
    body: {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
      google: { id: "google", name: "Google", type: "oauth" },
    },
  });
  await page.goto("/sign-in");
  await waitForHydration(page);
  await expect(
    page.getByRole("button", { name: "Sign in with Google" }),
  ).toBeVisible();
});

test("submits, confirms, and resends an email sign-in link", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  const bodies: Record<string, unknown>[] = [];
  await page.route(/\/api\/auth\/sign-in-link/, async (route) => {
    if (route.request().method() === "POST") {
      bodies.push(parseBody(route.request().postData()));
    }
    await route.fulfill({ status: 204 });
  });
  await page.goto("/sign-in-with-email?callbackUrl=/movies");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("Friend@Example.com");
  const firstResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-in-link") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await firstResponse;
  await expect(page.locator(".alert-info")).toContainText(
    "If an account exists for that email, check your inbox for a sign-in link.",
  );
  expect(bodies[0]).toEqual({
    email: "Friend@Example.com",
    callbackUrl: "/movies",
  });

  const secondResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-in-link") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Resend link" }).click();
  await secondResponse;
  expect(bodies[1]).toEqual({
    email: "friend@example.com",
    callbackUrl: "/movies",
  });
});

test("renders formErrors from a 400 response", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/sign-in-link/, {
    status: 400,
    body: { data: { formErrors: ["Bad email."], fieldErrors: {} } },
  });
  await page.goto("/sign-in-with-email");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/auth\/sign-in-link/i,
    "Expected 400 validation response from sign-in-link request",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-in-link") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await responsePromise;
  await expect(page.locator(".alert-error")).toContainText("Bad email.");
});

test("renders fieldErrors from a 400 response", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/sign-in-link/, {
    status: 400,
    body: {
      data: {
        formErrors: [],
        fieldErrors: { email: ["Email is invalid."] },
      },
    },
  });
  await page.goto("/sign-in-with-email");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/auth\/sign-in-link/i,
    "Expected 400 validation response from sign-in-link request",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-in-link") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await responsePromise;
  await expect(
    page
      .locator('input[name="email"]')
      .locator("xpath=..")
      .locator(".text-error"),
  ).toContainText("Email is invalid.");
  await expect(page.locator(".alert-error")).toHaveCount(0);
});

test("shows a generic error for 500 and network failures", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  let mode: "server" | "network" = "server";
  await page.route(/\/api\/auth\/sign-in-link/, async (route) => {
    if (mode === "server") {
      await fulfillJson(route, 500, { statusMessage: "Server Error" });
      return;
    }
    await route.abort();
  });
  await page.goto("/sign-in-with-email");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 500.*\/api\/auth\/sign-in-link/i,
    "Expected 500 and aborted network response from sign-in-link request",
  );
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: net::ERR_FAILED.*\/api\/auth\/sign-in-link/i,
    "Expected 500 and aborted network response from sign-in-link request",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/sign-in-link") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await responsePromise;
  await expect(page.locator(".alert-error")).toContainText(
    "Could not send link. Try again.",
  );

  mode = "network";
  const failedPromise = page.waitForEvent("requestfailed", {
    predicate: (request) => request.url().includes("/api/auth/sign-in-link"),
  });
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await failedPromise;
  await expect(page.locator(".alert-error")).toContainText(
    "Could not send link. Try again.",
  );
});

test("forwards safe callbackUrl and omits unsafe values", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  const bodies: Record<string, unknown>[] = [];
  await page.route(/\/api\/auth\/sign-in-link/, async (route) => {
    if (route.request().method() === "POST") {
      bodies.push(parseBody(route.request().postData()));
    }
    await route.fulfill({ status: 204 });
  });

  async function submitEmailLink() {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes("/api/auth/sign-in-link") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Send sign-in link" }).click();
    await responsePromise;
    return bodies[bodies.length - 1] ?? {};
  }

  await page.goto("/sign-in-with-email?callbackUrl=/movies");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  expect((await submitEmailLink()).callbackUrl).toBe("/movies");

  const origin = new URL(page.url()).origin;
  const sameOriginDoubleSlash = encodeURIComponent(`${origin}//evil.example`);
  for (const unsafe of [
    "%2F%2Fevil.example",
    "https%3A%2F%2Fevil.example",
    "movies",
    "%2F%0A%2Fevil.example",
    "%2F%09%2Fevil.example",
    sameOriginDoubleSlash,
  ]) {
    await page.goto(`/sign-in-with-email?callbackUrl=${unsafe}`);
    await waitForHydration(page);
    await page.locator('input[name="email"]').fill("friend@example.com");
    expect((await submitEmailLink()).callbackUrl).toBeUndefined();
  }
});

test("shows the request form when mode or oobCode is missing", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in-with-email?mode=signIn");
  await waitForHydration(page);
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toContainText(
    "Send sign-in link",
  );

  await page.goto("/sign-in-with-email?oobCode=abc");
  await waitForHydration(page);
  await expect(page.locator('input[name="email"]')).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toContainText(
    "Send sign-in link",
  );
});

test("renders password-reset fieldErrors from a 400 response", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/password-reset/, {
    status: 400,
    body: {
      data: {
        formErrors: [],
        fieldErrors: { email: ["Email is invalid."] },
      },
    },
  });
  await page.goto("/password-reset");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("friend@example.com");
  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 400.*\/api\/auth\/password-reset/i,
    "Expected 400 validation response from password-reset request",
  );
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/auth/password-reset") &&
      response.request().method() === "POST",
  );
  await page.locator('button[type="submit"]').click();
  await responsePromise;
  await expect(
    page
      .locator('input[name="email"]')
      .locator("xpath=..")
      .locator(".text-error"),
  ).toContainText("Email is invalid.");
  await expect(page.locator(".alert-error")).toHaveCount(0);
});

test("rejects invalid password-reset payloads", async ({ harness }) => {
  const { context } = await harness.guest();
  const response = await context.request.post("/api/auth/password-reset", {
    data: { email: "not-an-email" },
  });
  expect(response.status()).toBe(400);
});

test("shows known sign-in error copy on /sign-in", async ({ harness }) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in?error=CredentialsSignin");
  await waitForHydration(page);
  await expect(page.locator(".alert-error")).toContainText(
    "Incorrect sign in credentials.",
  );

  await page.goto("/sign-in?error=GoogleNoAccount");
  await waitForHydration(page);
  await expect(page.locator(".alert-error")).toContainText(
    "No account found for that Google email. Ask for an invite or sign in with your password.",
  );

  await page.goto("/sign-in?error=InviteRequired");
  await waitForHydration(page);
  await expect(page.locator(".alert-warning")).toContainText(
    "This account hasn't been invited. Ask a group admin for an invitation.",
  );
  await expect(
    page.getByText("Sign in could not be completed. Try again."),
  ).toHaveCount(0);
  await expect(page.locator(".alert-error")).toHaveCount(0);

  await page.goto("/sign-in?error=unexpected");
  await waitForHydration(page);
  await expect(page.locator(".alert-error")).toContainText(
    "Sign in could not be completed. Try again.",
  );
});

test("forwards safe Google callbackUrl and normalizes unsafe values", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/providers/, {
    status: 200,
    body: {
      credentials: { id: "credentials", type: "credentials" },
      email: { id: "email", type: "credentials" },
      google: { id: "google", name: "Google", type: "oauth" },
    },
  });
  await mockJsonRoute(page, /\/api\/auth\/signin\/google/, {
    status: 200,
    body: { url: "/sign-in?googleIntercepted=1" },
  });

  async function submitGoogle(callback: string) {
    await page.goto(`/sign-in?callbackUrl=${callback}`);
    await waitForHydration(page);
    const button = page.getByRole("button", { name: "Sign in with Google" });
    await expect(button).toBeVisible();
    const requestPromise = page.waitForRequest(
      (request) =>
        request.url().includes("/api/auth/signin/google") &&
        request.method() === "POST",
    );
    await button.click();
    const request = await requestPromise;
    const body = requestBody(request);
    await page.waitForURL(
      (url) =>
        url.pathname === "/sign-in" &&
        url.searchParams.get("googleIntercepted") === "1",
    );
    await waitForHydration(page);
    await expect(button).toBeVisible();
    return body;
  }

  expect(bodyValue(await submitGoogle("/movies"), "callbackUrl")).toBe(
    "/movies",
  );

  const origin = new URL(page.url()).origin;
  const sameOriginCallback = `${origin}/events?view=upcoming`;
  expect(
    bodyValue(
      await submitGoogle(encodeURIComponent(sameOriginCallback)),
      "callbackUrl",
    ),
  ).toBe("/events?view=upcoming");

  for (const unsafe of ["%2F%2Fevil.example", "movies"]) {
    expect(bodyValue(await submitGoogle(unsafe), "callbackUrl")).toBe("/");
  }
});

test("preserves safe callbackUrl on email-link entry and retry links", async ({
  harness,
}, testInfo) => {
  const { page } = await harness.guest();
  await page.goto("/sign-in?callbackUrl=%2Fmovies%3Fview%3Dupcoming");
  await waitForHydration(page);
  await expect(
    page.getByRole("link", { name: "Email me a sign-in link" }),
  ).toHaveAttribute(
    "href",
    "/sign-in-with-email?callbackUrl=/movies?view=upcoming",
  );

  const origin = new URL(page.url()).origin;
  const sameOriginCallback = `${origin}/events`;
  await page.goto(
    `/sign-in?callbackUrl=${encodeURIComponent(sameOriginCallback)}`,
  );
  await waitForHydration(page);
  await expect(
    page.getByRole("link", { name: "Email me a sign-in link" }),
  ).toHaveAttribute("href", "/sign-in-with-email?callbackUrl=/events");

  allowBrowserMessage(
    testInfo,
    /Failed to load resource: the server responded with a status of 401.*\/api\/auth\/callback\/email/i,
    "Expected invalid email-link callback rejection",
  );
  await page.goto(
    "/sign-in-with-email?mode=signIn&oobCode=invalid&email=friend%40example.com&callbackUrl=%2Fmovies",
  );
  const retry = page.getByRole("link", { name: "Request a new link" });
  await expect(retry).toBeVisible();
  await expect(retry).toHaveAttribute(
    "href",
    "/sign-in-with-email?callbackUrl=/movies",
  );
});

test("normalizes malformed credentials callbackUrl before submitting", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await mockJsonRoute(page, /\/api\/auth\/callback\/credentials/, {
    status: 200,
    body: { url: "/sign-in?error=CredentialsSignin" },
  });
  await page.goto("/sign-in?callbackUrl=movies");
  await waitForHydration(page);
  await page.locator('input[name="email"]').fill("missing@example.com");
  await page.locator('input[name="password"]').fill("password123");
  const requestPromise = page.waitForRequest(
    (request) =>
      request.url().includes("/api/auth/callback/credentials") &&
      request.method() === "POST",
  );
  await page.getByRole("button", { name: "Sign In" }).click();
  const request = await requestPromise;
  expect(bodyValue(requestBody(request), "callbackUrl")).toBe("/");
  await page.waitForURL(
    (url) =>
      url.pathname === "/sign-in" &&
      url.searchParams.get("error") === "CredentialsSignin",
  );
});

test("keeps public sign-up invite-only", async ({ harness }) => {
  const { context, page } = await harness.guest();
  await page.goto("/sign-up");
  await waitForHydration(page);
  await expect(
    page.getByRole("heading", { name: "Invite Only" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Basement of Stinkology is a private group. Ask a group admin for an invitation.",
    ),
  ).toBeVisible();
  const signInLink = page.locator('[data-cy="sign-up-sign-in-link"]');
  await expect(signInLink).toBeVisible();
  await expect(signInLink).toHaveAttribute("href", "/sign-in");

  const response = await context.request.post("/api/auth/sign-up", {
    data: { email: "new@example.com", password: "Password123!" },
  });
  expect(response.status()).toBe(403);
  const body = (await response.json()) as {
    data?: { formErrors?: string[] };
  };
  expect(body.data?.formErrors?.[0]).toBe(
    "Accounts are invite-only. Ask a group admin for an invitation.",
  );

  const db = getDb();
  const userRows = await db.query('select id from "User" where email = $1', [
    "new@example.com",
  ]);
  expect(userRows.rows).toHaveLength(0);
  await expect(getEmulatorUser("new@example.com")).rejects.toThrow();
});
