import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

// Guards against an unstyled production build: every behaviour test can pass
// while the CSS is missing.
test("the landing page is styled", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  expect(await h1.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(40);
  expect(await h1.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Big Shoulders");
});

test("the editor is styled: days are columns and stops are drawn to scale", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startDemo(page);
  const board = page.locator(".board");
  expect(await board.evaluate((el) => getComputedStyle(el).display)).toBe("grid");
  const fort = page.locator("#stop-amber-fort");
  const box = await fort.boundingBox();
  // Amber Fort is a 150-minute visit at 1.25 px a minute.
  expect(box!.height).toBeGreaterThan(150);
});
