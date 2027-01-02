/** Feature: a river that stops to ask what comes next (docs/briefs/map-games.md). */
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { reviewSheetHtml, RiversFile, validatePack, type ContentPack } from "@dunialab/content";
import { localFrame } from "../../../apps/web/src/three/geo.js";
import { journeyOf } from "../../../apps/web/src/three/river-journey.js";
import { feature, scenario } from "../support/gherkin.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const load = () => read("packages/content/packs/kenya-explorer.json") as ContentPack;
const pack = validatePack(load()).pack!;
const river = pack.features.find((f) => f.stops)!;
const points = RiversFile.parse(read(`content-assets/${pack.id}/3d/rivers.json`)).rivers.find((r) => r.featureId === river.id)!.points;

feature("questions along a river", () => {
  scenario("the stops lie on the river, in order, with time to watch between them", async ({ given, then }) => {
    const { toLocal } = localFrame([38.8, -1.3]);
    const journey = journeyOf(points, toLocal);
    await given("a river with questions", () => expect(river.stops!.length).toBeGreaterThanOrEqual(3));
    await then("each is beside the water", () => {
      for (const s of river.stops!) {
        const [x, z] = toLocal(s.at);
        const [px, pz] = toLocal(journey.pointAt(journey.at(journey.progressTo(s.at)).km));
        expect(Math.hypot(x - px, z - pz), s.id).toBeLessThan(15);
      }
    });
    await then("the child goes downstream from one to the next", () => {
      const at = [0, ...river.stops!.map((s) => journey.progressTo(s.at)), 1];
      for (let i = 2; i < at.length; i++) expect(at[i]! - at[i - 1]!, `stop ${i}`).toBeGreaterThan(0.08);
    });
  });

  scenario("wrong content is refused", async ({ given, then }) => {
    const wrong = (change: (f: NonNullable<ContentPack["features"][number]>) => void) => {
      const p = load();
      change(p.features.find((f) => f.id === river.id)!);
      return validatePack(p).issues.map((i) => `${i.path} ${i.message}`).join("; ");
    };
    await given("the pack as it is", () => expect(wrong(() => {})).toBe(""));
    await then("a right answer that is not one of the answers", () => expect(wrong((f) => { f.stops![0]!.correct = 9; })).toContain("no such answer"));
    await then("questions on a place with no path", () => expect(wrong((f) => { delete f.path; })).toContain("needs a path"));
    await then("the same answer twice", () => expect(wrong((f) => { f.stops![0]!.options[1] = f.stops![0]!.options[0]!; })).toContain("same answer twice"));
  });

  scenario("a teacher sees every question with its right answer", async ({ then }) => {
    const html = reviewSheetHtml(pack);
    await then("they are on the review sheet", () => {
      for (const s of river.stops!) for (const words of [s.question, ...s.options, s.answer]) expect(html).toContain(words.sw.replaceAll("'", "&#39;"));
    });
  });
});
