/** Feature: a map of a country's regions is a content drop, and wrong content never reaches a child (docs/briefs/region-atlas.md). */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { expect } from "vitest";
import { atlasReviewHtml, DELIVERY_BUDGET, rankOf, regionAt, validateAtlas, type RegionAtlas, type RegionShapes } from "@dunialab/content";
import { selectAtlases } from "../../../apps/web/src/lib/atlas-selection.js";
import { feature, scenario } from "../support/gherkin.js";

const dir = new URL("../../../packages/content/atlases/", import.meta.url);
const json = (path: string) => JSON.parse(readFileSync(new URL(path, dir), "utf8"));
const both = (s: string) => ({ en: s, sw: s });

/** A made-up country with two districts side by side. */
function madeUp(): { atlas: RegionAtlas; shapes: RegionShapes } {
  const square = (w: number) => [[[w, 0], [w + 1, 0], [w + 1, 1], [w, 1], [w, 0]]] as [number, number][][];
  const region = (id: string, number: number, lon: number) => ({ id, number, name: both(id), town: { name: both(`${id} town`), at: [lon, 0.5] as [number, number] }, about: [both("It is flat.")] });
  return {
    atlas: {
      schemaVersion: 1, id: "zz-districts", version: "0.1.0", country: "ZZ", title: both("Districts"), unit: both("district"), townLabel: both("Main town"),
      review: { status: "draft", reviewedBy: null },
      source: { name: "Made up", licence: "Public Domain", url: "https://example.org/zz.geojson", sha256: "0".repeat(64), nameProperty: "name" },
      regions: [region("west", 1, 0.5), region("east", 2, 1.5)],
    },
    shapes: { atlasId: "zz-districts", sha256: "0".repeat(64), regions: { west: { rings: square(0), neighbours: ["east"] }, east: { rings: square(1), neighbours: ["west"] } } },
  };
}
const problems = (change: (x: ReturnType<typeof madeUp>) => void) => {
  const x = madeUp();
  change(x);
  return validateAtlas(x.atlas, x.shapes).issues.map((i) => `${i.path}: ${i.message}`).join("\n");
};

feature("a map of a country's regions", () => {
  scenario("every atlas in the repository is whole", async ({ given, then, and }) => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".json"));
    await given("the atlases we have", () => expect(names.length).toBeGreaterThan(0));
    for (const name of names) {
      const atlas = json(name) as RegionAtlas;
      const shapes = json(`shapes/${name}`) as RegionShapes;
      await then(`${name} passes every rule, and each town lies inside its own region`, () => {
        expect(validateAtlas(atlas, shapes).issues).toEqual([]);
        for (const r of atlas.regions) expect(regionAt(shapes, r.town.at), r.id).toBe(r.id);
      });
      await and("its regions are numbered from 1 without a gap", () =>
        expect(atlas.regions.map((r) => r.number).sort((a, b) => a - b)).toEqual(atlas.regions.map((_, i) => i + 1)));
      await and("it is a small download", () =>
        expect(gzipSync(JSON.stringify(atlas)).length + gzipSync(JSON.stringify(shapes)).length).toBeLessThanOrEqual(DELIVERY_BUDGET.regionAtlasGzipBytes));
    }
  });

  scenario("the Kenya atlas has all 47 counties, each with its neighbours", async ({ given, then }) => {
    const atlas = json("kenya-counties.json") as RegionAtlas;
    const shapes = json("shapes/kenya-counties.json") as RegionShapes;
    await given("the 47 counties of the Constitution", () => expect(atlas.regions).toHaveLength(47));
    await then("their order is the official one, and neighbours are right where land and coast meet", () => {
      const byNumber = (n: number) => atlas.regions.find((r) => r.number === n)!.name.en;
      expect([1, 23, 42, 47].map(byNumber)).toEqual(["Mombasa", "Turkana", "Kisumu", "Nairobi"]);
      expect([...shapes.regions["nairobi"]!.neighbours].sort()).toEqual(["kajiado", "kiambu", "machakos"]);
      expect([...shapes.regions["lamu"]!.neighbours].sort()).toEqual(["garissa", "tana-river"]);
      expect([...shapes.regions["mombasa"]!.neighbours].sort()).toEqual(["kilifi", "kwale"]);
    });
  });

  scenario("another country needs no code", async ({ given, then }) => {
    const { atlas, shapes } = madeUp();
    await given("a made-up country with districts", () => expect(validateAtlas(atlas, shapes).issues).toEqual([]));
    await then("a place is found in the district it lies in, and nowhere outside", () => {
      expect([regionAt(shapes, [0.2, 0.2]), regionAt(shapes, [1.2, 0.2]), regionAt(shapes, [3, 3])]).toEqual(["west", "east", null]);
    });
  });

  scenario("wrong content is refused, with the reason", async ({ then }) => {
    await then("a made-up atlas is fine as it is", () => expect(problems(() => {})).toBe(""));
    await then("a region without an outline", () => expect(problems((x) => { delete x.shapes.regions["east"]; })).toContain('"east" has no outline'));
    await then("an outline nobody describes", () => expect(problems((x) => { x.atlas.regions.pop(); })).toContain('"east" has an outline but no entry'));
    await then("a town outside its region", () => expect(problems((x) => { x.atlas.regions[0]!.town.at = [1.5, 0.5]; })).toContain("the town is not inside"));
    await then("the same number twice", () => expect(problems((x) => { x.atlas.regions[1]!.number = 1; })).toContain("number 1 is used twice"));
    await then("the same id twice", () => expect(problems((x) => { x.atlas.regions[1]!.id = "west"; })).toContain('duplicate id "west"'));
    await then("neighbours that disagree", () => expect(problems((x) => { x.shapes.regions["west"]!.neighbours = []; })).toContain('"east" says "west" is a neighbour'));
    await then("outlines made from another boundary file", () => expect(problems((x) => { x.shapes.sha256 = "1".repeat(64); })).toContain("region-shapes"));
    await then("a missing Kiswahili word", () => expect(problems((x) => { x.atlas.regions[0]!.name.sw = ""; })).toContain("regions.0.name.sw"));
  });

  scenario("a region can be learnt about in depth: figures with their source, and the same topics for each", async ({ given, when, then, and }) => {
    const rich = () => {
      const x = madeUp();
      x.atlas.figures = [{ id: "people", label: both("People"), unit: both(""), source: { name: "Census", url: "https://example.org/census.pdf" } }];
      x.atlas.topics = [{ id: "weather", title: both("Weather") }];
      for (const r of x.atlas.regions) { r.figures = { people: r.number * 100 }; r.topics = { weather: [both("It rains.")] }; }
      return x;
    };
    const wrong = (change: (x: ReturnType<typeof rich>) => void) => { const x = rich(); change(x); return validateAtlas(x.atlas, x.shapes).issues.map((i) => `${i.path} ${i.message}`).join("; "); };
    await given("an atlas with a figure and a topic, which is fine", () => expect(wrong(() => {})).toBe(""));
    await when("one region lacks what the others have, it is refused", () => {
      expect(wrong((x) => { x.atlas.regions[0]!.topics = {}; })).toContain('"west" has no words for "weather"');
      expect(wrong((x) => { x.atlas.regions[0]!.figures = {}; })).toContain('"west" has no figure "people"');
    });
    await then("words or figures nobody announced are refused too", () => {
      expect(wrong((x) => { x.atlas.regions[0]!.topics!["food"] = [both("Maize.")]; })).toContain('"west" has words for "food"');
      expect(wrong((x) => { x.atlas.regions[0]!.figures!["cows"] = 3; })).toContain('"west" has a figure "cows"');
    });
    await and("the place among all regions is counted from the figures, never typed", () => {
      const { atlas } = rich();
      expect(atlas.regions.map((r) => rankOf(atlas, "people", r.id))).toEqual([2, 1]);
      atlas.regions[0]!.figures = { people: 200 };
      expect(atlas.regions.map((r) => rankOf(atlas, "people", r.id))).toEqual([1, 1]);
    });
    await and("the teacher's sheet has them all, with the source", () => {
      for (const words of ["Weather", "It rains.", "People", "200", "Census"]) expect(atlasReviewHtml(rich().atlas)).toContain(words);
    });
  });

  scenario("every county can be learnt about in depth, with the census's own figures", async ({ given, then, and }) => {
    const atlas = json("kenya-counties.json") as RegionAtlas;
    await given("figures and topics for every county", () => {
      expect(atlas.topics!.length).toBeGreaterThanOrEqual(6);
      expect(atlas.figures!.map((f) => f.id)).toEqual(["people", "land"]);
    });
    await then("they add up to the totals the 2019 census prints", () => {
      const sum = (id: string) => atlas.regions.reduce((total, r) => total + r.figures![id]!, 0);
      expect(sum("people")).toBe(47_564_296);
      expect(Math.abs(sum("land") - 580_876.3)).toBeLessThan(2);
      const of = (id: string, figure: string) => rankOf(atlas, figure, id);
      expect([of("nairobi", "people"), of("lamu", "people"), of("marsabit", "land"), of("mombasa", "land")]).toEqual([1, 47, 1, 47]);
    });
    await and("no two counties share a sentence, so nothing was copied by mistake", () => {
      for (const locale of ["en", "sw"] as const) {
        const all = atlas.regions.flatMap((r) => [...r.about, ...Object.values(r.topics!).flat()].map((w) => w[locale]));
        expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([]);
      }
    });
    await and("the sentences are short enough for a ten-year-old", () => {
      const long = atlas.regions.flatMap((r) => Object.values(r.topics!).flat()).flatMap((w) => w.en.split(/(?<=[.?!])\s/)).filter((s) => s.split(/\s+/).length > 24);
      expect(long).toEqual([]);
    });
  });

  scenario("drafts never reach children, and a pack only gets the atlas of its own country", async ({ given, then }) => {
    const draft = madeUp().atlas;
    const approved: RegionAtlas = { ...draft, review: { status: "approved", reviewedBy: "A teacher" } };
    const ids = (atlas: RegionAtlas, country: string, options: { production: boolean; allowDraft: boolean }) => selectAtlases([atlas], [{ country }], options).map((a) => a.id);
    await given("an approved atlas, which ships", () => expect(ids(approved, "ZZ", { production: true, allowDraft: false })).toEqual(["zz-districts"]));
    await then("a draft does not, unless drafts were asked for", () => {
      expect(ids(draft, "ZZ", { production: true, allowDraft: false })).toEqual([]);
      expect(ids(draft, "ZZ", { production: true, allowDraft: true })).toEqual(["zz-districts"]);
    });
    await then("a pack of another country has none", () => expect(ids(approved, "YY", { production: true, allowDraft: false })).toEqual([]));
  });

  scenario("a teacher can check every word on paper", async ({ then }) => {
    const { atlas } = madeUp();
    atlas.regions[0]!.about = [{ en: "It is <high>.", sw: "Ni juu." }];
    const html = atlasReviewHtml(atlas);
    await then("each region's words are there in both languages, and safe to print", () => {
      for (const words of ["Districts", "west town", "It is &lt;high&gt;.", "Ni juu.", "east"]) expect(html).toContain(words);
    });
  });

  scenario("the code knows no region by name", async ({ then }) => {
    const names = (json("kenya-counties.json") as RegionAtlas).regions.map((r) => r.id).filter((id) => id.length > 4);
    const files = ["packages/content/src/atlas.ts", "packages/mission/src/find-it.ts", "packages/mission/src/region-trip.ts", "apps/web/src/components/RegionAtlas.tsx", "apps/web/src/components/RegionPage.tsx", "apps/web/src/three/StopQuestion.tsx", "apps/web/src/lib/atlas-selection.ts", "scripts/region-shapes.mjs"];
    for (const f of files) {
      const path = new URL(`../../../${f}`, import.meta.url);
      await then(`${f} names none`, () => {
        expect(existsSync(path)).toBe(true);
        const code = readFileSync(path, "utf8").toLowerCase();
        expect(names.filter((n) => code.includes(n))).toEqual([]);
        expect(code).not.toMatch(/county|counties|kaunti/);
      });
    }
  });
});
