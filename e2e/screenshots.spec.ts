import { expect, test } from "@playwright/test";

// Regenerates the README screenshots. Opt-in (SCREENSHOTS=1) because it loads
// real map tiles, which the rest of the suite never does.
test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to refresh docs/images");

for (const scheme of ["light", "dark"] as const) {
  for (const [name, width, height] of [
    ["desktop", 1440, 900],
    ["phone", 360, 780],
  ] as const) {
    test(`${scheme} ${name}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: name === "phone" ? 2 : 1, hasTouch: name === "phone" });
      const page = await context.newPage();
      const out = (screen: string) => `docs/images/${screen}-${name}-${scheme}.png`;
      await page.goto("/");
      await page.screenshot({ path: out("landing") });
      await page.getByRole("button", { name: "Plan three days in Jaipur" }).click();
      await page.waitForURL(/\/trip\//);
      await expect(page.locator(".stop:visible").first()).toBeVisible();
      if (name === "phone") {
        if (scheme === "light") await page.screenshot({ path: out("editor-welcome") });
        await page.getByRole("button", { name: "Got it" }).click();
        await page.getByRole("button", { name: /^Day 2/ }).click();
        await page.screenshot({ path: out("editor") });
        await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Places" }).click();
        await page.screenshot({ path: out("places") });
        await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Map & budget" }).click();
        await page.locator(".leaflet-tile-loaded").first().waitFor({ timeout: 15_000 }).catch(() => {});
        await page.waitForTimeout(1500);
        await page.screenshot({ path: out("map") });
      } else {
        await page.locator(".leaflet-tile-loaded").first().waitFor({ timeout: 15_000 }).catch(() => {});
        await page.waitForTimeout(1500);
        await page.screenshot({ path: out("editor") });
      }
      const share = await page.locator("#share").inputValue();
      await page.goto(share);
      await page.screenshot({ path: out("share"), fullPage: false });
      await context.close();
    });
  }
}
