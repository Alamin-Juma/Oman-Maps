import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { RegionShapes } from "@dunialab/content";
import { centresOf, drawRegions, fiveSteps, namesThatFit } from "../src/lib/atlas-layout.js";
import { waterOf } from "../src/lib/river-lines.js";

const real = JSON.parse(readFileSync(new URL("../../../packages/content/atlases/shapes/kenya-counties.json", import.meta.url), "utf8")) as RegionShapes;

describe("drawing a map of regions", () => {
  const drawn = drawRegions(real, ([x, y]) => [x * 10, -y * 10]);
  it("gives neighbours different colours", () => {
    const colour = new Map(drawn.map((r) => [r.id, r.colour]));
    for (const [id, r] of Object.entries(real.regions)) for (const n of r.neighbours) expect(colour.get(n), `${id} and ${n}`).not.toBe(colour.get(id));
  });
  it("puts a name inside a region, also when its middle is empty", () => {
    const horseshoe: RegionShapes = { atlasId: "z", sha256: "", regions: { u: { neighbours: [], rings: [[[0, 0], [10, 0], [10, 10], [8, 10], [8, 2], [2, 2], [2, 10], [0, 10], [0, 0]]] } } };
    const [x, y] = drawRegions(horseshoe, (p) => p)[0]!.middle;
    expect(y < 2 || x < 2 || x > 8).toBe(true);
    expect(centresOf(horseshoe)["u"]).toEqual([x, y]);
  });
  it("draws every ring, closed", () => {
    for (const r of drawn) expect(r.d.match(/Z/g)).toHaveLength(real.regions[r.id]!.rings.length);
  });
});

describe("colouring a map by a number", () => {
  const values = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`r${i}`, i * i]));
  const { stepOf, ranges } = fiveSteps(values);
  it("a bigger number is never lighter, and each range holds its own numbers", () => {
    for (let i = 1; i < 12; i++) expect(stepOf[`r${i}`]!).toBeGreaterThanOrEqual(stepOf[`r${i - 1}`]!);
    for (const [id, v] of Object.entries(values)) {
      const [from, to] = ranges[stepOf[id]!]!;
      expect(v >= from && v <= to, id).toBe(true);
    }
  });
  it("equal numbers get the same colour", () => {
    const same = fiveSteps({ a: 1, b: 5, c: 5, d: 5, e: 5, f: 5, g: 9 });
    expect(new Set(["b", "c", "d", "e", "f"].map((id) => same.stepOf[id])).size).toBe(1);
  });
});

describe("names on a map of regions", () => {
  const at = (id: string, x: number, width: number) => ({ id, x, y: 0, width, height: 12 });
  it("never overlap: the bigger region keeps its name", () => {
    expect(namesThatFit([at("big", 0, 40), at("small", 30, 40), at("far", 90, 40)])).toEqual(new Set(["big", "far"]));
  });
});

describe("lakes and rivers on a map of regions", () => {
  const lakes = { schemaVersion: 1, lakes: [{ featureId: "l", surfaceMetres: 1, outline: [[0, 0], [0.001, 0], [1, 0], [1, 1], [0, 0]] }] };
  it("are drawn with no more points than can be seen, and lakes stay closed", () => {
    expect(waterOf(lakes, null, 0.01)).toEqual({ lakes: [[[0, 0], [1, 0], [1, 1], [0, 0]]], rivers: [] });
  });
  it("are left out when the file is missing or damaged", () => {
    expect(waterOf(null, { rivers: "?" }, 0.01)).toEqual({ lakes: [], rivers: [] });
  });
});
