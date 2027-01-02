/** E2E (browser, production build with its service worker): tap a region and learn, and play "find it" (docs/briefs/region-atlas.md), and the map games (docs/briefs/map-games.md). */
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
  const press = async (page: Page, id: string) => {
    await region(page, id).focus();
    await page.keyboard.press("Enter");
  };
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

  const numbers = (page: Page, sel: string) => page.locator(sel).evaluateAll((all) => all.map((e) => e.textContent));
  const nameOf = (id: string, l: "en" | "sw" = "en") => atlas.regions.find((r) => r.id === id)!.name[l];

  it("colours the map by a number, and lists the most and the least", async () => {
    const page = await open({ viewport: { width: 1280, height: 900 }, hasTouch: false });
    await openAtlas(page);
    const fill = (id: string) => region(page, id).evaluate((el) => getComputedStyle(el).fill);
    const plain = await fill("nairobi");
    expect(await page.locator(".atlas-key").count()).toBe(0);
    await page.getByLabel("Colour the map by").selectOption({ label: atlas.ratios![0]!.label.en });
    expect(await page.locator(".atlas-key li").count()).toBe(5);
    expect(await fill("nairobi")).not.toBe(plain);
    expect(await fill("nairobi")).not.toBe(await fill("marsabit"));
    const most = [...atlas.regions].sort((a, b) => b.figures!["people"]! / b.figures!["land"]! - a.figures!["people"]! / a.figures!["land"]!);
    expect(await numbers(page, ".atlas-most button")).toEqual([...most.slice(0, 3), ...most.slice(-3).reverse()].map((r) => r.name.en));
    await shot(page, "numbers-1-laptop");
    // The colour in the key is the colour on the map.
    expect(await page.locator(".atlas-key .h4").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await fill("nairobi"));
    await page.getByRole("button", { name: "language" }).click();
    await page.getByLabel("Paka ramani rangi kwa").waitFor();
    await page.getByText("kidogo zaidi").waitFor();
    await page.getByRole("button", { name: "language" }).click();
    await page.locator(".atlas-most button").first().click();
    await page.locator(".atlas-card").getByRole("heading", { name: most[0]!.name.en }).waitFor();
    await page.getByLabel("Colour the map by").selectOption("");
    expect(await fill("nairobi")).toBe(plain);
  });

  it("compares two regions side by side, with the difference to be seen", async () => {
    const page = await open();
    await openAtlas(page);
    await page.getByLabel("Or choose from the list").selectOption({ label: "Turkana" });
    const card = page.locator(".atlas-card");
    const figures = atlas.figures!.length + atlas.ratios!.length;
    expect(await card.locator("dd").count()).toBe(figures);
    await card.getByLabel("Compare with").selectOption({ label: "Nairobi" });
    expect(await card.locator("dd").count()).toBe(2 * figures);
    await card.getByText("Nairobi: ").first().waitFor();
    const land = card.locator("dl > div").nth(1);
    const wide = (i: number) => land.locator(".atlas-bar span").nth(i).evaluate((el) => el.getBoundingClientRect().width);
    expect(await wide(0)).toBeGreaterThan(20 * (await wide(1)));
    await shot(page, "numbers-2-compare-phone");
    await card.getByLabel("Compare with").selectOption("");
    expect(await card.locator("dd").count()).toBe(figures);
  });

  it("which region am I: starts with two clues, a wrong tap brings one more, and no name is given away", async () => {
    const page = await open();
    await openAtlas(page);
    await page.getByRole("button", { name: "Play: clues" }).click();
    await page.getByText("Which county is this?").waitFor();
    const shownClues = () => numbers(page, ".atlas-clues li");
    /** The region whose own words hold all the clues. */
    const answer = async () => {
      const clues = await shownClues();
      const fits = atlas.regions.filter((r) => clues.every((c) => [...r.about, ...Object.values(r.topics!).flat()].some((w) => w.en === c)));
      expect(fits).toHaveLength(1);
      return fits[0]!;
    };
    expect(await shownClues()).toHaveLength(2);
    const first = await answer();
    expect(await page.locator(".atlas").textContent()).not.toContain(first.name.en);
    expect(await page.locator("path.region").evaluateAll((all) => [...new Set(all.map((e) => e.getAttribute("aria-label")))])).toEqual(["county"]);
    await shot(page, "clues-1-phone");
    const wrong = ["turkana", "garissa", "marsabit"].filter((id) => id !== first.id);
    await tap(page, wrong[0]!);
    await page.getByText(`That is ${nameOf(wrong[0]!)}.`).waitFor();
    expect(await shownClues()).toHaveLength(3);
    // From the top of a small phone, where the clues have pushed the map down.
    await page.setViewportSize({ width: 360, height: 600 });
    await region(page, wrong[1]!).evaluate((el) => { (el as SVGElement).focus({ preventScroll: true }); scrollTo(0, 0); });
    await page.keyboard.press("Enter");
    await page.getByText(`${first.name.en} is here. Tap it to go on.`).waitFor();
    await page.waitForTimeout(750);
    if (shots) await page.screenshot({ path: join(shots, "clues-2-shown.png") }); // what is on the screen, without scrolling
    const place = await region(page, first.id).evaluate((el) => { const b = el.getBoundingClientRect(); return { middle: b.top + b.height / 2, screen: innerHeight }; });
    expect(place.middle, "the place is on the screen").toBeLessThan(place.screen - 40);
    await tap(page, first.id);
    await page.getByText(`Yes, that is ${first.name.en}!`).waitFor();
    await page.getByRole("button", { name: "Next" }).click();
    for (let i = 1; i < 5; i++) {
      await region(page, (await answer()).id).focus();
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Next" }).click();
    }
    await page.getByText("You found 4 of 5 at the first tap.").waitFor();
    await page.getByRole("button", { name: "Explore the map" }).click();
    await page.getByText("You can find 0 of 47").waitFor(); // it asks another thing than "find it"
  }, 40_000);

  it("travels from neighbour to neighbour, refuses a jump, and shows the shortest way at the end", async () => {
    const page = await open();
    await openAtlas(page);
    await page.getByRole("button", { name: "Play: travel" }).click();
    const shapes = JSON.parse(readFileSync(join(root, "packages/content/atlases/shapes/kenya-counties.json"), "utf8")) as { regions: Record<string, { neighbours: string[] }> };
    const near = (id: string) => shapes.regions[id]!.neighbours;
    const here = async () => (await page.locator(".atlas").getAttribute("data-region"))!;
    const from = await here();
    const to = await readAsked(page);
    await shot(page, "travel-1-start");
    await page.getByText(`You are in ${nameOf(from)}.`).waitFor();
    for (const id of [from, to.id]) expect(await numbers(page, ".region-name")).toContain(nameOf(id));
    await press(page, to.id);
    await page.getByText(`${to.name.en} does not touch ${nameOf(from)}.`).waitFor();
    expect(await here()).toBe(from);
    // One step the wrong way and back again leaves no trace.
    const aside = near(from)[0]!;
    await press(page, aside);
    await page.getByText(`You are in ${nameOf(aside)}.`).waitFor();
    await press(page, from);
    await expect.poll(() => page.locator(".atlas-trip li").count()).toBe(1);
    // Walk the shortest way.
    const before = new Map<string, string | null>([[from, null]]);
    for (const [id] of before) for (const n of near(id)) if (!before.has(n)) before.set(n, id);
    const way: string[] = [];
    for (let at: string | null = to.id; at; at = before.get(at)!) way.unshift(at);
    await tap(page, way[1]!); // by finger: the map came close enough
    await shot(page, "travel-2-on-the-way");
    for (const id of way.slice(2)) await press(page, id);
    await page.getByText(`You reached ${to.name.en}!`).waitFor();
    await page.getByText(`You crossed ${way.length - 1} borders. No way is shorter.`).waitFor();
    expect(await page.locator(".atlas-trip li").count()).toBe(way.length);
    await page.waitForTimeout(750);
    await shot(page, "travel-3-arrived");
    await page.getByRole("button", { name: "language" }).click();
    await page.getByText(`Umefika ${to.name.sw}!`).waitFor();
    await page.getByRole("button", { name: `Soma kuhusu ${to.name.sw}` }).click();
    await page.locator(".atlas-card").getByRole("heading", { name: to.name.sw }).waitFor();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => JSON.stringify(localStorage.getItem(k)).includes("taskId")))).toEqual([]);
  }, 40_000);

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
