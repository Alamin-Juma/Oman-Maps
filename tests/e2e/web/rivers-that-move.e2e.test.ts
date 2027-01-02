/**
 * E2E (browser, production build): a river's water runs from its source to its mouth, and its sound can be switched off
 * (docs/briefs/moving-rivers.md). The sound is measured where it leaves for the loudspeaker, not read from a label.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, BrowserContextOptions, Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { isLfsPointer } from "../../../tools/geo/src/images.js";
import { launchWebglChromium, screenshotPixels } from "../support/browser.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const WEB_ROOT = join(ROOT, "apps/web");
const pointers = isLfsPointer(join(ROOT, "content-assets/ke.g5.sst.kenya-explorer/3d/patches/mount-kenya/h.webp"));
const shots = process.env.DUNIALAB_SHOTS_DIR;

describe.skipIf(pointers)("E2E (browser): rivers that move (requires real LFS images)", () => {
  let browser: Browser;
  let web: PreviewServer;
  const dir = mkdtempSync(join(tmpdir(), "dunialab-rivers-"));

  beforeAll(async () => {
    const previous = { NODE_ENV: process.env.NODE_ENV, VITE_ALLOW_DRAFT_CONTENT: process.env.VITE_ALLOW_DRAFT_CONTENT };
    Object.assign(process.env, { NODE_ENV: "production", VITE_ALLOW_DRAFT_CONTENT: "true" });
    try { await build({ root: WEB_ROOT, mode: "production", logLevel: "error", build: { outDir: dir, emptyOutDir: true } }); }
    finally {
      for (const [k, v] of Object.entries(previous)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    web = await preview({ root: WEB_ROOT, logLevel: "error", build: { outDir: dir }, preview: { host: "127.0.0.1", port: 0 } });
    browser = await launchWebglChromium();
  }, 180_000);
  afterAll(async () => {
    await browser?.close();
    await web?.close();
    rmSync(dir, { recursive: true, force: true });
  });
  afterEach(async () => { for (const c of browser?.contexts() ?? []) await c.close(); });

  const errors: string[] = [];
  async function openRiver(options: BrowserContextOptions = {}): Promise<Page> {
    const context = await browser.newContext({ viewport: { width: 400, height: 800 }, ...options });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "deviceMemory", { value: 4, configurable: true });
      // Listens to whatever is sent to the loudspeaker.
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
    const page = await context.newPage();
    errors.length = 0;
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(web.resolvedUrls!.local[0]!);
    await page.getByRole("button", { name: "River Tana", exact: true }).click();
    await page.getByRole("button", { name: "See in 3D", exact: true }).click();
    await page.locator('[data-scene-ready="true"]').waitFor({ timeout: 60_000 });
    return page;
  }
  /** What reaches the loudspeaker. Nothing does while the sound is asleep. */
  const loudness = (page: Page) => page.evaluate(() => {
    const { meter } = window as unknown as { meter?: AnalyserNode };
    if (!meter || meter.context.state !== "running") return 0;
    const wave = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(wave);
    return Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
  });
  const flow = async (page: Page) => Number(await page.locator(".viewer3d").getAttribute("data-flow-progress"));
  const picture = (page: Page) => screenshotPixels(page, page.locator(".viewer3d canvas"));
  const shot = (page: Page, name: string) => (shots ? page.screenshot({ path: join(shots, `${name}.png`) }) : undefined);

  it("the water runs from the source to the mouth, and the child can see it all or follow it again", async () => {
    const page = await openRiver();
    await page.getByText("This is where the river starts: its source.").waitFor();
    await expect.poll(() => flow(page), { timeout: 30_000 }).toBeGreaterThan(0.06);
    await page.waitForTimeout(1_000);
    await shot(page, "river-1-source");
    await page.getByText("Water always flows downhill.").waitFor({ timeout: 60_000 });
    await expect.poll(() => flow(page), { timeout: 60_000 }).toBeGreaterThan(0.45);
    await shot(page, "river-2-middle");
    await page.getByText("This is the river's mouth: here it meets the sea.").waitFor({ timeout: 90_000 });
    expect(await flow(page)).toBe(1);
    await shot(page, "river-3-mouth");
    // The river comes to the sea over land: left of the picture's middle, near its foot, is the low land of the mouth.
    await page.locator('[data-trip="arrived"]').waitFor({ timeout: 60_000 });
    const image = await picture(page);
    const at = (Math.round(image.height * 0.62) * image.width + Math.round(image.width * 0.35)) * 4;
    const [red, , blue] = image.rgba.subarray(at, at + 3);
    expect(red, "land, not sea").toBeGreaterThan(blue!);
    await page.getByRole("button", { name: "See the whole river" }).click();
    await page.getByRole("button", { name: "See the whole river" }).waitFor({ state: "detached" });
    await page.locator('[data-trip="arrived"]').waitFor({ timeout: 60_000 });
    await shot(page, "river-4-whole");
    await page.getByRole("button", { name: "Follow the river" }).click();
    await expect.poll(() => flow(page)).toBeLessThan(0.5);
    expect(errors).toEqual([]);
  }, 180_000);

  it("is heard, goes silent when switched off, and stays off", async () => {
    const page = await openRiver();
    const button = page.getByRole("button", { name: "Water sound" });
    expect(await button.getAttribute("aria-pressed")).toBe("true");
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.005);
    await button.click();
    await page.getByRole("button", { name: "Water sound: off" }).waitFor();
    await expect.poll(() => loudness(page)).toBe(0);
    await page.getByRole("button", { name: "Back to map" }).click();
    await page.getByRole("button", { name: "See in 3D", exact: true }).click();
    await page.getByRole("button", { name: "Water sound: off" }).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1_500);
    expect(await loudness(page)).toBe(0);
    await button.click();
    await expect.poll(() => loudness(page)).toBeGreaterThan(0.005);
    // Leaving the river leaves its sound too.
    await page.getByRole("button", { name: "Back to map" }).click();
    await expect.poll(() => loudness(page)).toBe(0);
    expect(errors).toEqual([]);
  }, 120_000);

  it("with movement switched off, the whole river is there at once and nothing moves", async () => {
    const page = await openRiver({ reducedMotion: "reduce" });
    expect(await page.getByRole("button", { name: "Follow the river" }).count()).toBe(0);
    expect(await page.locator(".viewer3d").getAttribute("data-flow-progress")).toBeNull();
    const first = await picture(page);
    await page.waitForTimeout(1_000);
    const second = await picture(page);
    expect(Buffer.compare(Buffer.from(first.rgba), Buffer.from(second.rgba))).toBe(0);
    await shot(page, "river-5-still");
    expect(errors).toEqual([]);
  }, 90_000);
});
