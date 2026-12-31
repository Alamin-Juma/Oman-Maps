/** E2E (browser + real API + Postgres): Explorer challenges with no internet, and the parent's weekly card (docs/briefs/explorer-challenges.md, weekly-card.md). */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openChild } from "../support/children.js";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const AMANI = ["lion", "mango", "drum"];

describe.skipIf(!(await databaseReachable()))("E2E (browser): learning goes home", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";
  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-home-"));
    api = await startApi();
    const saved = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT, VITE_API_URL: process.env.VITE_API_URL };
    Object.assign(process.env, { NODE_ENV: "production", VITE_ALLOW_DRAFT_CONTENT: "true", VITE_API_URL: api.url });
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
  const challenges = (page: Page) => page.getByRole("region", { name: "Explorer challenges" });

  it("a child does a challenge with no internet; it is remembered, and is not counted as mastery", async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await page.getByText("✓ Ready offline").waitFor({ timeout: 20_000 });
    await context.setOffline(true);
    await challenges(page).getByRole("button", { name: /Make a valley and a lake/ }).click();
    await challenges(page).getByText("Take care:").waitFor();
    await challenges(page).getByText(/Do not go to a river/).waitFor();
    await challenges(page).getByRole("button", { name: "Back" }).click();
    expect(await challenges(page).getByText("✓ Done").count()).toBe(0); // reading it is not doing it
    await challenges(page).getByRole("button", { name: /Make a valley and a lake/ }).click();
    await challenges(page).getByRole("button", { name: "I did it!" }).click();
    await challenges(page).getByRole("button", { name: "On top of the hills" }).click(); // not what happened
    await challenges(page).getByText(/Water runs down to the lowest place/).waitFor();
    await challenges(page).getByText("Well done for doing it!").waitFor();
    await challenges(page).getByRole("button", { name: "Back" }).click();
    await page.reload();
    await challenges(page).getByRole("button", { name: /Make a valley and a lake.*✓ Done/ }).waitFor();
    expect(await challenges(page).getByText("✓ Done").count()).toBe(1);
    expect(await page.locator(".side .skills .status", { hasText: "Not started" }).count()).toBe(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await context.close();
  });

  it("the weekly card says what is not counted yet, then the week, and shares it without the child's name", async () => {
    const token = (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-card-${randomUUID()}@example.com`, password: "a long enough password" })).body.token;
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
    const amani = (await call<{ id: string }>(api.url, "POST", "/v1/profiles", { nickname: "Amani", grade: 5, picturePin: AMANI }, token)).body.id;
    const context = await browser.newContext();
    await context.addInitScript((t) => {
      localStorage.setItem("dunialab.token", t);
      const w = window as unknown as { shared: string[]; how: string };
      w.shared = [];
      Object.defineProperty(navigator, "share", { configurable: true, get: () => ((window as unknown as { how?: string }).how ? undefined : async ({ text }: { text: string }) => void w.shared.push(text)) });
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => { if (w.how === "nothing works") throw new Error("refused"); w.shared.push(text); } } });
    }, token);
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    await page.getByRole("combobox", { name: "Child" }).waitFor();
    await openChild(page, amani, AMANI);
    const report = page.getByRole("region", { name: "Weekly report" });
    await page.getByRole("button", { name: "Weekly report" }).click();
    await report.getByText("No missions this week. A new week is a new start.").waitFor();
    await report.getByText("Do this together (3 minutes)").waitFor();

    await page.getByRole("button", { name: /Compass quest/ }).click();
    await page.locator(".choices").getByRole("button", { name: "North", exact: true }).click();
    await page.getByRole("button", { name: /Exit/ }).click();
    await report.getByText("1 answer on this phone is not counted yet").waitFor();
    await page.getByRole("button", { name: "Sync now (1)" }).click();
    await page.getByText(/Synced: 1 new/).waitFor();
    await page.getByRole("button", { name: "Weekly report" }).click();
    await report.getByText("Still practising").waitFor();
    await report.getByText("Uses north, south, east and west on a map").waitFor();
    await report.getByText(/The sun comes up in the east/).waitFor(); // the activity follows what is being practised
    await report.getByText("This is practice in the app, not a school assessment.").waitFor();
    expect(await report.getByText(/not counted yet/).count()).toBe(0);

    await report.getByRole("button", { name: "Share" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared.length)).toBe(1);
    const text = await page.evaluate(() => (window as unknown as { shared: string[] }).shared[0]!);
    expect(text).toContain("The sun comes up in the east");
    expect(text).not.toContain("Amani");
    const set = (how: string) => page.evaluate((h) => void ((window as unknown as { how: string }).how = h), how);
    await set("cannot share");
    await report.getByRole("button", { name: "Share" }).click();
    await report.getByText("The text is copied. Paste it into WhatsApp or an SMS.").waitFor();
    await set("nothing works");
    await report.getByRole("button", { name: "Share" }).click();
    expect(await report.getByLabel("Copy this text:").inputValue()).toBe(text);
    await context.close();
  });
});
