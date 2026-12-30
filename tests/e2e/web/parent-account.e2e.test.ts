/** E2E (browser): forgotten password, changed password and signing out on every phone (docs/briefs/parent-accounts.md). */
import { randomUUID } from "node:crypto";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { devServer } from "../support/dev-server.js";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const reachable = await databaseReachable();
const OLD = "the first long password";
const NEW = "the second long password";

describe.skipIf(!reachable || !!process.env.E2E_API_URL)("E2E (browser): a parent's account", () => {
  let api: RunningApi;
  let web: Awaited<ReturnType<typeof devServer>>;
  let browser: Browser;
  beforeAll(async () => {
    api = await startApi();
    web = await devServer(api.url);
    browser = await chromium.launch();
  }, 120_000);
  afterAll(async () => {
    await browser?.close();
    await web?.stop();
    await api?.stop();
  });

  const account = async () => {
    const email = `e2e-family-${randomUUID()}@example.com`;
    await call(api.url, "POST", "/v1/auth/register", { email, password: OLD });
    return email;
  };
  const signIn = async (page: Page, email: string, password: string) => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  };
  const inside = (page: Page) => page.getByPlaceholder("Child's nickname").waitFor();
  /** A separate phone: its own storage. */
  const phone = async (email?: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto(web.url);
    if (email) {
      await signIn(page, email, OLD);
      await inside(page);
    }
    return page;
  };
  const signInEnded = (page: Page) => page.getByText("Your sign-in has ended.").waitFor();

  it("a forgotten password is replaced through the emailed link, and other phones are signed out", async () => {
    const email = await account();
    const other = await phone(email);
    const page = await phone();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email").fill(email);
    const from = api.output!().length;
    await page.getByRole("button", { name: "Send me a link" }).click();
    await page.getByText(/If this email has an account/).waitFor();
    await expect.poll(() => /#reset=[\w-]+/.exec(api.output!().slice(from))?.[0], { timeout: 10_000 }).toBeTruthy();
    const link = /#reset=[\w-]+/.exec(api.output!().slice(from))![0];

    const opened = await phone();
    await opened.goto(`${web.url}${link}`);
    await expect.poll(() => opened.url(), { timeout: 5_000 }).toBe(web.url); // not left in the address bar
    await opened.getByRole("heading", { name: "Set a new password" }).waitFor();
    await opened.getByLabel("New password").fill("short");
    await opened.getByRole("button", { name: "Save password" }).click();
    await opened.getByText(/at least 10/).waitFor();
    await opened.getByLabel("New password").fill(NEW);
    await opened.getByRole("button", { name: "Save password" }).click();
    await opened.getByText(/Your password is changed/).waitFor();
    await opened.getByRole("button", { name: "OK", exact: true }).click();
    await signIn(opened, email, NEW);
    await inside(opened);

    await other.reload();
    await signInEnded(other);

    await opened.goto(`${web.url}${link}`); // used already
    await opened.getByLabel("New password").first().fill(NEW);
    await opened.getByRole("button", { name: "Save password" }).click();
    await opened.getByText(/expired or was already used/).waitFor();
  }, 90_000);

  it("a link opened in the tab that asked for it leads back to signing in", async () => {
    const email = await account();
    const page = await phone();
    await page.getByRole("button", { name: "Forgot your password?" }).click();
    await page.getByLabel("Email").fill(email);
    const from = api.output!().length;
    await page.getByRole("button", { name: "Send me a link" }).click();
    await expect.poll(() => /#reset=[\w-]+/.exec(api.output!().slice(from))?.[0], { timeout: 10_000 }).toBeTruthy();
    await page.goto(`${web.url}${/#reset=[\w-]+/.exec(api.output!().slice(from))![0]}`); // same page: only the "#" part changes
    await page.getByLabel("New password").fill(NEW);
    await page.getByRole("button", { name: "Save password" }).click();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await signIn(page, email, NEW);
    await inside(page);
  }, 60_000);

  it("changing the password keeps this phone and ends the others; a wrong one changes nothing", async () => {
    const email = await account();
    const [here, other] = [await phone(email), await phone(email)];
    await here.getByText("Account and password").click();
    await here.getByLabel("Current password").fill("not the password");
    await here.getByLabel("New password").fill(NEW);
    await here.getByRole("button", { name: "Change password" }).click();
    await here.getByText(/current password is not right/).waitFor();
    await here.getByLabel("Current password").fill(OLD);
    await here.getByRole("button", { name: "Change password" }).click();
    await here.getByText(/Password changed/).waitFor();
    await here.reload();
    await inside(here);
    await other.reload();
    await signInEnded(other);
  }, 60_000);

  it("signing out on all phones asks first, then ends them all; without a connection it says it did not happen", async () => {
    const email = await account();
    const [here, other] = [await phone(email), await phone(email)];
    await here.getByText("Account and password").click();
    await here.getByRole("button", { name: "Sign out on all phones" }).click();
    await here.context().setOffline(true);
    await here.getByRole("button", { name: "Yes, sign out" }).click();
    await here.getByText(/cannot reach DuniaLab/).waitFor();
    await here.context().setOffline(false);
    await here.getByRole("button", { name: "Yes, sign out" }).click();
    await here.getByRole("button", { name: "Forgot your password?" }).waitFor();
    await other.reload();
    await signInEnded(other);
  }, 60_000);

  it("signing out ends the sign-in on the server too, not only on this phone", async () => {
    const page = await phone(await account());
    const token = await page.evaluate(() => localStorage.getItem("dunialab.token")!);
    const status = async () => (await call(api.url, "GET", "/v1/profiles", undefined, token)).status;
    expect(await status()).toBe(200);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect.poll(status, { timeout: 5_000 }).toBe(401);
  }, 60_000);
});
