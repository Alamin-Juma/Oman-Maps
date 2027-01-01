/**
 * E2E (browser + real API + Postgres): a child's words leave the phone only for a second look, and
 * then without names, numbers, links or emails (docs/briefs/private-answers.md).
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openChild } from "../support/children.js";
import { writeInstead } from "../support/explanation.js";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const AMANI = ["lion", "mango", "drum"];

describe.skipIf(!(await databaseReachable()))("E2E (browser): private answers", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";
  let token = "";

  beforeAll(async () => {
    api = await startApi();
    const reg = await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-${randomUUID()}@example.com`, password: "a long enough password" });
    token = reg.body.token;
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
    for (const [nickname, picturePin] of [["Amani", AMANI], ["Baraka", ["sun", "fish", "ball"]]] as const) {
      await call(api.url, "POST", "/v1/profiles", { nickname, grade: 5, picturePin }, token);
    }
    outDir = mkdtempSync(join(tmpdir(), "dunialab-private-"));
    const previous = { NODE_ENV: process.env.NODE_ENV, VITE_API_URL: process.env.VITE_API_URL, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
    Object.assign(process.env, { NODE_ENV: "production", VITE_API_URL: api.url, VITE_ALLOW_DRAFT_CONTENT: "true" });
    try {
      await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
    } finally {
      for (const [k, v] of Object.entries(previous)) {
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

  async function atExplanation() {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    await context.addInitScript((t) => localStorage.setItem("dunialab.token", t), token);
    const page = await context.newPage();
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/v1/explanations/check")) sent.push(r.postDataJSON().answer);
    });
    await page.goto(web.resolvedUrls!.local[0]!);
    const option = page.getByRole("option", { name: /Amani/ });
    await expect.poll(() => option.count(), { timeout: 10_000 }).toBe(1);
    await openChild(page, (await option.getAttribute("value"))!, AMANI);
    await page.getByRole("button", { name: /The map is broken!/ }).click();
    for (const a of ["The title", "In the key", "The compass"]) await page.locator(".choices").getByRole("button", { name: a, exact: true }).click();
    await writeInstead(page);
    return { page, sent, box: page.getByPlaceholder("Write your explanation..."), check: page.getByRole("button", { name: "Check my answer" }) };
  }

  it("sends a second look without the family's names, the number or the link; then an answer the phone accepts is not sent at all", async () => {
    const { page, sent, box, check } = await atExplanation();
    const written = "Baraka and amani got lost, call 0712 345 678 or www.example.com";
    await box.fill(written);
    expect(await box.inputValue()).toBe(written); // the screen shows what the child wrote
    await check.click();
    await page.getByText(/^💡/).waitFor();
    expect(sent).toEqual(["[removed] and [removed] got lost, call [removed] or [removed]"]);

    await box.fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
    await check.click();
    await page.getByText("Great explanation!").waitFor();
    expect(sent).toHaveLength(1);
    await page.context().close();
  });

  it("asks for 40 words or fewer, and waits", async () => {
    const { page, sent, box, check } = await atExplanation();
    await box.fill(Array(41).fill("lost").join(" "));
    await page.getByText("Use 40 words or fewer. You have 41.").waitFor();
    expect(await check.isDisabled()).toBe(true);
    await box.fill(Array(40).fill("lost").join(" "));
    await expect.poll(() => page.getByText(/Use 40 words/).count()).toBe(0);
    await check.click();
    await expect.poll(() => sent.length).toBe(1);
    await page.context().close();
  });
});
