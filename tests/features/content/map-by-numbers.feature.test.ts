/** Feature: colour a map of regions by a number, and guess a region from clues (docs/briefs/map-games.md). */
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { allFigures, atlasReviewHtml, cluesOf, figureValue, rankOf, validateAtlas, type RegionAtlas, type RegionShapes } from "@dunialab/content";
import { fiveSteps } from "../../../apps/web/src/lib/atlas-layout.js";
import { feature, scenario } from "../support/gherkin.js";

const json = (path: string) => JSON.parse(readFileSync(new URL(`../../../packages/content/atlases/${path}`, import.meta.url), "utf8"));
const load = () => ({ atlas: json("kenya-counties.json") as RegionAtlas, shapes: json("shapes/kenya-counties.json") as RegionShapes });
const issues = (change: (atlas: RegionAtlas) => void) => {
  const { atlas, shapes } = load();
  change(atlas);
  return validateAtlas(atlas, shapes).issues.map((i) => i.message).join("; ");
};

feature("the map by numbers", () => {
  const { atlas } = load();

  scenario("how crowded a county is comes from its people and its land", async ({ then, and }) => {
    await then("it is worked out, not typed, and agrees with the census's own column", () => {
      const crowded = atlas.ratios![0]!;
      const printed = { nairobi: 6247, mombasa: 5495, vihiga: 1047, turkana: 14, marsabit: 6 };
      for (const [id, n] of Object.entries(printed)) expect(Math.abs(figureValue(atlas, crowded.id, id) - n), id).toBeLessThan(1); // the census rounds the land it prints
      expect(rankOf(atlas, crowded.id, "nairobi")).toBe(1);
      expect(allFigures(atlas).map((f) => f.id)).toEqual(["people", "land", crowded.id]);
    });
    await and("a ratio of something that is not there is refused", () => {
      expect(issues(() => {})).toBe("");
      expect(issues((a) => { a.ratios![0]!.per = "cows"; })).toContain('needs the figure "cows"');
      expect(issues((a) => { a.ratios![0]!.id = "land"; })).toContain('"land" is used twice');
    });
  });

  scenario("five shades, each with its share of the counties", async ({ then, and }) => {
    for (const { id } of allFigures(atlas)) {
      const values = Object.fromEntries(atlas.regions.map((r) => [r.id, figureValue(atlas, id, r.id)]));
      const { stepOf, ranges } = fiveSteps(values);
      await then(`${id}: a bigger number is never lighter, and the key tells the truth`, () => {
        const order = Object.entries(values).sort((a, b) => a[1] - b[1]);
        for (let i = 1; i < order.length; i++) expect(stepOf[order[i]![0]]).toBeGreaterThanOrEqual(stepOf[order[i - 1]![0]]!);
        for (const [region, value] of order) {
          const range = ranges[stepOf[region]!]!;
          expect(value).toBeGreaterThanOrEqual(range[0]);
          expect(value).toBeLessThanOrEqual(range[1]);
        }
        for (let s = 0; s < 5; s++) expect(Object.values(stepOf).filter((x) => x === s).length).toBeGreaterThanOrEqual(8);
      });
    }
    await and("equal numbers share a shade, and a small map has fewer shades", () => {
      const { stepOf, ranges } = fiveSteps({ a: 5, b: 5, c: 9 });
      expect(stepOf["a"]).toBe(stepOf["b"]);
      expect(stepOf["c"]).toBeGreaterThan(stepOf["a"]!);
      expect(ranges).toHaveLength(2);
    });
  });
});

feature("which region am I?", () => {
  const { atlas } = load();
  scenario("every county has clues that do not give it away", async ({ then, and }) => {
    await then("at least two each, none with its name or its town", () => {
      for (const r of atlas.regions) {
        const clues = cluesOf(atlas, r.id);
        expect(clues.length, r.id).toBeGreaterThanOrEqual(2);
        for (const c of clues) for (const l of ["en", "sw"] as const) {
          expect(c[l], r.id).not.toContain(r.name[l]);
          expect(c[l], r.id).not.toContain(r.town.name[l]);
        }
      }
    });
    await and("no clue fits two counties", () => {
      const all = atlas.regions.flatMap((r) => cluesOf(atlas, r.id).map((c) => c.en));
      expect(new Set(all).size).toBe(all.length);
    });
    await and("part of a name counts as giving it away", () => {
      const tana = cluesOf(atlas, "tana-river").map((c) => `${c.en} ${c.sw}`).join(" ");
      expect(tana).not.toMatch(/\bTana\b/);
    });
    await and("a region without enough clues is refused", () =>
      expect(issues((a) => { for (const t of Object.values(a.regions[0]!.topics!)) for (const w of t) w.en = `${a.regions[0]!.name.en} ${w.en}`; })).toContain("needs two clues"));
    await and("the teacher's sheet says which words are clues", () => expect(atlasReviewHtml(atlas)).toContain("(clue)"));
  });
});
