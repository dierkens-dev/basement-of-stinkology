import type { Page } from "@playwright/test";
import { loadRuntime } from "./support/runtime";
import { expect, test, waitForHydration } from "./support/test";
import { classifyViolations, UX_BASELINES } from "./ux/baselines";
import {
  collectDialogInvariants,
  collectHiddenHoverViolations,
  collectPageInvariants,
  statusViolation,
  waitForRequiredContent,
  waitForVisibleImages,
} from "./ux/invariants";
import { entriesForViewport, UX_MANIFEST } from "./ux/manifest";
import { navigateEntry } from "./ux/navigation";
import { writeUxChecks } from "./ux/report";
import type {
  UxInvariantInput,
  UxManifestEntry,
  UxRole,
  UxViewportId,
  UxViolation,
} from "./ux/types";
import { isTouchViewport, UX_VIEWPORT_DEFINITIONS } from "./ux/viewports";

test.setTimeout(120_000);

async function applySetup(page: Page, entry: UxManifestEntry) {
  const setup = entry.setup;
  if (!setup) return;
  switch (setup.kind) {
    case "open-public-menu":
      await page.locator('[data-cy="public-nav-menu"]').click();
      await page
        .locator('[data-cy="public-mobile-menu"][open]')
        .waitFor({ state: "visible", timeout: 5000 });
      break;
    case "open-drawer":
      await page.locator('[data-cy="main-nav-drawer"]').click();
      await page.waitForFunction(
        () => {
          const toggle = document.querySelector(
            "#main-nav-drawer",
          ) as HTMLInputElement | null;
          const side = document.querySelector<HTMLElement>(".drawer-side");
          const panel = side?.querySelector<HTMLElement>(":scope > ul");
          if (!toggle?.checked || !side || !panel) return false;
          const sideStyle = getComputedStyle(side);
          if (
            sideStyle.visibility !== "visible" ||
            Number(sideStyle.opacity) !== 1
          ) {
            return false;
          }
          const rect = panel.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left >= -1 &&
            rect.right <= window.innerWidth + 1
          );
        },
        { timeout: 5000 },
      );
      await page
        .locator(".drawer-side")
        .waitFor({ state: "visible", timeout: 5000 });
      break;
    case "open-avatar-menu":
      await page.locator('[data-cy="avatar-menu-trigger"]').click();
      await page
        .locator('[data-cy="avatar-menu"]')
        .waitFor({ state: "visible", timeout: 5000 });
      break;
    case "search-results": {
      const input = page.locator('input[name="search"]');
      await input.waitFor({ state: "visible", timeout: 5000 });
      await input.fill(setup.query ?? "matrix");
      break;
    }
    case "reveal-card-actions": {
      const card = page.locator('[data-ux-card][tabindex="0"]').first();
      await card.waitFor({ state: "visible", timeout: 5000 });
      await card.focus();
      break;
    }
    case "scroll-to-bottom":
      await page.evaluate(() => {
        window.scrollTo(
          0,
          Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight,
          ),
        );
      });
      await page.waitForFunction(
        () =>
          Math.ceil(window.scrollY + window.innerHeight) >=
          document.documentElement.scrollHeight - 1,
        { timeout: 5000 },
      );
      break;
    case "watch-list-hash":
      break;
  }
}

for (const viewport of UX_VIEWPORT_DEFINITIONS) {
  test(`ux audit at ${viewport.id}`, async ({
    harness,
    trackedPages,
  }, testInfo) => {
    const runtime = loadRuntime();
    const baseOrigin = new URL(runtime.baseURL).origin;
    const viewportId = viewport.id as UxViewportId;
    const hasTouch = isTouchViewport(viewportId);
    const contextOptions = {
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch,
    };
    const pages = new Map<UxRole, Page>();
    const failures = new Map<Page, string[]>();
    const assetSnapshot = new Map<Page, number>();

    async function getPage(role: UxRole): Promise<Page> {
      const existing = pages.get(role);
      if (existing) return existing;
      const session =
        role === "guest"
          ? await harness.guest({ contextOptions })
          : await harness.asUser(role, { contextOptions });
      const page = session.page;
      const failed: string[] = [];
      failures.set(page, failed);
      assetSnapshot.set(page, 0);
      page.on("response", (response) => {
        const type = response.request().resourceType();
        if (!["script", "stylesheet", "image", "font"].includes(type)) return;
        let origin: string;
        try {
          origin = new URL(response.url()).origin;
        } catch {
          return;
        }
        if (origin !== baseOrigin) return;
        if (response.status() >= 400) failed.push(response.url());
      });
      page.on("requestfailed", (request) => {
        if (request.failure()?.errorText?.includes("ERR_ABORTED")) return;
        const type = request.resourceType();
        if (!["script", "stylesheet", "image", "font"].includes(type)) return;
        let origin: string;
        try {
          origin = new URL(request.url()).origin;
        } catch {
          return;
        }
        if (origin !== baseOrigin) return;
        failed.push(request.url());
      });
      pages.set(role, page);
      return page;
    }

    const checks = [];
    try {
      for (const entry of entriesForViewport(viewportId)) {
        const page = await getPage(entry.role);
        const beforeIssues = new Map(
          trackedPages.map((tracked) => [tracked, tracked.issues.length]),
        );
        const beforeAssetCount = failures.get(page)?.length ?? 0;
        const violations: UxViolation[] = [];
        let documentStatus = 0;
        let skipGeometry = false;
        const modal = Boolean(entry.closeTo);
        const invariantInput: UxInvariantInput = {
          entryId: entry.id,
          viewportId,
          hasTouch,
          modal,
        };

        try {
          const response = await navigateEntry(page, entry.path);
          documentStatus = response?.status() ?? 0;
          const statusIssue = statusViolation(
            entry,
            viewportId,
            documentStatus,
          );
          if (statusIssue) {
            violations.push(statusIssue);
            skipGeometry = true;
          } else {
            await waitForHydration(page);
            if (entry.setup?.kind === "reveal-card-actions" && hasTouch) {
              violations.push(
                ...(await collectHiddenHoverViolations(page, invariantInput)),
              );
            }
            await applySetup(page, entry);
            const contentIssues = await waitForRequiredContent(
              page,
              entry,
              viewportId,
            );
            if (contentIssues.length > 0) {
              violations.push(...contentIssues);
              skipGeometry = true;
            }
          }
        } catch (error) {
          violations.push({
            entryId: entry.id,
            viewportId,
            invariant: "route-load",
            target: "runner",
            message: error instanceof Error ? error.message : String(error),
          });
          skipGeometry = true;
        }

        if (!skipGeometry) {
          await waitForVisibleImages(page);
          violations.push(
            ...(await collectPageInvariants(page, invariantInput)),
          );
          if (entry.closeTo) {
            const dialog = await collectDialogInvariants(
              page,
              entry,
              viewportId,
            );
            violations.push(...dialog.violations);
          }
        }

        const allNewIssues = trackedPages.flatMap((tracked) => {
          const start = beforeIssues.get(tracked) ?? 0;
          return tracked.issues.slice(start).map((issue, offset) => ({
            tracked,
            issue,
            index: start + offset,
          }));
        });
        const failedUrls = (failures.get(page) ?? []).slice(beforeAssetCount);
        const diagnostics = (
          await import("./ux/diagnostics")
        ).consumeExpectedDiagnostics(entry, allNewIssues, {
          viewportId,
          pagePath: new URL(page.url()).pathname,
          documentStatus,
          failedSubresourceUrls: failedUrls,
        });
        violations.push(...diagnostics.violations);
        for (const url of failedUrls) {
          violations.push({
            entryId: entry.id,
            viewportId,
            invariant: "images-assets",
            target: url,
            message: `same-origin subresource failed: ${url}`,
          });
        }

        checks.push({ entryId: entry.id, viewportId, violations });
      }
    } finally {
      writeUxChecks(testInfo, checks);
    }

    const classification = classifyViolations(
      checks.flatMap((check) => check.violations),
      UX_BASELINES,
    );
    expect(
      classification.unbaselined,
      JSON.stringify(classification.unbaselined, null, 2),
    ).toEqual([]);
    expect(checks).toHaveLength(entriesForViewport(viewportId).length);
    expect(UX_MANIFEST.length).toBe(60);
  });
}
