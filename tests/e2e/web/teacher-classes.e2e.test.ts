/** E2E (browser + real API + Postgres): a teacher on a laptop, a parent on a phone, one class (docs/briefs/teacher-classes.md). */
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));
const PASSWORD = "a long enough password";
const PACK = "ke.g5.sst.kenya-explorer";

describe.skipIf(!(await databaseReachable()))("E2E (browser): teacher classes", () => {
  let api: RunningApi;
  let web: PreviewServer;
  let browser: Browser;
  let outDir = "";
  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "dunialab-class-"));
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

  const register = async () => (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-class-${randomUUID()}@example.com`, password: PASSWORD })).body.token;
  async function open(token: string, viewport: { width: number; height: number }) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript((t) => localStorage.setItem("dunialab.token", t), token);
    const page = await context.newPage();
    await page.goto(web.resolvedUrls!.local[0]!);
    return { page, context };
  }
  const reopen = async (page: Page) => {
    await page.reload();
    await page.getByText("For teachers").click();
  };

  it("from a code on the board to a table the teacher can trust, and out again", async () => {
    const [teacherToken, parentToken] = [await register(), await register()];
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, parentToken);
    const add = async (nickname: string) => (await call<{ id: string }>(api.url, "POST", "/v1/profiles", { nickname, grade: 5, picturePin: ["lion", "mango", "drum"] }, parentToken)).body.id;
    const [amani] = [await add("Amani"), await add("Zuri")];

    const { page: teacher, context: laptop } = await open(teacherToken, { width: 1280, height: 900 });
    await teacher.getByText("For teachers").click();
    await teacher.getByLabel("School name").fill("Mwangaza Primary");
    await teacher.getByLabel("Class name").fill("5 Blue");
    await teacher.getByRole("button", { name: "Make the class" }).click();
    const card = teacher.getByRole("region", { name: "5 Blue" });
    const code = (await card.locator(".code").textContent())!;
    await card.getByRole("button", { name: "Open the table" }).click();
    await card.getByText("No children yet. Give the class code to the parents.").waitFor();

    const { page: parent, context: phone } = await open(parentToken, { width: 360, height: 740 });
    await parent.getByText("School class", { exact: true }).click();
    await parent.getByLabel("Class code from the teacher").fill("ZZZZ-ZZZZ");
    await parent.getByRole("button", { name: "See the class" }).click();
    await parent.getByText("This code does not work. It may be old.").waitFor();
    await parent.getByLabel("Class code from the teacher").fill(code.toLowerCase().replace("-", ""));
    await parent.getByRole("button", { name: "See the class" }).click();
    await parent.getByText("Mwangaza Primary").waitFor();
    expect(await parent.getByRole("button", { name: /Yes, let/ }).count()).toBe(0); // a child must be chosen first
    await parent.getByLabel("Which child?").selectOption(amani!);
    await parent.getByText("has not checked who made this class").waitFor();
    const joinForm = parent.locator("form").filter({ hasText: "Mwangaza Primary" });
    await joinForm.getByLabel("Your password").fill("not the password");
    await joinForm.getByRole("button", { name: "Yes, let Amani join" }).click();
    await parent.getByText("That password is not right. Nothing was changed.").waitFor();
    await joinForm.getByLabel("Your password").fill(PASSWORD);
    await joinForm.getByRole("button", { name: "Yes, let Amani join" }).click();
    await parent.getByText("Amani is now in 5 Blue, Mwangaza Primary.").waitFor();
    await parent.getByText(/^Amani is in 5 Blue, Mwangaza Primary, since/).waitFor();
    expect(await parent.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await call(api.url, "POST", "/v1/sync", { profileId: amani, packId: PACK, events: [{ eventId: randomUUID(), profileId: amani, skillId: "map.elements", taskId: "m1-t1-title", kind: "choice", correct: true, occurredAt: new Date().toISOString(), context: "mission" }] }, parentToken);
    await card.getByRole("button", { name: "Hide the table" }).click();
    await card.getByRole("button", { name: "Open the table" }).click();
    const row = card.getByRole("row").filter({ has: teacher.getByRole("rowheader", { name: "Amani" }) });
    await row.getByText("Practising").waitFor();
    await card.getByText("Mwangaza Primary, 1 child", { exact: true }).waitFor({ timeout: 5_000 }); // the heading agrees with the table below it
    expect(await row.getByText("Not started").count()).toBe(5);
    expect(await card.getByText("Zuri").count()).toBe(0); // only the child the parent chose

    // The code stops; the child stays. Then the connection fails: that is not an empty class.
    await card.getByRole("button", { name: "Stop this code" }).click();
    await card.getByText("No code is working now. Children already in the class stay.").waitFor();
    await laptop.route("**/table?**", (r) => r.abort());
    await card.getByRole("button", { name: "Hide the table" }).click();
    await card.getByRole("button", { name: "Open the table" }).click();
    await card.getByText("We could not load the table.").waitFor();
    expect(await card.getByText("No children yet").count()).toBe(0);
    await laptop.unroute("**/table?**");
    await card.getByRole("button", { name: "Try again" }).click();
    await row.getByText("Practising").waitFor();

    // The parent changes their mind.
    await parent.getByRole("button", { name: "Take Amani out of this class" }).click();
    await parent.getByText("Amani is out of the class. The teacher can no longer see their progress.").waitFor();
    expect(await parent.getByText(/^Amani is in 5 Blue/).count()).toBe(0);
    await reopen(teacher);
    await card.getByText("0 children").waitFor();
    await card.getByRole("button", { name: "Close this class" }).click();
    await card.getByLabel("Your password").fill(PASSWORD);
    await card.getByRole("button", { name: "Close the class", exact: true }).click();
    await card.waitFor({ state: "detached" });
    await laptop.close();
    await phone.close();
  });

  it("three children's answers bring one thing to teach again, in both languages, and it fits a phone (docs/briefs/teach-again.md)", async () => {
    const [teacherToken, parentToken] = [await register(), await register()];
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, parentToken);
    const cls = (await call(api.url, "POST", "/v1/classes", { schoolName: "Mwangaza Primary", className: "5 Blue", grade: 5 }, teacherToken)).body;
    const answer = async (nickname: string, correct: boolean) => {
      const profileId = (await call(api.url, "POST", "/v1/profiles", { nickname, grade: 5, picturePin: ["lion", "mango", "drum"] }, parentToken)).body.id;
      await call(api.url, "POST", "/v1/class-codes/join", { code: cls.code, profileId, password: PASSWORD }, parentToken);
      await call(api.url, "POST", "/v1/sync", { profileId, packId: PACK, events: [{ eventId: randomUUID(), profileId, skillId: "features.mountains", taskId: "m4-t4-explain", kind: "explain", correct, occurredAt: new Date().toISOString(), context: "mission" }] }, parentToken);
    };
    await answer("Amani", false);
    await answer("Baraka", false);
    const { page, context } = await open(teacherToken, { width: 360, height: 740 });
    await page.getByText("For teachers").click();
    const card = page.getByRole("region", { name: "5 Blue" });
    await card.getByRole("button", { name: "Open the table" }).click();
    const again = card.getByRole("region", { name: "What to teach again" });
    await again.getByText("Not enough answers yet.", { exact: false }).waitFor();

    await answer("Zuri", true);
    await card.getByRole("button", { name: "Hide the table" }).click();
    await card.getByRole("button", { name: "Open the table" }).click();
    await again.getByText("At least half of the children who tried this are not sure yet.", { exact: false }).waitFor();
    await again.getByText("nearer the sun", { exact: false }).waitFor();
    expect(await again.locator("li").count()).toBe(3);
    expect(await again.textContent()).not.toMatch(/Amani|Baraka|Zuri/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "language" }).click();
    await card.getByRole("region", { name: "Cha kufundisha tena" }).getByText("karibu na jua", { exact: false }).waitFor();
    await context.close();
  });

  it("on a phone the table scrolls inside its box, names stay in view, and removing asks first", async () => {
    const [teacherToken, parentToken] = [await register(), await register()];
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, parentToken);
    const amani = (await call(api.url, "POST", "/v1/profiles", { nickname: "Amani", grade: 5, picturePin: ["lion", "mango", "drum"] }, parentToken)).body.id;
    const cls = (await call(api.url, "POST", "/v1/classes", { schoolName: "Mwangaza Primary", className: "5 Blue", grade: 5 }, teacherToken)).body;
    await call(api.url, "POST", "/v1/class-codes/join", { code: cls.code, profileId: amani, password: PASSWORD }, parentToken);
    const { page, context } = await open(teacherToken, { width: 360, height: 740 });
    await page.getByText("For teachers").click();
    const card = page.getByRole("region", { name: "5 Blue" });
    await card.getByRole("button", { name: "Open the table" }).click();
    const name = card.getByRole("rowheader", { name: "Amani" });
    await name.waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const before = (await name.boundingBox())!.x;
    await card.locator(".table-wrap").evaluate((el) => el.scrollTo(400, 0));
    expect(Math.abs((await name.boundingBox())!.x - before)).toBeLessThan(2);
    await card.getByRole("button", { name: "Remove Amani" }).click();
    await card.getByRole("button", { name: "No", exact: true }).click();
    expect(await name.count()).toBe(1);
    await card.getByRole("button", { name: "Remove Amani" }).click();
    await card.getByRole("button", { name: "Yes, remove Amani" }).click();
    await card.getByText("No children yet").waitFor();
    await context.close();
  });
});
