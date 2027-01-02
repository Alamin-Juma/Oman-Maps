/** E2E (browser, production build with its service worker): tap a region and learn, and play "find it" (docs/briefs/region-atlas.md). */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RegionAtlas } from "@dunialab/content";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const WEB_ROOT = join(root, "apps", "web");
const atlas = JSON.parse(readFileSync(join(root, "packages/content/atlases/kenya-counties.json"), "utf8")) as RegionAtlas;
const shots = process.env.DUNIALAB_SHOTS_DIR;

async function buildWeb(outDir: string, allowDraft: boolean) {
  const previous = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
  Object.assign(process.env, { NODE_ENV: "production", VITE_ALLOW_DRAFT_CONTENT: String(allowDraft) });
  try {
    await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
  } finally {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

describe("E2E (browser): a map of the country's regions", () => {
  let web: PreviewServer;
  let browser: Browser;
  const dir = mkdtempSync(join(tmpdir(), "dunialab-regions-"));

  beforeAll(async () => {
    await buildWeb(join(dir, "dist"), true);
    web = await preview({ root: WEB_ROOT, logLevel: "error", build: { outDir: join(dir, "dist") }, preview: { port: 0, host: "127.0.0.1" } });
    browser = await chromium.launch();
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    await web?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  async function open(options: BrowserContextOptions = {}): Promise<Page> {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, ...options })).newPage();
    page.setDefaultTimeout(8_000);
    await page.goto(web.resolvedUrls!.local[0]!);
    return page;
  }
  const openAtlas = async (page: Page) => {
    await page.getByRole("button", { name: atlas.title.en, exact: true }).click();
    await page.getByRole("button", { name: "Play: find it" }).waitFor();
  };
  const region = (page: Page, id: string) => page.locator(`path[data-id="${id}"]`);
  /** Taps where the region really is on the screen, and where it has most room around, as a finger does. */
  async function tap(page: Page, id: string) {
    await page.waitForTimeout(750); // the map has stopped moving
    const at = await region(page, id).evaluate((el: SVGPathElement) => {
      const box = el.getBoundingClientRect();
      const inside = (x: number, y: number) => document.elementFromPoint(x, y) === el;
      const room = (x: number, y: number) => {
        let r = 0;
        while (r < 24 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => inside(x + dx! * (r + 1), y + dy! * (r + 1)))) r++;
        return r;
      };
      let best: { at: readonly [number, number]; room: number } | null = null;
      for (let i = 1; i < 30; i++) for (let j = 1; j < 30; j++) {
        const at = [box.left + (box.width * i) / 30, box.top + (box.height * j) / 30] as const;
        if (inside(...at) && (!best || room(...at) > best.room)) best = { at, room: room(...at) };
      }
      return best?.at ?? null;
    });
    if (!at) throw new Error(`${id} cannot be tapped where it is`);
    await page.touchscreen.tap(at[0], at[1]);
  }
  const zoom = (page: Page) => page.locator(".atlas-map").getAttribute("data-zoom").then(Number);
  /** The region the game asks for. */
  const readAsked = async (page: Page) => {
    const name = await page.locator(".atlas-asked").textContent();
    return atlas.regions.find((r) => r.name.en === name)!;
  };
  const shot = (page: Page, name: string) => (shots ? page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }) : undefined);

  it("shows all regions; a tap tells what, where and who is next to it; a neighbour is one tap away", async () => {
    const page = await open();
    await openAtlas(page);
    expect(await page.locator("path.region").count()).toBe(atlas.regions.length);
    expect(await page.locator(".atlas-lake").count()).toBeGreaterThan(0); // the water its words are about
    await page.getByText("a teacher has not approved these words yet").waitFor();
    await shot(page, "atlas-1-phone");
    await tap(page, "turkana");
    const card = page.locator(".atlas-card");
    await card.getByRole("heading", { name: "Turkana" }).waitFor();
    await card.getByText("County number 23 · County town: Lodwar").waitFor();
    await card.getByText("Lake Turkana, the biggest desert lake").waitFor();
    await shot(page, "atlas-2-turkana");
    await card.getByRole("button", { name: "Marsabit" }).click();
    await card.getByText("The Chalbi Desert is here too").waitFor();
    await page.getByRole("button", { name: "language" }).click();
    await card.getByText("Jangwa la Chalbi").waitFor();
    await card.getByText("Kaunti namba 10").waitFor();
    await page.getByRole("button", { name: "Rudi kwenye ramani" }).click();
    await page.locator("svg.map").waitFor();
  });

  it("the details take the place of the lessons beside the map, in both languages, and the lessons come back", async () => {
    const page = await open({ viewport: { width: 1280, height: 900 }, hasTouch: false });
    const lessons = page.getByRole("heading", { name: "Missions" });
    await lessons.waitFor(); // it is there to begin with
    await openAtlas(page);
    expect(await lessons.isVisible()).toBe(false);
    await page.getByText("Choose a county").waitFor();
    await region(page, "turkana").focus();
    await page.keyboard.press("Enter");
    const card = page.locator(".atlas-card");
    const turkana = atlas.regions.find((r) => r.id === "turkana")!;
    for (const topic of atlas.topics!) {
      await card.getByRole("heading", { name: topic.title.en }).waitFor();
      await card.getByText(turkana.topics![topic.id]![0]!.en).waitFor();
    }
    await card.getByText("926,976").waitFor();
    await card.getByText("68,232.9 square km").waitFor();
    await card.getByText("Place 2 of 47, from the most").waitFor();
    const [map, side] = [(await page.locator(".atlas-map").boundingBox())!, (await card.boundingBox())!];
    expect(side.x).toBeGreaterThan(map.x + map.width);
    await page.waitForTimeout(750);
    await shot(page, "atlas-10-details-laptop");
    await page.getByRole("button", { name: "language" }).click();
    await card.getByText(turkana.topics!["nature"]![0]!.sw).waitFor();
    await card.getByText("Nafasi ya 2 kati ya 47").waitFor();
    await page.getByRole("button", { name: "language" }).click();
    // Another region starts from the top of its page.
    await page.locator(".region-side").evaluate((el) => { el.scrollTop = 400; });
    await page.getByLabel("Or choose from the list").selectOption({ label: "Nairobi" });
    await expect.poll(() => page.locator(".region-side").evaluate((el) => el.scrollTop)).toBe(0);
    await page.getByRole("button", { name: "Play: find it" }).click();
    expect(await card.count()).toBe(0); // the page would give answers away
    await page.getByRole("button", { name: "Stop the game" }).click();
    await page.getByRole("button", { name: "Back to map" }).click();
    await lessons.waitFor();
  }, 40_000);

  it("a region too small for a finger is reached by going closer, by dragging and from the list", async () => {
    const page = await open();
    await openAtlas(page);
    const width = () => region(page, "vihiga").evaluate((el) => el.getBoundingClientRect().width);
    expect(await width()).toBeLessThan(24);
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Closer" }).click();
    await page.waitForTimeout(750);
    expect(await zoom(page)).toBeGreaterThan(5);
    expect(await width()).toBeGreaterThan(44);
    // Drag the map until the far west is in sight: a drag is not a tap.
    const frame = (await page.locator(".atlas-map").boundingBox())!;
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(frame.x + 40, frame.y + 200);
      await page.mouse.down();
      await page.mouse.move(frame.x + 300, frame.y + 200, { steps: 5 });
      await page.mouse.up();
    }
    await shot(page, "atlas-3-closer");
    expect(await page.locator(".atlas-card").count()).toBe(0);
    await tap(page, "busia");
    await page.locator(".atlas-card").getByRole("heading", { name: "Busia" }).waitFor();
    await page.getByLabel("Or choose from the list").selectOption({ label: "Vihiga" });
    await page.locator(".atlas-card").getByRole("heading", { name: "Vihiga" }).waitFor();
    await page.waitForTimeout(750);
    await shot(page, "atlas-4-vihiga");
    expect(await region(page, "vihiga").evaluate((el) => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })).toBe(true);
    await page.getByLabel("Or choose from the list").selectOption("");
    expect(await zoom(page)).toBe(1);
  });

  it("two fingers zoom where they are", async () => {
    const page = await open();
    await openAtlas(page);
    await page.locator(".atlas-map").evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      const at = (type: string, id: number, x: number, y: number) =>
        svg.querySelector("path.region")!.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: "touch", clientX: box.left + x, clientY: box.top + y }));
      (svg as unknown as { setPointerCapture(): void }).setPointerCapture = () => {}; // made-up fingers cannot be captured
      at("pointerdown", 1, 150, 200);
      at("pointerdown", 2, 190, 200);
      at("pointermove", 1, 110, 200);
      at("pointermove", 2, 230, 200);
      at("pointerup", 1, 110, 200);
      at("pointerup", 2, 230, 200);
    });
    expect(await zoom(page)).toBeCloseTo(3, 1);
  });

  it("plays a round: a wrong tap gives a direction, the second shows the place, and what was found stays on this phone", async () => {
    const page = await open();
    await openAtlas(page);
    await page.getByText("You can find 0 of 47").waitFor();
    await page.getByRole("button", { name: "Play: find it" }).click();
    // The map must not give the answer away.
    expect(await page.locator(".region-name").count()).toBe(0);
    expect(await page.locator("path.region").evaluateAll((all) => [...new Set(all.map((e) => e.getAttribute("aria-label")))])).toEqual(["county"]);

    const first = await readAsked(page);
    const wrong = ["turkana", "garissa", "marsabit"].filter((id) => id !== first.id);
    await tap(page, wrong[0]!);
    await page.getByText(`That is ${atlas.regions.find((r) => r.id === wrong[0])!.name.en}.`).waitFor();
    await page.getByText(/Look further to the (north|south|east|west)/).waitFor();
    expect(await page.getByRole("button", { name: "Next" }).count()).toBe(0);
    await shot(page, "atlas-5-wrong");
    await tap(page, wrong[1]!);
    await page.getByText(`${first.name.en} is here. Tap it to go on.`).waitFor();
    await page.waitForTimeout(750);
    await shot(page, "atlas-6-shown");
    await tap(page, first.id);
    await page.getByText(`Now you know where ${first.name.en} is.`).waitFor();
    await page.getByRole("button", { name: "Next" }).click();
    for (let i = 1; i < 10; i++) {
      const r = await readAsked(page);
      await region(page, r.id).focus();
      await page.keyboard.press("Enter");
      await page.getByText(`Yes, that is ${r.name.en}!`).waitFor();
      if (i === 1) await shot(page, "atlas-7-right");
      await page.getByRole("button", { name: "Next" }).click();
    }
    await page.getByText("You found 9 of 10 at the first tap.").waitFor();
    await shot(page, "atlas-8-end");
    await page.getByRole("button", { name: first.name.en, exact: true }).click(); // the missed one, to look at
    await page.locator(".atlas-card").getByRole("heading", { name: first.name.en }).waitFor();
    await page.reload();
    await openAtlas(page);
    await page.getByText("You can find 9 of 47").waitFor();
    // Practice only: nothing waits to be sent, and the progress list is untouched.
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => JSON.stringify(localStorage.getItem(k)).includes("taskId")))).toEqual([]);
    // The one that was missed comes back in the next round.
    await page.getByRole("button", { name: "Play: find it" }).click();
    const again: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = await readAsked(page);
      again.push(r.id);
      await region(page, r.id).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Next" }).click();
    }
    expect(again).toContain(first.id);
  }, 60_000);

  it("says when the phone cannot keep what was found, and the game goes on", async () => {
    const page = await open();
    await openAtlas(page);
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
    await page.getByRole("button", { name: "Play: find it" }).click();
    const r = await readAsked(page);
    await region(page, r.id).focus();
    await page.keyboard.press("Enter");
    await page.getByText("This phone could not save what you found").waitFor();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Question 2 of 10").waitFor();
  });

  it("opens without a connection, and does not glide when movement is switched off", async () => {
    const page = await open({ reducedMotion: "reduce" });
    await page.getByText("Ready offline").waitFor({ timeout: 20_000 });
    await page.context().setOffline(true);
    await page.reload();
    await openAtlas(page);
    await page.getByLabel("Or choose from the list").selectOption({ label: "Nairobi" });
    await page.getByText("capital city of Kenya").waitFor();
    expect(await page.locator(".atlas-view").evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s/);
    expect(await zoom(page)).toBeGreaterThan(2);
  });

  it("looks right on a laptop", async () => {
    const page = await open({ viewport: { width: 1280, height: 900 }, hasTouch: false });
    await openAtlas(page);
    await shot(page, "atlas-9-laptop");
    expect(await page.locator(".region-name").count()).toBeGreaterThan(25);
  });

  it("a real production build has neither a draft atlas nor its words", async () => {
    const withDrafts = readdirSync(join(dir, "dist", "assets")).map((f) => readFileSync(join(dir, "dist", "assets", f), "utf8")).join("");
    expect(withDrafts).toContain("biggest desert lake"); // it can be seen when drafts are allowed
    await buildWeb(join(dir, "approved"), false);
    const real = readdirSync(join(dir, "approved", "assets")).map((f) => readFileSync(join(dir, "approved", "assets", f), "utf8")).join("");
    expect(real).not.toContain("biggest desert lake");
  }, 120_000);
});
