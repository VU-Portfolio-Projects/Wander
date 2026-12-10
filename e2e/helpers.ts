import { expect, type Page } from "@playwright/test";

/**
 * Tests never fetch real map tiles: OpenStreetMap's servers are run by
 * volunteers. Blocking them also exercises the "tiles failed" fallback.
 */
export async function blockTiles(page: Page) {
  await page.route(/tile\.openstreetmap\.org|basemaps|\{s\}/, (route) => route.abort());
}

/** Starts a fresh copy of the demo trip from the landing page and returns its edit URL. */
export async function startDemo(page: Page) {
  await blockTiles(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Plan three days in Jaipur" }).click();
  await page.waitForURL(/\/trip\/[\w-]+$/);
  await expect(page.locator(".stop:visible").first()).toBeVisible();
  return page.url();
}

export async function waitSaved(page: Page) {
  await expect(page.locator(".save-state")).toHaveText("Saved");
}
