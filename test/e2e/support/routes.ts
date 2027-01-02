import type { Page, Route } from "@playwright/test";

export function createGate(): { wait: Promise<void>; release: () => void } {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

export function trackRequests(
  page: Page,
  predicate: (url: URL, method: string) => boolean,
): { count: () => number; urls: () => string[] } {
  const matched: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (predicate(url, request.method())) {
      matched.push(url.toString());
    }
  });
  return {
    count: () => matched.length,
    urls: () => [...matched],
  };
}

export async function fulfillJson(
  route: Route,
  status: number,
  body?: unknown,
): Promise<void> {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body ?? {}),
  });
}

export async function mockJsonRoute(
  page: Page,
  matcher: string | RegExp,
  options: {
    status?: number;
    body?: unknown;
    gate?: Promise<void>;
  },
): Promise<void> {
  await page.route(matcher, async (route) => {
    if (options.gate) await options.gate;
    await fulfillJson(route, options.status ?? 200, options.body);
  });
}
