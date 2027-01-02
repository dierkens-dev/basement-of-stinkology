import {
  assertNoHydrationOrConsoleErrors,
  captureConsole,
} from "./support/data";
import { mockJsonRoute, trackRequests } from "./support/routes";
import {
  editorSessionPayload,
  refreshSessionOnVisibility,
} from "./support/session";
import { expect, test, waitForHydration } from "./support/test";

const activeRoute = /\/api\/events\/active(?:\?.*)?$/;
const sessionRoute = /\/api\/auth\/session(?:\?.*)?$/;

test("renders /changelog signed out with public shell, entries, and no API or auth shell", async ({
  harness,
}) => {
  const { context, page } = await harness.guest();
  const activeRequests = trackRequests(
    page,
    (url, method) => method === "GET" && url.pathname === "/api/events/active",
  );
  const previewRequests = trackRequests(
    page,
    (url, method) =>
      method === "GET" && url.pathname === "/api/watch-lists/movies",
  );
  await captureConsole(page);
  await page.goto("/changelog");
  await waitForHydration(page);

  await expect(page).toHaveTitle("Release Notes - Basement of Stinkology");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    "Notable user-facing changes and release notes for Basement of Stinkology.",
  );
  await expect(page.locator('[data-cy="changelog-page"]')).toBeVisible();
  await expect(page.locator("article.prose h1")).toContainText("Release Notes");
  await expect(page.locator('[data-cy="public-header"]')).toBeVisible();
  await expect(page.locator('[data-cy="public-footer"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="public-footer-changelog"]'),
  ).toHaveAttribute("href", "/changelog");
  await expect(page.locator('[data-cy="public-footer-changelog"]')).toHaveText(
    "Release notes",
  );
  await expect(
    page.locator(
      '[data-cy="main-nav-drawer"], [data-cy="sign-out"], [data-cy="sign-out-mobile"], [data-cy="public-header"] a[href="/users/me/profile"], [data-cy="public-header"] a[href="/admin/users"], [data-cy="public-header"] a[href^="/api/auth"]',
    ),
  ).toHaveCount(0);

  const knownVersions = ["v1.5.26", "v1.5.25", "v1.5.24", "v1.5.23", "v1.5.22"];
  const versions = await page
    .locator('[data-cy^="changelog-release-"]')
    .evaluateAll((sections) =>
      sections.map((section) =>
        (section.getAttribute("data-cy") ?? "").replace(
          "changelog-release-",
          "",
        ),
      ),
    );
  expect(versions.length).toBeGreaterThanOrEqual(knownVersions.length);
  for (const version of knownVersions) {
    expect(versions).toContain(version);
  }
  const sorted = [...versions].sort((left, right) => {
    const leftParts = left.replace(/^v/, "").split(".").map(Number);
    const rightParts = right.replace(/^v/, "").split(".").map(Number);
    return (
      (rightParts[0] ?? 0) - (leftParts[0] ?? 0) ||
      (rightParts[1] ?? 0) - (leftParts[1] ?? 0) ||
      (rightParts[2] ?? 0) - (leftParts[2] ?? 0)
    );
  });
  expect(versions).toEqual(sorted);
  for (const version of knownVersions) {
    await expect(
      page.locator(`[data-cy="changelog-release-${version}"]`),
    ).toBeVisible();
  }

  await expect(
    page.locator('[data-cy="changelog-release-v1.5.26"]'),
  ).toContainText("December 30, 2026");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.26"]'),
  ).toContainText("New Release Notes page at");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.26"]'),
  ).toContainText("/changelog");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.25"]'),
  ).toContainText("December 30, 2026");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.25"]'),
  ).toContainText("Navigation now fits on every screen size.");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.24"]'),
  ).toContainText("December 27, 2026");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.24"]'),
  ).toContainText("New Help & FAQ page at");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.24"] code'),
  ).toHaveText("/faq");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.23"]'),
  ).toContainText("December 26, 2026");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.23"]'),
  ).toContainText("Sign in with Google");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.22"]'),
  ).toContainText("December 25, 2026");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.22"]'),
  ).toContainText("Access is now invite-only.");

  expect(activeRequests.count()).toBe(0);
  expect(previewRequests.count()).toBe(0);

  const response = await context.request.get("/changelog", {
    headers: { Accept: "text/html" },
  });
  expect(response.status()).toBe(200);
  const body = await response.text();
  for (const text of [
    'data-cy="public-header"',
    'data-cy="changelog-page"',
    'data-cy="public-footer"',
    'data-cy="public-footer-changelog"',
    "v1.5.26",
    "v1.5.25",
    "v1.5.22",
  ]) {
    expect(body).toContain(text);
  }
  expect(body).not.toContain("api/events/active");
  expect(body).not.toContain("Unauthenticated");
  expect(body).not.toContain('data-cy="main-nav-drawer"');

  await assertNoHydrationOrConsoleErrors(page);
});

test("reaches /changelog from the public footer and FAQ", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.goto("/privacy");
  await page.locator('[data-cy="public-footer-changelog"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/changelog");
  await expect(page.locator('[data-cy="changelog-page"]')).toBeVisible();

  await page.goto("/faq");
  await page.locator('[data-cy="faq-changelog-link"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/changelog");
  await expect(page.locator('[data-cy="changelog-page"]')).toBeVisible();
});

test("renders signed-in /changelog under the app shell with a footer link", async ({
  harness,
}) => {
  const { page } = await harness.guest();
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockJsonRoute(page, activeRoute, { body: { data: null } });
  await page.goto("/changelog");
  await waitForHydration(page);

  await mockJsonRoute(page, sessionRoute, { body: editorSessionPayload });
  await refreshSessionOnVisibility(page);

  await expect(page.locator('[data-cy="public-header"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="public-footer"]')).toHaveCount(0);
  await expect(page.locator('[data-cy="main-nav-drawer"]')).toHaveCount(1);
  await expect(page.locator('[data-cy="changelog-page"]')).toBeVisible();
  await expect(page.locator('[data-cy="signed-in-footer"]')).toBeVisible();
  await expect(
    page.locator('[data-cy="signed-in-footer-changelog"]'),
  ).toHaveAttribute("href", "/changelog");
  await expect(
    page.locator('[data-cy="signed-in-footer-changelog"]'),
  ).toContainText("Release notes");
  await expect(
    page.locator('[data-cy="changelog-release-v1.5.25"]'),
  ).toBeVisible();
});
