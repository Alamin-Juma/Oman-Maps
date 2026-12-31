/**
 * E2E (browser + real API + Postgres): the web app reopens with no connection (durable learning, Part C;
 * ADR-0011; findings register P2 and T2, "the offline journey never goes offline").
 *
 * Load once online; cut the network; RELOAD; play a whole mission; reload again offline; reconnect;
 * the parent signs up, adds the child and syncs; the report shows the play. Then a new build replaces
 * the old offline copy without losing anything waiting to sync.
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeInstead } from "../support/explanation.js";
import { databaseReachable, startApi, type RunningApi } from "../support/server.js";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const reachable = await databaseReachable();

async function playBrokenMap(page: Page) {
  await page.getByRole("button", { name: /The map is broken!/ }).click();
  await page.getByRole("button", { name: "The title", exact: true }).click();
  await page.getByRole("button", { name: "In the key", exact: true }).click();
  await page.getByRole("button", { name: "The compass", exact: true }).click();
  await writeInstead(page);
  await page.getByPlaceholder("Write your explanation...").fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect.poll(() => page.getByText("Mission complete!").isVisible()).toBe(true);
  await page.getByRole("button", { name: "Back to missions" }).click();
}

const offlineReady = (page: Page) => page.evaluate(() => !!navigator.serviceWorker?.controller);
const skill = (page: Page) => page.locator(".side .skills li", { hasText: "Knows the parts of a map" }).first();

describe.skipIf(!reachable)("E2E (browser): the app reopens offline", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  async function buildApp(banner = "") {
    const saved = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT, VITE_API_URL: process.env.VITE_API_URL };
    process.env.VITE_API_URL = api.url;
    process.env.VITE_ALLOW_DRAFT_CONTENT = "true"; // the only pack is a draft: a rehearsal build (S1)
    process.env.NODE_ENV = "production";
    try {
      // A different build: one extra emitted file changes the shell's contents, so its version too.
      const mark = { name: "e2e-build-mark", generateBundle(this: { emitFile: (f: { type: "asset"; fileName: string; source: string }) => void }) { if (banner) this.emitFile({ type: "asset", fileName: "build-mark.txt", source: banner }); } };
      await build({ root: WEB_ROOT, mode: "production", logLevel: "error", plugins: [mark], build: { outDir, emptyOutDir: true } });
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }

  beforeAll(async () => {
    api = await startApi();
    outDir = mkdtempSync(join(tmpdir(), "dunialab-offline-"));
    await buildApp();
    web = await preview({ root: WEB_ROOT, logLevel: "error", build: { outDir }, preview: { port: 0, host: "127.0.0.1" } });
    browser = await chromium.launch();
  }, 180_000);

  afterAll(async () => {
    await browser?.close();
    await web?.close();
    await api?.stop();
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  it("loads once, reopens with no connection, plays, and syncs when the connection is back", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await expect.poll(() => page.getByText("✓ Ready offline").isVisible(), { timeout: 20_000 }).toBe(true);
    await expect.poll(() => offlineReady(page)).toBe(true);

    // No connection from here on.
    await context.setOffline(true);
    await page.reload();
    await expect.poll(() => page.getByRole("button", { name: /The map is broken!/ }).isVisible()).toBe(true);
    await playBrokenMap(page);
    await expect.poll(() => skill(page).textContent()).toContain("Practising");

    // Closed and reopened, still offline: the progress is still there.
    await page.reload();
    await expect.poll(() => skill(page).textContent()).toContain("Practising");

    // The connection comes back: sign up, add the child, sync, report.
    await context.setOffline(false);
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByPlaceholder("email").fill(`e2e-offline-${randomUUID()}@example.com`);
    await page.getByPlaceholder(/password/).fill("a long enough password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("checkbox").check();
    await page.getByPlaceholder("Child's nickname").fill("Amani");
    for (const pic of ["lion", "mango", "drum"]) await page.getByRole("button", { name: pic, exact: true }).click();
    await page.getByRole("button", { name: "Add child" }).click();
    await page.getByRole("button", { name: /Sync now \(4\)/ }).click();
    await expect.poll(() => page.getByText(/Synced: 4 new/).isVisible()).toBe(true);
    await page.getByRole("button", { name: "Weekly report" }).click();
    await expect.poll(() => page.locator(".report .skills li", { hasText: "Knows the parts of a map" }).textContent()).toContain("practising");
    await context.close();
  }, 120_000);

  it("a new build replaces the old offline copy, keeping what is waiting to sync", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await expect.poll(() => offlineReady(page), { timeout: 20_000 }).toBe(true);
    await playBrokenMap(page); // four answers waiting to sync
    const before = await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("dunialab-shell-")));
    expect(before).toHaveLength(1);

    await buildApp("/* a newer build */");
    await page.reload(); // online: the newer build and its worker arrive
    // One condition: exactly one shell cache, and it is the new one. The new worker installs, activates
    // and removes the old cache in about 5 s here (measured), so 20 s is the bound, not a sleep.
    const shellCaches = () => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("dunialab-shell-")));
    await expect.poll(async () => {
      const now = await shellCaches();
      return now.length === 1 && now[0] !== before[0];
    }, { timeout: 20_000 }).toBe(true);

    await context.setOffline(true);
    await page.reload();
    await expect.poll(() => skill(page).textContent()).toContain("Practising"); // the answers are still here
    await context.close();
  }, 180_000);
});
