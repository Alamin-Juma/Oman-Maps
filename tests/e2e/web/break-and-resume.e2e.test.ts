/**
 * E2E (browser): a gentle break after about 20 minutes of play, and carrying on from the same question
 * (docs/briefs/break-and-resume.md; findings register R6). Production build, no server.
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

const onMap = (page: Page, name: string) => page.locator("svg.map").getByRole("button", { name, exact: true });
const choose = (page: Page, name: string) => page.locator(".choices").getByRole("button", { name, exact: true }).click();
const start = (page: Page, name: RegExp) => page.getByRole("button", { name }).click();
describe("E2E (browser): a gentle break, and carrying on", () => {
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-break-"));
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

  const events = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("dunialab.events.v1") ?? "[]") as Array<{ event: { taskId: string; kind: string } }>).map((s) => `${s.event.taskId}:${s.event.kind}`));
  const progress = (page: Page) => page.locator(".mission-head .progress").innerText();
  const explain = async (page: Page, text: string) => {
    await writeInstead(page);
    await page.getByPlaceholder("Write your explanation...").fill(text);
    await page.getByRole("button", { name: "Check my answer" }).click();
  };
  const carryOn = (page: Page, n: number) => page.getByRole("button", { name: new RegExp(`The map is broken!.*Carry on: question ${n} of 4`) });

  it("closed in the middle and reopened offline, the mission carries on, and nothing is saved twice", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 20_000 }).toBe(true);
    await context.setOffline(true);
    expect(await page.getByText(/Carry on/).count()).toBe(0); // nothing begun
    await start(page, /The map is broken!/);
    await choose(page, "The title");
    await choose(page, "In the key");
    await expect.poll(() => events(page)).toHaveLength(2);

    await page.reload();
    await carryOn(page, 3).click();
    expect(await progress(page)).toBe("3 / 4");
    await choose(page, "The compass");
    await explain(page, "I do not know");
    const hint = await page.locator(".banner.try").innerText();

    await page.reload(); // with a hint on the screen
    await carryOn(page, 4).click();
    expect(await page.locator(".banner.try").innerText()).toBe(hint);
    await explain(page, "I do not know");
    await page.locator(".choices").waitFor();
    await expect.poll(() => events(page)).toHaveLength(4);

    await page.reload(); // after a wrong explanation, before its follow-up
    await carryOn(page, 4).click();
    await choose(page, "The key explains symbols; the scale shows real distance");
    await page.getByRole("heading", { name: /Mission complete/ }).waitFor();
    await expect.poll(() => events(page)).toEqual(["m1-t1-title:choice", "m1-t2-key:choice", "m1-t3-compass:choice", "m1-t4-explain:explain", "m1-t4-followup:follow-up"]);
    await page.getByRole("button", { name: "Back to missions" }).click();
    expect(await page.getByText(/Carry on/).count()).toBe(0); // finished
    await context.close();
  }, 60_000);

  it("starting again is always possible, and leaving at once keeps the old place", async () => {
    const page = await browser.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await start(page, /The map is broken!/);
    await choose(page, "The title");
    await page.getByRole("button", { name: /Exit/ }).click();
    await page.getByRole("button", { name: "Start again: The map is broken!" }).click();
    expect(await progress(page)).toBe("1 / 4");
    await page.getByRole("button", { name: /Exit/ }).click();
    await carryOn(page, 2).click();
    expect(await progress(page)).toBe("2 / 4");
    await page.close();
  });

  describe("after 20 minutes of play", () => {
    const START = Date.parse("2027-01-11T07:00:00Z");
    const rest = (page: Page) => page.getByRole("region", { name: "Time for a rest!" });
    /** Touch the map title once a minute, from one minute to another. */
    async function playFor(page: Page, from: number, to: number, target = page.locator(".map-title")) {
      for (let m = from; m <= to; m++) {
        await page.clock.setFixedTime(new Date(START + m * 60_000));
        await target.click();
      }
    }
    async function open() {
      const page = await browser.newPage();
      await page.clock.setFixedTime(new Date(START));
      await page.goto(web.resolvedUrls!.local[0]!);
      await page.getByRole("heading", { name: "Missions" }).waitFor();
      return page;
    }

    it("suggests a rest between questions, never during one; the child can go on, and is asked again later", async () => {
      const page = await open();
      await start(page, /The map is broken!/);
      await playFor(page, 0, 21);
      expect(await rest(page).count()).toBe(0); // the question on the screen comes first
      expect(await progress(page)).toBe("1 / 4");
      await choose(page, "The title");
      await rest(page).waitFor();
      expect(await page.locator(".banner").isVisible()).toBe(true); // the answer's feedback is still there
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe("Time for a rest!");
      await page.getByRole("button", { name: "Keep playing" }).click();
      expect(await progress(page)).toBe("2 / 4"); // at once

      await choose(page, "In the key");
      expect(await rest(page).count()).toBe(0);
      expect(await progress(page)).toBe("3 / 4");
      await page.getByRole("button", { name: /Exit/ }).click();
      await playFor(page, 22, 30);
      expect(await rest(page).count()).toBe(0);
      await playFor(page, 31, 31);
      await rest(page).waitFor(); // ten more minutes: this time in the missions list
      await page.close();
    });

    it("a break keeps the place, and a real rest starts the count again", async () => {
      const page = await open();
      await start(page, /The map is broken!/);
      await playFor(page, 0, 20);
      await choose(page, "The title");
      await page.getByRole("button", { name: "Take a break" }).click();
      await page.getByText("Enjoy your rest!").waitFor();
      expect(await page.getByRole("button", { name: /Compass quest/ }).isEnabled()).toBe(true); // never locked out

      await page.clock.setFixedTime(new Date(START + 32 * 60_000));
      await carryOn(page, 2).click();
      await choose(page, "In the key");
      await playFor(page, 33, 45);
      expect(await rest(page).count()).toBe(0); // 13 minutes since the rest
      await page.close();
    });

    it("lets a child finish when one question is left, and a parent's own taps are not play", async () => {
      const page = await open();
      await start(page, /The map is broken!/);
      await choose(page, "The title");
      await choose(page, "In the key");
      await playFor(page, 0, 20);
      await choose(page, "The compass");
      expect(await progress(page)).toBe("4 / 4"); // no break before the last question
      await page.close();

      const parent = await open();
      await playFor(parent, 0, 25, parent.getByPlaceholder("email"));
      expect(await rest(parent).count()).toBe(0);
      await parent.close();
    });
  });
});
