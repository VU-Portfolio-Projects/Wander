import { expect, test } from "@playwright/test";
import { blockTiles, startDemo, waitSaved } from "./helpers";

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("plan a trip: fix the Sunday problem, save, share read-only", async ({ page, context }) => {
    const editUrl = await startDemo(page);

    // First visit explains the edit link, once.
    await expect(page.getByRole("region", { name: "About this trip" })).toContainText("This is your own copy");
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(page.getByRole("region", { name: "About this trip" })).toHaveCount(0);

    // The demo has one deliberate problem: Bapu Bazaar on a Sunday.
    const chip = page.locator(".chip-problem");
    await expect(chip).toBeVisible();
    await chip.click();
    const bapu = page.locator("#stop-bapu-bazaar");
    await expect(bapu).toBeFocused();
    await expect(bapu).toContainText("Closed on Sundays.");

    // Move it with the menu (keyboard model: first item focused, Escape returns focus).
    const more = page.getByRole("button", { name: "More options for Bapu Bazaar" });
    await more.click();
    await expect(page.getByRole("menuitem").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await more.click();
    await page.getByRole("menuitem", { name: "Move to day 3" }).click();
    await expect(page.getByText("No clashes")).toBeVisible();
    await expect(page.locator(".toast")).toContainText("Moved Bapu Bazaar to day 3.");
    await waitSaved(page);

    // Add a place from the library with the non-drag control.
    await page.getByLabel("Add Jaigarh Fort to a day").selectOption({ index: 2 });
    await page.getByRole("button", { name: "Add Jaigarh Fort" }).click();
    await expect(page.locator(".day").nth(2).locator("#stop-jaigarh-fort")).toBeVisible();
    // Ctrl+Z undoes it; add it again.
    await page.keyboard.press("Control+z");
    await expect(page.locator("#stop-jaigarh-fort")).toHaveCount(0);
    await page.getByLabel("Add Jaigarh Fort to a day").selectOption({ index: 2 });
    await page.getByRole("button", { name: "Add Jaigarh Fort" }).click();
    await waitSaved(page);

    // Survives a reload: it was saved to the database.
    await page.reload();
    await expect(page.locator(".day").nth(2).locator("#stop-bapu-bazaar")).toBeVisible();
    await expect(page.locator(".day").nth(2).locator("#stop-jaigarh-fort")).toBeVisible();
    // The welcome note stays dismissed for this trip.
    await expect(page.getByRole("region", { name: "About this trip" })).toHaveCount(0);


    // The share link is read-only and different from the edit link.
    const shareUrl = await page.locator("#share").inputValue();
    expect(shareUrl).not.toBe(editUrl);
    const viewer = await context.newPage();
    await viewer.goto(shareUrl);
    await expect(viewer.getByRole("heading", { level: 1 })).toHaveText("Three days in Jaipur");
    await expect(viewer.getByText("Read-only itinerary")).toBeVisible();
    await expect(viewer.locator("input, select, [role=menu]")).toHaveCount(0);
    const day3 = viewer.locator(".itin-day").nth(2);
    await expect(day3).toContainText("Bapu Bazaar");
    // The share id can't be used as an edit link.
    const res = await viewer.request.get(`/api/trips/${shareUrl.split("/").pop()}`);
    expect(res.status()).toBe(404);
  });

  test("two tabs can't silently overwrite each other", async ({ page, context }) => {
    const url = await startDemo(page);
    const other = await context.newPage();
    await blockTiles(other);
    await other.goto(url);

    await page.getByLabel("Trip name").fill("Changed in tab A");
    await waitSaved(page);

    await other.getByLabel("Trip name").fill("Changed in tab B");
    const banner = other.locator(".banner");
    await expect(banner).toContainText("changed in another tab");
    await other.getByRole("button", { name: "Use their version" }).click();
    await expect(other.getByLabel("Trip name")).toHaveValue("Changed in tab A");

    // Keep mine path: B edits again from the fresh version and wins.
    await other.getByLabel("Trip name").fill("Tab B again");
    await waitSaved(other);
    await page.reload();
    await expect(page.getByLabel("Trip name")).toHaveValue("Tab B again");
  });

  test("the map keeps the stops when tiles fail to load", async ({ page }) => {
    await startDemo(page);
    await expect(page.locator(".map-fallback")).toContainText("couldn't load");
    await expect(page.locator(".pin").first()).toBeVisible();
  });

  test("dragging a place onto a day adds it there", async ({ page }) => {
    await startDemo(page);
    const grip = page.getByRole("button", { name: "Drag Jaigarh Fort onto a day" });
    const target = page.locator(".day").nth(2).locator(".day-body");
    const g = (await grip.boundingBox())!;
    const t = (await target.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + 40, g.y + 20, { steps: 5 });
    await page.mouse.move(t.x + t.width / 2, t.y + 300, { steps: 15 });
    await page.mouse.up();
    await expect(page.locator(".day").nth(2).locator("#stop-jaigarh-fort")).toBeVisible();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });

  test("one panel and one day at a time, with tabs", async ({ page }) => {
    await startDemo(page);
    const tabs = page.getByRole("navigation", { name: "Sections" });
    await expect(tabs).toBeVisible();
    await expect(page.locator(".day:visible")).toHaveCount(1);
    await expect(page.getByRole("heading", { name: /Places in Jaipur/ })).toBeHidden();

    // Day 2 has the problem; the chip shows a count.
    await page.getByRole("button", { name: /^Day 2/ }).click();
    await expect(page.locator(".day:visible h3")).toContainText("Day 2");

    // The problem chip jumps to the stop.
    await page.locator(".chip-problem").click();
    await expect(page.locator("#stop-bapu-bazaar")).toBeFocused();

    // Places tab adds to the day on screen.
    await page.getByRole("button", { name: /^Day 3/ }).click();
    await tabs.getByRole("button", { name: "Places" }).click();
    await expect(page.locator(".board-wrap")).toBeHidden();
    await page.getByRole("button", { name: "Add Jaigarh Fort" }).click();
    await expect(page.locator(".toast")).toContainText("Added Jaigarh Fort to day 3.");
    await tabs.getByRole("button", { name: "Plan" }).click();
    await expect(page.locator(".day:visible #stop-jaigarh-fort")).toBeVisible();

    // Map and budget.
    await tabs.getByRole("button", { name: "Map & budget" }).click();
    await expect(page.getByRole("heading", { name: "Budget" })).toBeVisible();
    await expect(page.locator(".pin").first()).toBeVisible();

    // Nothing scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });

  test("trip settings fold away", async ({ page }) => {
    await startDemo(page);
    const toggle = page.getByRole("button", { name: "Trip settings" });
    await expect(page.getByLabel("People")).toBeHidden();
    await toggle.click();
    await page.getByLabel("People").fill("3");
    await waitSaved(page);
  });
});
