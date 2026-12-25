/**
 * E2E (browser): creating an account and signing in, through the development server exactly as
 * `npm run dev` serves it, against the real API and Postgres.
 */
import { randomUUID } from "node:crypto";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { devServer } from "../support/dev-server.js";
import { databaseReachable, startApi, type RunningApi } from "../support/server.js";

const PASSWORD = "a long enough password";
const reachable = await databaseReachable();

const area = (page: Page) => page.locator("[data-parent-area]");
const fill = async (page: Page, email: string, password: string) => {
  await area(page).getByLabel("Email").fill(email);
  await area(page).getByLabel("Password", { exact: true }).fill(password);
};
const toCreate = (page: Page) => page.getByRole("button", { name: "Create an account" }).click();
const signedIn = (page: Page) => page.getByPlaceholder("Child's nickname").waitFor();

describe("E2E (browser): signing in", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await chromium.launch(); });
  afterAll(async () => { await browser?.close(); });

  it("with no API running, says so plainly and tells a developer what to start", async () => {
    const web = await devServer("http://127.0.0.1:9"); // nothing listens there
    const page = await browser.newPage();
    await page.goto(web.url);
    await toCreate(page);
    await fill(page, "amina@example.com", PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    const alert = area(page).getByRole("alert");
    await alert.waitFor();
    expect(await alert.innerText()).toMatch(/cannot reach DuniaLab[\s\S]*npm run dev/);
    await page.close();
    await web.stop();
  }, 60_000);

  describe.skipIf(!reachable)("with the real API", () => {
    let api: RunningApi;
    let web: Awaited<ReturnType<typeof devServer>>;
    beforeAll(async () => {
      api = await startApi();
      web = await devServer(api.url);
    }, 60_000);
    afterAll(async () => {
      await web?.stop();
      await api?.stop();
    });

    it("creates an account, signs out leaving nothing in the form, and signs in with the Enter key", async () => {
      const page = await browser.newPage();
      const asked: string[] = [];
      page.on("request", (r) => { if (r.url().includes("/v1/")) asked.push(new URL(r.url()).origin); });
      const email = `e2e-signin-${randomUUID()}@example.com`;
      await page.goto(web.url);

      await toCreate(page);
      await fill(page, email, "too short");
      await page.getByRole("button", { name: "Create account" }).click();
      expect(await area(page).getByRole("alert").innerText()).toMatch(/at least 10/);
      expect(asked).toEqual([]); // nothing was sent
      await fill(page, email, PASSWORD);
      await page.getByRole("button", { name: "Create account" }).click();
      await signedIn(page);
      // The page's own address, so a phone on the same Wi-Fi can sign in too.
      expect(new Set(asked)).toEqual(new Set([new URL(web.url).origin]));

      await page.getByRole("button", { name: "Sign out" }).click();
      expect(await area(page).getByLabel("Email").inputValue()).toBe("");
      expect(await area(page).getByLabel("Password", { exact: true }).inputValue()).toBe("");

      await fill(page, email, "not the password");
      await page.keyboard.press("Enter");
      await area(page).getByText(/do not match/).waitFor();
      await fill(page, email, PASSWORD);
      await page.keyboard.press("Enter");
      await signedIn(page);
      await page.close();
    }, 60_000);

    it("an email already used leads to signing in, and the password can be shown and hidden", async () => {
      const page = await browser.newPage();
      const email = `e2e-signin-${randomUUID()}@example.com`;
      await page.request.post(`${api.url}/v1/auth/register`, { data: { email, password: PASSWORD } });
      await page.goto(web.url);
      await toCreate(page);
      await fill(page, email, PASSWORD);
      const password = area(page).getByLabel("Password", { exact: true });
      expect(await password.getAttribute("type")).toBe("password");
      expect(await password.getAttribute("autocomplete")).toBe("new-password");
      await page.getByRole("button", { name: "Show password" }).click();
      expect(await password.getAttribute("type")).toBe("text");
      await page.getByRole("button", { name: "Hide password" }).click();
      await page.getByRole("button", { name: "Create account" }).click();
      await area(page).getByText(/already has an account/).waitFor();

      await page.getByRole("button", { name: "Sign in instead" }).click();
      expect(await password.getAttribute("autocomplete")).toBe("current-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click(); // what was typed is kept
      await signedIn(page);
      await page.close();
    }, 60_000);
  });
});
