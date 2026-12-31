/**
 * E2E (browser): what a child learned comes back as a quick review (docs/briefs/spaced-review.md;
 * findings register P1). A child plays two missions; the next day the phone has NO connection, and the
 * app opens with a review of both skills, plays it, and schedules the next one.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { writeInstead } from "../support/explanation.js";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const MONDAY = "2027-01-11T07:00:00Z";
const TUESDAY = "2027-01-12T07:00:00Z";

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();
const card = (page: Page) => page.getByRole("region", { name: "Quick review" });

async function playBothMissions(page: Page) {
  await page.getByRole("button", { name: /The map is broken!/ }).click();
  for (const answer of ["The title", "In the key", "The compass"]) await click(page, answer);
  await writeInstead(page);
  await page.getByPlaceholder("Write your explanation...").fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
  await click(page, "Check my answer");
  await click(page, "Back to missions");

  await page.getByRole("button", { name: /Expedition: the mountains/ }).click();
  const onMap = (name: string) => page.locator("svg.map").getByRole("button", { name, exact: true }).click();
  await onMap("Mount Kenya");
  await page.locator(".choices").getByRole("button", { name: "Mount Kenya", exact: true }).click();
  await onMap("Mount Elgon");
  await writeInstead(page);
  await page.getByPlaceholder("Write your explanation...").fill("Mount Kenya is very high so it is much colder than the coast");
  await click(page, "Check my answer");
  await click(page, "Back to missions");
}

const saved = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("dunialab.events.v1") ?? "[]") as Array<{ event: { skillId: string; context: string } }>).map((s) => s.event));

describe("E2E (browser): a quick review, the next day, offline", () => {
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-review-"));
    const before = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
    process.env.VITE_ALLOW_DRAFT_CONTENT = "true"; // the only pack is a draft: a rehearsal build (S1)
    process.env.NODE_ENV = "production";
    try {
      await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
    } finally {
      for (const [k, v] of Object.entries(before)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    web = await preview({ root: WEB_ROOT, logLevel: "error", build: { outDir }, preview: { port: 0, host: "127.0.0.1" } });
    browser = await chromium.launch();
  }, 180_000);

  afterAll(async () => {
    await browser?.close();
    await web?.close();
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  it("offers nothing on the first day, then both skills the next day, and keeps what is left after an early exit", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(MONDAY));
    await page.goto(web.resolvedUrls!.local[0]!);
    await page.getByRole("heading", { name: "Missions" }).waitFor();
    expect(await card(page).count()).toBe(0); // a new child
    await playBothMissions(page);
    expect(await card(page).count()).toBe(0); // the same day

    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 20_000 }).toBe(true);
    await context.setOffline(true);
    await page.clock.setFixedTime(new Date(TUESDAY));
    await page.reload();

    await expect.poll(() => card(page).innerText()).toContain("2 things to remember today");
    expect(await page.getByRole("button", { name: /The map is broken!/ }).isVisible()).toBe(true); // missions stay available
    await card(page).getByRole("button", { name: "Start review" }).click();
    await expect.poll(() => page.locator(".mission-head .progress").innerText()).toBe("1 / 2");
    await page.locator("svg.map").getByRole("button", { name: "Mount Kenya", exact: true }).click(); // a question on the map
    await expect.poll(() => page.locator(".mission-head .progress").innerText()).toBe("2 / 2");
    await page.getByRole("button", { name: /Exit/ }).click();

    await expect.poll(() => card(page).innerText()).toContain("1 thing to remember today");
    await card(page).getByRole("button", { name: "Start review" }).click();
    await click(page, "The title");
    await page.getByRole("heading", { name: /Review done/ }).waitFor();
    expect(await page.locator(".side").innerText()).toContain("Next review: Friday 15 January");
    await click(page, "Back to missions");
    await page.getByRole("heading", { name: "Missions" }).waitFor();
    expect(await card(page).count()).toBe(0);

    const reviews = (await saved(page)).filter((e) => e.context === "review");
    expect(reviews.map((e) => e.skillId).sort()).toEqual(["features.mountains", "map.elements"]);
    await context.close();
  }, 90_000);

  it("speaks Kiswahili too", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("dunialab.guestId", "guest-sw");
      localStorage.setItem("dunialab.events.v1", JSON.stringify([{ packId: "ke.g5.sst.kenya-explorer", synced: false, event: { eventId: "sw-1", profileId: "guest-sw", skillId: "map.elements", taskId: "m1-t1-title", kind: "choice", correct: true, occurredAt: "2027-01-11T07:00:00Z", context: "mission" } }]));
    });
    await page.clock.setFixedTime(new Date(TUESDAY));
    await page.goto(web.resolvedUrls!.local[0]!);
    await click(page, "language");
    await expect.poll(() => page.getByRole("region", { name: "Marudio ya haraka" }).innerText()).toContain("Jambo 1 la kukumbuka leo");
    await context.close();
  }, 60_000);
});
