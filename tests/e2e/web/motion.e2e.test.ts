/**
 * E2E (browser): motion that teaches (docs/briefs/motion.md), in the production build, offline-capable and
 * with no server. Movement is checked by what it does (where the map is, what is running), not by looks.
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
/** How far the map is zoomed right now: 1 is the whole map. */
const zoom = (page: Page) => page.locator("svg.map").evaluate((m) => new DOMMatrix(getComputedStyle(m).transform).a);
const running = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);

describe("E2E (browser): motion that teaches", () => {
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-motion-"));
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

  async function open(options: { reducedMotion?: "reduce"; day?: string } = {}) {
    const context = await browser.newContext(options.reducedMotion ? { reducedMotion: "reduce" } : {});
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (options.day) await page.clock.setFixedTime(new Date(options.day));
    await page.goto(web.resolvedUrls!.local[0]!);
    return { page, close: async () => { expect(errors).toEqual([]); await context.close(); } };
  }

  it.each(["en", "sw"])("tapping any part of a place's name, or its symbol, opens that place (%s)", async (locale) => {
    const { page, close } = await open({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 1400 }); // everything in view: closing a card must not scroll the map away
    if (locale === "sw") await page.getByRole("button", { name: "language" }).click();
    const names = await page.locator("svg.map .label").allTextContents();
    expect(names.length).toBeGreaterThan(5);
    const wrong: string[] = [];
    const tap = async (x: number, y: number, name: string, part: string) => {
      await page.mouse.click(x, y);
      const got = await page.locator(".fact strong").innerText({ timeout: 1_000 }).catch(() => "nothing");
      if (got !== name) wrong.push(`${name} (${part}) opened ${got}`);
      if (got !== "nothing") await page.locator(".fact").getByRole("button", { name: "×" }).click();
    };
    for (const name of names) {
      const words = (await page.locator("svg.map .label").nth(names.indexOf(name)).boundingBox())!;
      const middle = words.y + words.height / 2;
      await tap(words.x + 4, middle, name, "start of the name");
      await tap(words.x + words.width / 2, middle, name, "middle of the name");
      await tap(words.x + words.width - 4, middle, name, "end of the name");
      const symbol = (await onMap(page, name).locator(".hit").boundingBox())!;
      await tap(symbol.x + symbol.width / 2, symbol.y + symbol.height / 2, name, "symbol");
    }
    expect(wrong).toEqual([]);
    await close();
  }, 60_000);

  it("glides to the answer, comes back by itself, and never makes a quick child wait", async () => {
    const { page, close } = await open();
    const toMombasa = async (button: RegExp) => {
      await start(page, button);
      await page.locator(".choices button").first().click();
      await onMap(page, "Mombasa").click();
    };
    await toMombasa(/Compass quest/);
    await expect.poll(() => zoom(page)).toBeGreaterThan(1.9);
    await expect.poll(() => zoom(page), { timeout: 8000 }).toBe(1); // by itself

    await page.getByRole("button", { name: /Exit/ }).click();
    await toMombasa(/Start again: Compass quest/); // left in the middle, so carrying on is offered too
    await expect.poll(() => zoom(page)).toBeGreaterThan(1.2); // moving
    await page.locator(".choices button").first().click(); // answered mid-glide: it counts
    expect(await page.locator(".mission-head .progress").innerText()).toBe("4 / 4");
    await expect.poll(() => zoom(page), { timeout: 1500 }).toBe(1); // sooner than the glide's own return
    await close();
  });

  it("a wrong place wobbles, the right one is shown, and the whole map stays when the next question is on it", async () => {
    const { page, close } = await open();
    await start(page, /Expedition: lakes/);
    await onMap(page, "Lake Turkana").click(); // Lake Victoria was asked; the next question is on the map too
    expect(await page.locator(".feature.wobble").getAttribute("aria-label")).toBe("Lake Turkana");
    expect(await page.locator(".feature.reveal").getAttribute("aria-label")).toBe("Lake Victoria");
    expect(await page.locator(".banner.info").isVisible()).toBe(true);
    for (let i = 0; i < 6; i++) {
      expect(await zoom(page)).toBe(1);
      await page.waitForTimeout(150);
    }
    await close();
  });

  it("does not move in on Mount Kenya when the next question's answer is Mount Kenya", async () => {
    const { page, close } = await open();
    await start(page, /Expedition: the mountains/);
    await onMap(page, "Mount Kenya").click();
    await page.getByText("Which is the highest mountain in Kenya?").waitFor();
    for (let i = 0; i < 6; i++) {
      expect(await zoom(page)).toBe(1);
      await page.waitForTimeout(150);
    }
    await close();
  });

  it("the river draws itself along its real path, and leaving in the middle is clean", async () => {
    const { page, close } = await open();
    await onMap(page, "River Tana").click(); // exploring
    const flow = page.locator(".river-flow");
    const offset = () => flow.evaluate((e) => parseFloat(getComputedStyle(e).strokeDashoffset));
    // It starts gently: about a tenth is drawn after one second, which is also poll's default limit.
    await expect.poll(offset, { timeout: 4000 }).toBeLessThan(0.9);
    expect(await offset()).toBeGreaterThan(0); // still on its way
    expect((await flow.getAttribute("d"))!.split("L").length).toBeGreaterThan(100); // the traced river, not the sketch
    await expect.poll(offset, { timeout: 8000 }).toBe(0);

    await start(page, /Expedition: rivers/);
    await page.locator(".choices button").first().click();
    await onMap(page, "River Tana").click();
    await flow.waitFor({ state: "attached" });
    await page.getByRole("button", { name: /Exit/ }).click();
    await page.getByRole("heading", { name: "Missions" }).waitFor();
    expect(await flow.count()).toBe(0);
    await close();
  });

  it("with reduced motion everything is shown and nothing moves", async () => {
    const { page, close } = await open({ reducedMotion: "reduce" });
    await start(page, /Compass quest/);
    await page.locator(".choices button").first().click();
    await onMap(page, "Mombasa").click(); // the map would glide here
    await page.locator(".banner.good .tick").waitFor();
    expect(await page.locator(".feature.reveal").getAttribute("aria-label")).toBe("Mombasa");
    for (let i = 0; i < 5; i++) {
      expect(await running(page)).toBe(0);
      expect(await zoom(page)).toBe(1);
      await page.waitForTimeout(150);
    }
    await page.getByRole("button", { name: /Exit/ }).click();
    await onMap(page, "River Tana").click();
    expect(await page.locator(".river-flow").evaluate((e) => parseFloat(getComputedStyle(e).strokeDashoffset))).toBe(0); // whole at once
    expect(await running(page)).toBe(0);
    await close();

    const moving = await open(); // positive control: without the setting, the same tap does move
    await start(moving.page, /Expedition: the mountains/);
    await onMap(moving.page, "Mount Kenya").click();
    expect(await running(moving.page)).toBeGreaterThan(0);
    await moving.close();
  });

  it("mastering a skill is celebrated when it is earned, and not again after reopening", async () => {
    const { page, close } = await open({ day: "2027-01-11T07:00:00Z" });
    const moment = page.getByRole("region", { name: "Mastered!" });
    const play = async () => {
      await start(page, /The map is broken!/);
      for (const a of ["The title", "In the key", "The compass"]) await choose(page, a);
      await writeInstead(page);
      await page.getByPlaceholder("Write your explanation...").fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
      await page.getByRole("button", { name: "Check my answer" }).click();
      await page.getByRole("heading", { name: /Mission complete/ }).waitFor();
    };
    await play();
    expect(await moment.count()).toBe(0); // finished, but not mastered yet
    await page.getByRole("button", { name: "Back to missions" }).click();

    await page.clock.setFixedTime(new Date("2027-01-12T07:00:00Z"));
    await play();
    await expect.poll(() => moment.innerText()).toContain("Knows the parts of a map");
    await page.getByRole("button", { name: "Back to missions" }).click();

    await page.reload();
    await expect.poll(() => page.locator(".skills li", { hasText: "Knows the parts of a map" }).innerText()).toContain("Mastered");
    expect(await moment.count()).toBe(0);
    await play(); // already mastered: a normal finish
    expect(await moment.count()).toBe(0);
    await close();
  }, 60_000);
});
