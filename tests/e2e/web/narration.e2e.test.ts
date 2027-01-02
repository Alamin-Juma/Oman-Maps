/**
 * E2E (browser, production build with its service worker): a child presses Listen and hears the words on the screen, also without
 * a connection (docs/briefs/narration.md). The recordings are short tones; "playing" is what the browser's own player reports.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clipName, narrationLines, validatePack } from "@dunialab/content";
import { isLfsPointer } from "../../../tools/geo/src/images.js";
import { launchWebglChromium } from "../support/browser.js";
import { wav } from "../../features/support/wav.js";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const WEB_ROOT = join(root, "apps", "web");
const pack = validatePack(JSON.parse(readFileSync(join(root, "packages/content/packs/kenya-explorer.json"), "utf8"))).pack!;
const line = (id: string) => narrationLines(pack).find((l) => l.id === id)!;

describe("E2E (browser): listening to the lessons", () => {
  let web: PreviewServer;
  let browser: Browser;
  const dir = mkdtempSync(join(tmpdir(), "dunialab-listen-"));
  const outDir = join(dir, "dist");

  beforeAll(async () => {
    const recordings = join(dir, "recordings", pack.id);
    mkdirSync(recordings, { recursive: true });
    // The long ones cannot end by themselves while a test waits for them to be stopped.
    const record = (id: string, locale: "en" | "sw", seconds: number) => writeFileSync(join(recordings, clipName(line(id), locale, "wav")), wav(seconds));
    record("place.mount-kenya", "en", 0.4);
    record("place.tana-river", "en", 18);
    record("mission.m1-broken-map", "en", 18);
    record("question.m1-t1-title", "en", 18);
    record("question.m1-t1-title", "sw", 18);
    record("after.m1-t1-title", "en", 0.4);
    record("question.m1-t2-key", "en", 0.4);
    // Recorded before a teacher changed the sentence.
    writeFileSync(join(recordings, clipName({ ...line("question.m1-t3-compass"), text: { en: "Old words?", sw: "Zamani?" } }, "en", "wav")), wav(0.4));
    const previous = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT, DUNIALAB_RECORDINGS_DIR: process.env.DUNIALAB_RECORDINGS_DIR };
    Object.assign(process.env, { NODE_ENV: "production", VITE_ALLOW_DRAFT_CONTENT: "true", DUNIALAB_RECORDINGS_DIR: join(dir, "recordings") });
    try {
      await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } });
    } finally {
      for (const [k, v] of Object.entries(previous)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    web = await preview({ root: WEB_ROOT, logLevel: "error", build: { outDir }, preview: { port: 0, host: "127.0.0.1" } });
    browser = await chromium.launch({ args: ["--autoplay-policy=document-user-activation-required"] });
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    await web?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** Counts the sounds that really started and are running now. */
  async function open(): Promise<Page> {
    const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
    page.setDefaultTimeout(8_000); // names the step that is stuck
    await page.addInitScript(() => {
      const w = window as unknown as { started: number; running: number };
      w.started = w.running = 0;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        this.addEventListener("playing", () => { w.started++; w.running++; }, { once: true });
        this.addEventListener("pause", () => void w.running--, { once: true }); // also fired at the end
        return play.call(this);
      };
    });
    await page.goto(web.resolvedUrls!.local[0]!);
    return page;
  }
  const sounds = (page: Page) => page.evaluate(() => { const w = window as unknown as { started: number; running: number }; return [w.started, w.running]; });
  const question = (page: Page) => page.locator("p.prompt");
  const answer = (page: Page, name: string) => page.locator(".choices").getByRole("button", { name, exact: true }).click();

  it("plays one recording at a time, stops when the child goes on or changes language, and shows no button without a recording", async () => {
    const page = await open();
    await page.locator("svg.map").getByText("Mount Kenya").click();
    await page.locator(".fact").getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([1, 0]); // it played, and ended by itself
    await page.locator(".fact").getByRole("button", { name: "Listen" }).waitFor();
    await page.locator(".fact").getByRole("button", { name: "×" }).click(); // on a small phone the card covers the towns
    await page.locator("svg.map").getByText("Nairobi").click();
    await page.locator(".fact").getByText("capital city").scrollIntoViewIfNeeded();
    await page.locator(".fact").getByText("capital city").waitFor();
    expect(await page.locator(".fact").getByRole("button", { name: "Listen" }).count()).toBe(0);

    await page.getByRole("button", { name: /The map is broken!/ }).click();
    expect((await sounds(page))[0]).toBe(1); // nothing plays by itself
    await page.locator("p.intro").getByRole("button", { name: "Listen" }).click();
    await page.locator("p.intro").getByRole("button", { name: "Stop" }).waitFor();
    await question(page).getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([3, 1]); // the first one stopped
    await page.locator("p.intro").getByRole("button", { name: "Listen" }).waitFor();
    await page.getByRole("button", { name: "language" }).click();
    await expect.poll(() => sounds(page), { timeout: 3_000 }).toEqual([3, 0]);
    expect(await page.locator("p.intro").getByRole("button").count()).toBe(0); // not recorded in Kiswahili
    await question(page).getByRole("button", { name: "Sikiliza" }).click();
    await expect.poll(() => sounds(page)).toEqual([4, 1]);
    await page.getByRole("button", { name: "language" }).click();
    await question(page).getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([5, 1]);

    await answer(page, "The title");
    await expect.poll(() => sounds(page), { timeout: 3_000 }).toEqual([5, 0]);
    await page.locator(".banner").getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([6, 0]);
    await answer(page, "In the key");
    await question(page).getByText(/which way is north/).waitFor();
    expect(await question(page).getByRole("button").count()).toBe(0); // its words have changed since
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.context().close();
  });

  it.skipIf(isLfsPointer(join(root, "content-assets", pack.id, "3d/patches/mount-kenya/h.webp")))("the sound of a river in 3D makes way for the voice", async () => {
    const webgl = await launchWebglChromium();
    try {
      const page = await (await webgl.newContext({ viewport: { width: 400, height: 800 } })).newPage();
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "deviceMemory", { value: 4, configurable: true });
        const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
        AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
          if (to instanceof AudioDestinationNode) {
            const meter = to.context.createAnalyser();
            connect.call(this, meter);
            (window as unknown as { meter: AnalyserNode }).meter = meter;
          }
          return connect.call(this, to);
        } as typeof AudioNode.prototype.connect;
      });
      const water = () => page.evaluate(() => {
        const { meter } = window as unknown as { meter?: AnalyserNode };
        if (!meter || meter.context.state !== "running") return 0;
        const wave = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(wave);
        return Math.max(...wave.map(Math.abs));
      });
      await page.goto(web.resolvedUrls!.local[0]!);
      await page.getByRole("button", { name: "River Tana", exact: true }).click();
      await page.getByRole("button", { name: "See in 3D", exact: true }).click();
      await page.locator('[data-scene-ready="true"]').waitFor({ timeout: 60_000 });
      await expect.poll(water).toBeGreaterThan(0.01);
      await page.getByRole("button", { name: "Listen" }).click();
      await page.getByRole("button", { name: "Stop" }).waitFor(); // the voice really is reading
      await expect.poll(water).toBe(0);
      await page.getByRole("button", { name: "Stop" }).click();
      await expect.poll(water).toBeGreaterThan(0.01);
    } finally { await webgl.close(); }
  }, 120_000);

  it("a mission opened once can be listened to without a connection", async () => {
    const page = await open();
    await page.getByText("✓ Ready offline").waitFor();
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole("button", { name: /The map is broken!/ }).click();
    const kept = () => page.evaluate(async () => (await (await caches.open("dunialab-3d-v1")).keys()).filter((r) => r.url.includes("/audio/")).length);
    await expect.poll(kept).toBe(4); // this mission, in this language: an introduction, two questions and one answer
    await page.context().setOffline(true);
    await question(page).getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([1, 1]);
    await page.context().close();
  });

  it("a phone set to save data fetches a recording only when the child presses Listen", async () => {
    const page = await open();
    await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }));
    await page.getByText("✓ Ready offline").waitFor();
    const asked: string[] = [];
    page.context().on("request", (r) => { if (r.url().includes("/audio/")) asked.push(r.url()); });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole("button", { name: /The map is broken!/ }).click();
    await question(page).getByRole("button", { name: "Listen" }).waitFor();
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);
    await question(page).getByRole("button", { name: "Listen" }).click();
    await expect.poll(() => sounds(page)).toEqual([1, 1]);
    expect(new Set(asked).size).toBe(1);
    await page.context().close();
  });

  it("says so when a recording cannot be loaded, and the words are still there", async () => {
    const page = await open();
    await page.context().route("**/audio/**", (r) => r.fulfill({ status: 503 }));
    await page.getByRole("button", { name: /The map is broken!/ }).click();
    await question(page).getByRole("button", { name: "Listen" }).click();
    await question(page).getByText("No sound just now. You can read it.").waitFor();
    await question(page).getByText(/what the map is about/).waitFor();
    await page.context().unroute("**/audio/**");
    await question(page).getByRole("button", { name: "Listen" }).click(); // and it can be tried again
    await expect.poll(() => sounds(page)).toEqual([1, 1]);
    await page.context().close();
  });
});
