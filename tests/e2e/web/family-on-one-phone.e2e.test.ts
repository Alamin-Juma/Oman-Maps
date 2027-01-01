/**
 * E2E (browser + real API + Postgres): several children on one phone, each behind their pictures, and a parent who can
 * delete a child or everything (docs/briefs/shared-phone.md, docs/briefs/delete-my-data.md; decisions D1, D5).
 */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openChild, tapPictures } from "../support/children.js";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const reachable = await databaseReachable();
const PASSWORD = "a long enough password";
const AMANI = ["lion", "mango", "drum"];
const BARAKA = ["sun", "fish", "ball"];

describe.skipIf(!reachable)("E2E (browser): a family on one phone", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-family-"));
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

  async function family() {
    const email = `e2e-family-${randomUUID()}@example.com`;
    const token = (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email, password: PASSWORD })).body.token;
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
    const add = async (nickname: string, picturePin: string[]) => (await call<{ id: string }>(api.url, "POST", "/v1/profiles", { nickname, grade: 5, picturePin }, token)).body.id;
    return { email, token, amani: await add("Amani", AMANI), baraka: await add("Baraka", BARAKA) };
  }
  async function open(token?: string) {
    const context = await browser.newContext();
    const page = await context.newPage();
    if (token) {
      // Once only: a later sign-out must not be undone by a reload.
      await context.addInitScript((t) => {
        if (!sessionStorage.getItem("prepared")) localStorage.setItem("dunialab.token", t);
        sessionStorage.setItem("prepared", "yes");
      }, token);
    }
    await page.goto(web.resolvedUrls!.local[0]!);
    return { context, page };
  }
  const card = (page: Page) => page.getByRole("region", { name: "Who is playing?" });
  const name = (page: Page, child: string) => card(page).getByRole("button", { name: child, exact: true });
  const playing = (page: Page, child: string) => page.getByText(`Playing: ${child}`);
  const settings = (page: Page) => page.getByText("Account and password").click();
  const saved = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  async function oneAnswer(page: Page) {
    await page.getByRole("button", { name: /Compass quest/ }).click();
    await page.locator(".choices button").first().click();
    await page.getByRole("button", { name: /Exit/ }).click();
  }

  it("a child added in the middle of a mission carries on from the same question, and a finished one does not start again", async () => {
    for (const answers of [["The title", "In the key"], ["The title", "In the key", "The compass", null]]) {
      const token = (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-guest-${randomUUID()}@example.com`, password: "a long enough password" })).body.token;
      const { context, page } = await open(token);
      await page.getByRole("button", { name: /The map is broken!/ }).click();
      for (const answer of answers) {
        if (answer) { await page.locator(".choices").getByRole("button", { name: answer, exact: true }).click(); continue; }
        await page.getByRole("button", { name: "I will write it myself" }).click();
        await page.locator("textarea").fill("Without a key I cannot tell what the symbols mean and without a scale I cannot work out the distance");
        await page.getByRole("button", { name: "Check my answer" }).click();
        await page.getByRole("heading", { name: /Mission complete/ }).waitFor();
      }
      const parent = page.locator("[data-parent-area]");
      await parent.getByRole("checkbox").check();
      await parent.getByPlaceholder("Child's nickname").fill("Amani");
      for (const picture of AMANI) await parent.getByRole("button", { name: picture, exact: true }).click();
      await parent.getByRole("button", { name: "Add child", exact: true }).click();
      await playing(page, "Amani").waitFor({ timeout: 10_000 });
      await parent.getByRole("button", { name: `Sync now (${answers.length})` }).waitFor();
      if (answers.length === 2) {
        await page.getByRole("button", { name: /The map is broken!.*Carry on: question 3 of 4/ }).click();
        await page.getByText("3 / 4").waitFor();
      } else expect(await page.getByText(/Carry on/).count()).toBe(0);
      await context.close();
    }
  }, 60_000);

  it("opens each child with their pictures, with no connection, and makes a guesser wait even after a reload", async () => {
    const f = await family();
    const { context, page } = await open(f.token);
    await page.clock.setFixedTime(new Date("2027-01-11T10:00:00Z"));
    await name(page, "Baraka").waitFor({ timeout: 10_000 });
    for (const [id, pictures] of [[f.amani, AMANI], [f.baraka, BARAKA]] as const) await openChild(page, id, pictures); // the server checks once
    await page.getByText("✓ Ready offline").waitFor({ timeout: 20_000 });

    await context.setOffline(true);
    await page.reload();
    await name(page, "Amani").click();
    await tapPictures(page, ["drum", "lion", "mango"]); // any order
    await playing(page, "Amani").waitFor();
    await oneAnswer(page);
    await page.getByText("Carry on: question 2 of 4").waitFor();

    await page.getByRole("button", { name: "Switch child" }).click();
    await name(page, "Amani").click();
    await tapPictures(page, BARAKA);
    await page.getByText("Not those pictures. Try again.").waitFor();
    await tapPictures(page, BARAKA);
    await page.getByText("Not those pictures. Try again.").waitFor();
    await tapPictures(page, BARAKA);
    await page.getByText(/Wait \d+ seconds, then try again/).waitFor();
    await page.reload();
    await name(page, "Amani").click();
    await tapPictures(page, AMANI); // right, but too soon
    await page.getByText(/Wait \d+ seconds, then try again/).waitFor();
    await page.clock.setFixedTime(new Date("2027-01-11T10:00:31Z"));
    await card(page).getByRole("button", { name: "Back" }).click();
    await name(page, "Amani").click();
    await tapPictures(page, AMANI);
    await playing(page, "Amani").waitFor();
    await page.getByText("Carry on: question 2 of 4").waitFor(); // her place was kept
    await context.close();
  }, 60_000);

  it("asks again after ten minutes out of sight, not after nine, and keeps the unfinished mission", async () => {
    const f = await family();
    const { context, page } = await open(f.token);
    await page.clock.setFixedTime(new Date("2027-01-11T10:00:00Z"));
    await name(page, "Amani").waitFor({ timeout: 10_000 });
    await openChild(page, f.amani, AMANI);
    await page.getByRole("button", { name: /Compass quest/ }).click();
    await page.locator(".choices button").first().click();
    const see = (state: string) => page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
    await see("hidden");
    await page.clock.setFixedTime(new Date("2027-01-11T10:09:00Z"));
    await see("visible");
    await page.getByRole("button", { name: /Exit/ }).waitFor(); // still playing
    await see("hidden");
    await page.clock.setFixedTime(new Date("2027-01-11T10:19:00Z"));
    await see("visible");
    await name(page, "Amani").click();
    expect(await page.locator(".mission-head").count()).toBe(0);
    await tapPictures(page, AMANI);
    await page.getByText("Carry on: question 2 of 4").waitFor();
    await context.close();
  }, 60_000);

  it("lets the parent, and only the parent, choose new pictures", async () => {
    const f = await family();
    const { context, page } = await open(f.token);
    await name(page, "Amani").click();
    await tapPictures(page, ["lion"]); // a first guess, then giving up
    await card(page).getByRole("button", { name: "Forgot the pictures?" }).click();
    await card(page).getByRole("button", { name: "Back" }).click();
    expect(await card(page).getByRole("button", { name: "lion", exact: true }).getAttribute("aria-pressed")).toBe("false"); // starts again
    await card(page).getByRole("button", { name: "Forgot the pictures?" }).click();
    const form = page.getByRole("region", { name: "Who is playing?" });
    await tapPictures(page, ["moon", "boat", "zebra"]);
    await form.getByLabel("Parent's password").fill("not the password");
    await form.getByRole("button", { name: "Save new pictures" }).click();
    await page.getByText("That password is not right. Nothing was changed.").waitFor();
    await form.getByLabel("Parent's password").fill(PASSWORD);
    await form.getByRole("button", { name: "Save new pictures" }).click();
    await playing(page, "Amani").waitFor();
    await page.getByRole("button", { name: "Switch child" }).click();
    await name(page, "Amani").click();
    await tapPictures(page, AMANI);
    await page.getByText("Not those pictures. Try again.").waitFor();
    await tapPictures(page, ["moon", "boat", "zebra"]);
    await playing(page, "Amani").waitFor();
    await context.close();
  }, 60_000);

  it("adds a second child, and asks the parent whose the answers without a name are", async () => {
    const { context, page } = await open();
    await oneAnswer(page);
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByPlaceholder("email").fill(`e2e-two-${randomUUID()}@example.com`);
    await page.getByPlaceholder(/password/).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    const add = async (child: string, pictures: string[]) => {
      await page.getByRole("checkbox").check();
      await page.getByPlaceholder("Child's nickname").fill(child);
      for (const p of pictures) await page.getByRole("button", { name: p, exact: true }).click();
      await page.getByRole("button", { name: "Add child" }).click();
      await playing(page, child).waitFor();
    };
    await add("Amani", AMANI); // the only child: the answer is hers
    await page.getByRole("button", { name: "Sync now (1)" }).waitFor();
    expect(await page.getByText(/promise about your child's data has changed/).count()).toBe(0); // she agreed a moment ago
    await page.getByRole("button", { name: "Add another child" }).click();
    expect(await page.getByRole("checkbox").isChecked()).toBe(false); // agreed for each child
    await add("Baraka", BARAKA);
    await page.getByRole("button", { name: "Sync now (0)" }).waitFor();

    await page.getByRole("button", { name: "Switch child" }).click();
    await oneAnswer(page); // nobody chosen
    await name(page, "Baraka").click();
    await tapPictures(page, BARAKA);
    await page.getByText("1 answer was given before a child was chosen. Whose are they?").waitFor();
    await page.getByRole("button", { name: "Sync now (0)" }).waitFor(); // not given to Baraka silently
    await page.getByRole("button", { name: "Baraka's" }).click();
    await page.getByRole("button", { name: "Sync now (1)" }).waitFor();
    expect(await page.getByText(/before a child was chosen/).count()).toBe(0);
    await context.close();
  }, 60_000);

  it("asks a family to agree again when the promise has changed, and then stops asking", async () => {
    const f = await family();
    const context = await browser.newContext();
    await context.addInitScript((t) => localStorage.setItem("dunialab.token", t), f.token);
    const page = await context.newPage();
    let agreed = false; // the policy version is a server setting; here only the first answer is changed
    await page.route("**/v1/consents/current", (route) => (agreed ? route.continue() : route.fulfill({ json: { policyVersion: "2026-11", givenAt: null } })));
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/v1/consents")) agreed = true;
    });
    await page.goto(web.resolvedUrls!.local[0]!);
    const notice = page.getByText(/promise about your child's data has changed/);
    await notice.waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: "I am the parent/guardian, and I agree" }).click();
    await expect.poll(() => notice.count()).toBe(0);
    expect(agreed).toBe(true);
    await settings(page);
    await page.getByText(/You agreed to our data promise on/).waitFor();
    await context.close();
  }, 60_000);

  it("deletes one child everywhere, only with the password and a connection; another phone says so and removes its copy", async () => {
    const f = await family();
    const other = await open(f.token);
    await name(other.page, "Amani").waitFor({ timeout: 10_000 });
    await openChild(other.page, f.amani, AMANI);
    await oneAnswer(other.page);

    const { context, page } = await open(f.token);
    await name(page, "Amani").waitFor();
    await openChild(page, f.amani, AMANI);
    await oneAnswer(page);
    expect(await saved(page)).toContain(f.amani); // positive control
    await settings(page);
    await page.getByRole("button", { name: "Delete Amani's data" }).click();
    const password = page.getByLabel("Your password");
    const forEver = page.getByRole("button", { name: "Delete for ever" });
    await password.fill("not the password");
    await forEver.click();
    await page.getByText("That password is not right. Nothing was changed.").waitFor();
    await context.setOffline(true);
    await password.fill(PASSWORD);
    await forEver.click();
    await page.getByText(/cannot reach DuniaLab/).waitFor();
    expect(await saved(page)).toContain(f.amani);
    await context.setOffline(false);
    await forEver.click();
    await page.getByText("Amani's data is deleted.").waitFor();
    await expect.poll(async () => (await saved(page)).includes(f.amani)).toBe(false);
    expect(await name(page, "Amani").count()).toBe(0);
    await name(page, "Baraka").waitFor();
    expect((await call<{ nickname: string }[]>(api.url, "GET", "/v1/profiles", undefined, f.token)).body.map((p) => p.nickname)).toEqual(["Baraka"]);

    await other.page.reload();
    await other.page.getByText("Amani was deleted from the account on another phone.").waitFor();
    await other.page.getByRole("button", { name: "Delete Amani's answers from this phone" }).click();
    await expect.poll(async () => (await saved(other.page)).includes(f.amani)).toBe(false);
    await context.close();
    await other.context.close();
  }, 60_000);

  it("deletes the whole account, and a signed-out phone can be emptied", async () => {
    const f = await family();
    const { context, page } = await open(f.token);
    await name(page, "Amani").waitFor({ timeout: 10_000 });
    await openChild(page, f.amani, AMANI);
    await oneAnswer(page);
    await settings(page);
    await page.getByText(/You agreed to our data promise on \d+ \w+ \d{4}/).waitFor();
    await page.getByRole("button", { name: "Delete the whole account" }).click();
    await page.getByLabel("Your password").fill(PASSWORD);
    await page.getByRole("button", { name: "Delete for ever" }).click();
    await page.getByRole("button", { name: "Sign in" }).waitFor();
    await expect.poll(async () => (await saved(page)).includes(f.amani)).toBe(false);
    expect((await call(api.url, "POST", "/v1/auth/login", { email: f.email, password: PASSWORD })).status).toBe(401);

    await oneAnswer(page);
    await page.getByRole("button", { name: "Delete everything saved on this phone" }).click();
    await page.getByText("1 answer was never sent and will be lost.").waitFor();
    await page.getByRole("button", { name: "No", exact: true }).click();
    await page.getByText("Carry on: question 2 of 4").waitFor();
    await page.getByRole("button", { name: "Delete everything saved on this phone" }).click();
    await page.getByRole("button", { name: "Yes, delete" }).click();
    await expect.poll(() => page.getByText("Carry on: question 2 of 4").count()).toBe(0);
    await expect.poll(async () => (await saved(page)).includes("dunialab.events")).toBe(false);
    await context.close();
  }, 60_000);
});
