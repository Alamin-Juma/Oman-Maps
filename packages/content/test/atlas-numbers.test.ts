import { describe, expect, it } from "vitest";
import { allFigures, cluesOf, figureValue, rankOf, type RegionAtlas } from "../src/index.js";

const words = (en: string, sw = en) => ({ en, sw });
const region = (id: string, people: number, land: number, lines: string[]) => ({
  id, number: 1, name: words(id === "x" ? "Blue River" : id), town: { name: words("Portville"), at: [0, 0] }, about: [words("It is flat.")],
  figures: { people, land }, topics: { work: lines.map((l) => words(l)), old: [words("It has an old tower.")] },
});
const atlas = {
  figures: [{ id: "people", label: words("People") }, { id: "land", label: words("Land") }],
  ratios: [{ id: "crowded", label: words("Crowded"), unit: words(""), of: "people", per: "land" }],
  topics: [{ id: "work", title: words("Work"), clue: true }, { id: "old", title: words("Old"), clue: true }],
  regions: [region("x", 10, 5, ["Blue is a fine place.", "Portville has a market.", "Boats use the river."]), region("y", 30, 10, []), region("z", 2, 1, [])],
} as unknown as RegionAtlas;

describe("numbers about regions", () => {
  it("a ratio is worked out, listed last, and ranked like the others", () => {
    expect(allFigures(atlas).map((f) => f.id)).toEqual(["people", "land", "crowded"]);
    expect(figureValue(atlas, "crowded", "y")).toBe(3);
    expect(["x", "y", "z"].map((id) => rankOf(atlas, "crowded", id))).toEqual([2, 1, 2]);
  });
});

describe("clues", () => {
  it("the most telling come first; part of its name or its town is never said, an ordinary word is", () => {
    expect(cluesOf(atlas, "x").map((c) => c.en)).toEqual(["It has an old tower.", "Boats use the river.", "It is flat."]);
  });
});
