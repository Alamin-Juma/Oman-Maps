/**
 * Feature: rivers that move, with the sound of water that anyone can switch off (docs/briefs/moving-rivers.md).
 * Checked against the real generated river, without a browser: what moves, where the camera looks, and what is heard.
 */
import { readFileSync, readdirSync } from "node:fs";
import { expect } from "vitest";
import { Assets3dManifest, RiversFile, validatePack } from "@dunialab/content";
import { localFrame } from "../../../apps/web/src/three/geo.js";
import { distanceFor, planScene } from "../../../apps/web/src/three/plan.js";
import { journeyOf, stageAt } from "../../../apps/web/src/three/river-journey.js";
import { readSoundOn, saveSoundOn, waterMix } from "../../../apps/web/src/three/water-sound.js";
import { feature, scenario } from "../support/gherkin.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const pack = validatePack(read("packages/content/packs/kenya-explorer.json")).pack!;
const manifest = Assets3dManifest.parse(read(`content-assets/${pack.id}/3d/manifest.json`));
const rivers = RiversFile.parse(read(`content-assets/${pack.id}/3d/rivers.json`));
const plan = (featureId: string | null, reducedMotion = false) => planScene({ pack, manifest, rivers, featureId, tier: "medium", reducedMotion });
const river = rivers.rivers[0]!;
const steps = Array.from({ length: 481 }, (_, i) => i / 480);

feature("Rivers that move", () => {
  scenario("opening a river follows its water from the source to the mouth", async ({ when, then, and }) => {
    let p = plan(null);
    await when("a child opens the river in 3D", () => { p = plan(river.featureId); });
    await then("a journey is planned, long enough to see and short enough to watch", () => {
      expect(p.journey).toMatchObject({ featureId: river.featureId, endsIn: "sea" });
      expect(p.journey!.durationMs).toBeGreaterThanOrEqual(12_000);
      expect(p.journey!.durationMs).toBeLessThanOrEqual(26_000);
    });
    const { toLocal } = localFrame(p.focus);
    const journey = journeyOf(river.points, toLocal);
    await and("the water only ever goes downstream and downhill, from the first point to the last", () => {
      const all = steps.map((s) => journey.at(s));
      expect(all[0]!.km).toBe(0);
      expect(all.at(-1)!.km).toBeCloseTo(river.points.at(-1)![3], 3);
      for (let i = 1; i < all.length; i++) {
        expect(all[i]!.km).toBeGreaterThanOrEqual(all[i - 1]!.km);
        expect(all[i]!.heightKm).toBeLessThanOrEqual(all[i - 1]!.heightKm + 1e-9);
      }
    });
    await and("the camera stays with the water, looks the way it flows, and never spins", () => {
      const seconds = p.journey!.durationMs / 1000 / (steps.length - 1);
      let before = journey.at(0);
      for (const s of steps) {
        const now = journey.at(s);
        const front = toLocal(journey.pointAt(now.km));
        expect(Math.hypot(now.x - front[0], now.z - front[1])).toBeLessThan(30);
        const turn = Math.abs(Math.atan2(Math.sin(now.heading - before.heading), Math.cos(now.heading - before.heading)));
        expect((turn * 180) / Math.PI / seconds, `turning at ${s}`).toBeLessThan(45);
        before = now;
      }
      const [sx, sz] = toLocal([river.points[0]![0], river.points[0]![1]]);
      const middle = journey.at(0.5);
      // From behind the water, the source lies behind the camera's view.
      expect(Math.sin(middle.heading) * (sx - middle.x) - Math.cos(middle.heading) * (sz - middle.z)).toBeLessThan(0);
    });
    await and("the words name the source, the flow and the mouth", () =>
      expect([0, 0.5, 1].map(stageAt)).toEqual(["source", "flowing", "mouth"]));
  });

  scenario("the whole river fits on a phone held upright", async ({ then }) => {
    const p = plan(river.featureId);
    const { toLocal } = localFrame(p.focus);
    const halfWide = Math.max(...river.points.map((q) => Math.abs(toLocal([q[0], q[1]])[0])));
    await then("both ends are inside the picture, and a mountain keeps its close-up", () => {
      for (const aspect of [0.55, 0.7, 1, 1.6]) {
        const seen = distanceFor(p, aspect) * Math.tan((45 / 2) * (Math.PI / 180)) * aspect;
        expect(seen, `width / height ${aspect}`).toBeGreaterThan(halfWide);
      }
      const mountain = plan(pack.features.find((f) => f.kind === "mountain")!.id);
      expect(distanceFor(mountain, 0.7)).toBe(mountain.camera.distanceKm);
    });
  });

  scenario("a child who switched movement off sees the whole river at once", async ({ then }) => {
    await then("there is no journey, and the river is still drawn", () => {
      const still = plan(river.featureId, true);
      expect(plan(river.featureId).journey).not.toBeNull(); // it is there for everyone else
      expect(still.journey).toBeNull();
      expect(still.riverIds).toEqual([river.featureId]);
    });
  });

  scenario("the water is heard where there is water", async ({ then, and }) => {
    await then("a stream at the source, a wide river on the way and waves at the sea", () => {
      const loudest = (progress: number) => Object.entries(waterMix("river-to-sea", progress)).sort((a, b) => b[1] - a[1])[0]![0];
      expect([0, 0.55, 1].map(loudest)).toEqual(["stream", "river", "waves"]);
    });
    await and("it is never louder than one full sound", () => {
      for (const s of steps) expect(Object.values(waterMix("river-to-sea", s)).reduce((a, b) => a + b)).toBeLessThanOrEqual(1.0001);
    });
    await and("rivers, lakes and the coast have a sound; a mountain and the whole map are quiet", () => {
      const sound = (kind: string) => plan(pack.features.find((f) => f.kind === kind)!.id).sound;
      expect([sound("river"), sound("lake"), sound("coast"), sound("mountain"), plan(null).sound]).toEqual(["river-to-sea", "lake", "sea", null, null]);
    });
  });

  scenario("the sound can be switched off, and stays off", async ({ given, when, then, and }) => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    await given("a phone that has never chosen", () => expect(readSoundOn(storage)).toBe(true));
    await when("the sound is switched off", () => saveSoundOn(storage, false));
    await then("it is still off next time", () => expect(readSoundOn(storage)).toBe(false));
    await and("it can be switched on again", () => { saveSoundOn(storage, true); expect(readSoundOn(storage)).toBe(true); });
    await and("a phone that cannot save still opens the river", () => {
      const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => {} };
      expect(() => saveSoundOn(blocked, false)).not.toThrow();
      expect(readSoundOn(blocked)).toBe(true);
    });
  });

  scenario("another country's river needs no code", async ({ then }) => {
    const names = pack.features.flatMap((f) => [f.id, f.name.en.toLowerCase()]).filter((n) => n.length > 6);
    const dir = new URL("../../../apps/web/src/three/", import.meta.url);
    await then("the 3D code names no place", () => {
      for (const file of readdirSync(dir)) {
        const code = readFileSync(new URL(file, dir), "utf8").toLowerCase();
        expect(names.filter((n) => code.includes(n)), file).toEqual([]);
      }
    });
  });
});
