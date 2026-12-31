/**
 * E2E (browser): two tabs of the app on one phone never lose each other's answers
 * (durable learning, Part A; findings register R3, CR22).
 *
 * Two tabs of one browser share the same storage. Both play a whole mission at the same time; a third,
 * fresh tab must then see every answer from both. Each tab must have saved through the browser's
 * cross-tab lock (Web Locks): without it, the merge-on-write fallback still leaves a window.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { writeInstead } from "../support/explanation.js";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));

/**
 * Starts the mission from its first question. As soon as one tab has answered, the other offers "Carry on" and
 * "Start again" instead of the plain button, so which of the two is there depends on timing.
 */
const fromTheStart = (page: Page) => page.getByRole("button", { name: /^(The map is broken!\s*\d+ min|Start again: The map is broken!)$/ });

async function playBrokenMap(page: Page) {
  await fromTheStart(page).click();
  await page.getByRole("button", { name: "The title", exact: true }).click();
  await page.getByRole("button", { name: "In the key", exact: true }).click();
  await page.getByRole("button", { name: "The compass", exact: true }).click();
  await writeInstead(page);
  await page.getByPlaceholder("Write your explanation...").fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect.poll(() => page.getByText("Mission complete!").isVisible()).toBe(true);
}

const savedEvents = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("dunialab.events.v1") ?? "[]") as Array<{ event: { eventId: string } }>).map((s) => s.event.eventId));

describe("E2E (browser): two tabs on one phone", () => {
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-twotabs-"));
    const saved = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
    process.env.VITE_ALLOW_DRAFT_CONTENT = "true"; // the only pack is a draft: a rehearsal build (S1)
    process.env.NODE_ENV = "production";
    try {
      await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
    } finally {
      for (const [k, v] of Object.entries(saved)) {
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

  async function tabsOf(context: BrowserContext, count: number): Promise<Page[]> {
    const pages: Page[] = [];
    for (let i = 0; i < count; i++) {
      const page = await context.newPage();
      await page.goto(web.resolvedUrls!.local[0]!);
      pages.push(page);
    }
    return pages;
  }

  it("two tabs playing at the same time keep all eight answers, and both saved through the lock", async () => {
    const context = await browser.newContext();
    // Count the app's requests for the cross-tab lock in every tab.
    await context.addInitScript(() => {
      const w = window as unknown as { __lockRequests: number };
      w.__lockRequests = 0;
      const locks = navigator.locks;
      const real = locks.request.bind(locks) as (...args: unknown[]) => Promise<unknown>;
      (locks as unknown as { request: (...args: unknown[]) => Promise<unknown> }).request = (...args: unknown[]) => {
        w.__lockRequests++;
        return real(...args);
      };
    });
    const [one, two] = await tabsOf(context, 2);
    await Promise.all([playBrokenMap(one!), playBrokenMap(two!)]);

    const [fresh] = await tabsOf(context, 1);
    await expect.poll(async () => (await savedEvents(fresh!)).length, { timeout: 10_000 }).toBe(8);
    expect(new Set(await savedEvents(fresh!)).size).toBe(8);
    for (const tab of [one!, two!]) {
      expect(await tab.evaluate(() => (window as unknown as { __lockRequests: number }).__lockRequests)).toBeGreaterThan(0);
    }
    await context.close();
  }, 120_000);

  it("a tab closed in the middle of its saves does not stop the other tab", async () => {
    const context = await browser.newContext();
    const [one, two] = await tabsOf(context, 2);
    await fromTheStart(one!).click();
    await one!.getByRole("button", { name: "The title", exact: true }).click();
    await one!.close(); // closed with its saves possibly in flight: the browser releases its lock
    await playBrokenMap(two!);
    const [fresh] = await tabsOf(context, 1);
    await expect.poll(async () => (await savedEvents(fresh!)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(4);
    await context.close();
  }, 120_000);
});
