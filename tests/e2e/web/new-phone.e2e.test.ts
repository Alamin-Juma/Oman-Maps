/**
 * E2E (browser + real API + Postgres): a parent signs in on a new phone and the child's progress is
 * there (durable learning, Part B; findings register R5).
 *
 * Phone A: a child plays as a guest; the parent signs up, adds the child and syncs. Phone B (a fresh
 * browser, nothing stored): the parent signs in and picks the child. Positive control: before that,
 * phone B shows the skill as not started.
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tapPictures } from "../support/children.js";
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

describe.skipIf(!reachable)("E2E (browser): a new phone recovers the child's progress", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    api = await startApi();
    outDir = mkdtempSync(join(tmpdir(), "dunialab-newphone-"));
    const saved = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT, VITE_API_URL: process.env.VITE_API_URL };
    process.env.VITE_API_URL = api.url;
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
    await api?.stop();
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  it("plays and syncs on phone A; phone B shows the same progress and sends nothing again", async () => {
    const email = `e2e-newphone-${randomUUID()}@example.com`;
    const password = "a long enough password";
    const skill = (page: Page) => page.locator(".side .skills li", { hasText: "Knows the parts of a map" });

    // Phone A
    const a = await browser.newContext();
    const pa = await a.newPage();
    await pa.goto(web.resolvedUrls!.local[0]!);
    await playBrokenMap(pa);
    await pa.getByRole("button", { name: "Create an account" }).click();
    await pa.getByPlaceholder("email").fill(email);
    await pa.getByPlaceholder(/password/).fill(password);
    await pa.getByRole("button", { name: "Create account" }).click();
    await pa.getByRole("checkbox").check();
    await pa.getByPlaceholder("Child's nickname").fill("Amani");
    for (const pic of ["lion", "mango", "drum"]) await pa.getByRole("button", { name: pic, exact: true }).click();
    await pa.getByRole("button", { name: "Add child" }).click();
    await pa.getByRole("button", { name: /Sync now \(4\)/ }).click();
    await expect.poll(() => pa.getByText(/Synced: 4 new/).isVisible()).toBe(true);
    await a.close();

    // Phone B: nothing stored yet
    const b = await browser.newContext();
    const pb = await b.newPage();
    await pb.goto(web.resolvedUrls!.local[0]!);
    await expect.poll(() => skill(pb).first().textContent()).toContain("Not started"); // positive control
    await pb.getByPlaceholder("email").fill(email);
    await pb.getByPlaceholder(/password/).fill(password);
    await pb.getByRole("button", { name: "Sign in" }).click();
    const child = pb.getByRole("combobox", { name: "Child" });
    await expect.poll(() => child.locator("option", { hasText: "Amani" }).count()).toBe(1);
    await child.selectOption({ label: "Amani (Grade 5)" });
    await tapPictures(pb, ["lion", "mango", "drum"]);

    await expect.poll(() => pb.getByText(/4 answers brought back from other phones/).isVisible(), { timeout: 15_000 }).toBe(true);
    await expect.poll(() => skill(pb).first().textContent()).toContain("Practising");
    expect(await pb.getByRole("button", { name: /Sync now \(0\)/ }).isVisible()).toBe(true);
    await b.close();
  }, 120_000);
});
