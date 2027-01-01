import type { Page, Response } from "@playwright/test";

export async function navigateEntry(
  page: Page,
  entryPath: string,
): Promise<Response | null> {
  if (entryPath.includes("#")) {
    await page.goto("about:blank");
  }
  return page.goto(entryPath);
}
