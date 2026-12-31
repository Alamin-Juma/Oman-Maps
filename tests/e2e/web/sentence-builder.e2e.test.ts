/** E2E (browser, no server): a child explains with word tiles, offline and in both languages (docs/briefs/sentence-builder.md). */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));

describe("E2E (browser): build a sentence", () => {
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";
  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-sentence-"));
    const saved = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
    Object.assign(process.env, { NODE_ENV: "production", VITE_ALLOW_DRAFT_CONTENT: "true" });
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

  async function atExplanation(): Promise<Page> {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await page.context().setOffline(true);
    await page.getByRole("button", { name: /The map is broken!/ }).click();
    for (const a of ["The title", "In the key", "The compass"]) await page.locator(".choices").getByRole("button", { name: a, exact: true }).click();
    return page;
  }
  const tile = (page: Page, name: string) => page.locator(".tiles").getByRole("button", { name, exact: true });
  const check = (page: Page) => page.getByRole("button", { name: "Check my sentence" });
  const explained = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("dunialab.events.v1") ?? "[]") as { event: { kind: string; correct: boolean } }[]).filter((s) => s.event.kind === "explain").map((s) => s.event.correct));

  it("a wrong tile gives one hint and keeps the right one; the finished sentence completes the mission", async () => {
    const page = await atExplanation();
    expect(await check(page).isDisabled()).toBe(true);
    await tile(page, "map title").click();
    await page.getByRole("button", { name: "Take back: map title" }).click(); // changed my mind
    await tile(page, "symbols").click();
    expect(await check(page).isDisabled()).toBe(true); // one blank is still empty
    await tile(page, "direction").click();
    await check(page).click();
    await page.getByText(/^💡 .*Think about a journey/).waitFor();
    await page.getByRole("button", { name: "Take back: symbols" }).waitFor(); // it was right, so it stays
    expect(await tile(page, "direction").isEnabled()).toBe(true); // it went back
    expect(await explained(page)).toEqual([]);

    // The same tiles in Kiswahili, half-way.
    await page.getByRole("button", { name: "language" }).click();
    await page.getByRole("button", { name: "Ondoa: alama" }).waitFor();
    await tile(page, "umbali").click();
    // Nothing runs off a small phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Angalia sentensi yangu" }).click();
    await page.getByText("Maelezo mazuri!").waitFor();
    await page.getByText("Kazi imekamilika! 🎉").waitFor();
    await expect.poll(() => explained(page)).toEqual([true]);
    await page.context().close();
  });

  it("wrong twice brings the question with choices; writing is one tap away, and back", async () => {
    const page = await atExplanation();
    await page.getByRole("button", { name: "I will write it myself" }).click();
    await page.getByPlaceholder("Write your explanation...").waitFor();
    await page.getByRole("button", { name: "Use the word tiles" }).click();
    for (const wrong of [["direction", "map title"], ["direction", "map title"]]) {
      for (const w of wrong) await tile(page, w).click();
      await check(page).click();
    }
    await page.getByText("Let's try this question instead.").waitFor();
    await page.getByText("Why do we need a key AND a scale on a map?").waitFor();
    await expect.poll(() => explained(page)).toEqual([false]);
    await page.context().close();
  });
});
