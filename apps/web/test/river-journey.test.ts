import { describe, expect, it } from "vitest";
import { journeyOf, type RiverPoint } from "../src/three/river-journey.js";
import { buildRibbon, smoothLine } from "../src/three/terrain.js";
import { waterMix } from "../src/three/water-sound.js";

const flat = (p: readonly [number, number]): [number, number] => [p[0] * 100, -p[1] * 100];
/** A straight river, 100 km due east, falling 1000 m. */
const east: RiverPoint[] = [[0, 0, 1000, 0, 0], [0.5, 0, 500, 50, 0.5], [1, 0, 0, 100, 1]];

describe("journeyOf", () => {
  it("looks the way the water goes", () => {
    for (const p of [0, 0.5, 1]) expect(journeyOf(east, flat).at(p).heading).toBeCloseTo(Math.PI / 2);
    const north: RiverPoint[] = [[0, 0, 10, 0, 0], [0, 1, 0, 100, 1]];
    expect(journeyOf(north, flat).at(0.5).heading).toBeCloseTo(0);
  });
  it("is halfway at half time, and stays on the river outside 0 to 1", () => {
    const j = journeyOf(east, flat);
    expect(j.at(0.5)).toMatchObject({ km: 50, heightKm: 0.5 });
    expect([j.at(-1).km, j.at(2).km]).toEqual([0, 100]);
  });
  it("knows when the water reaches a place, also one beside the river or beyond its ends", () => {
    const j = journeyOf(east, flat);
    expect(j.at(j.progressTo([0.5, 0.1])).km).toBeCloseTo(50, 3);
    expect(j.progressTo([-3, 0])).toBeCloseTo(0, 5);
    expect(j.progressTo([9, 0])).toBe(1);
  });
  it("survives two points at the same distance", () => {
    const j = journeyOf([[0, 0, 5, 0, 0], [0, 0, 5, 0, 0], [1, 0, 0, 100, 1]], flat);
    expect(Object.values(j.at(0)).every(Number.isFinite)).toBe(true);
  });
});

it("a ribbon knows its two banks, so the arrows on the water point downstream", () => {
  expect([...buildRibbon(east, flat, () => 1).side]).toEqual([-1, 1, -1, 1, -1, 1]);
});

it("a smoothed river keeps its ends and distances, still falls, and loses its small zigzags", () => {
  const zigzag: RiverPoint[] = Array.from({ length: 21 }, (_, i) => [i / 10, i % 2 ? 0.05 : 0, 200 - i * 10, i * 10, i / 20]);
  const smooth = smoothLine(zigzag, 2);
  expect([smooth[0], smooth.at(-1)]).toEqual([zigzag[0], zigzag.at(-1)]);
  expect(smooth.map((p) => p[3])).toEqual(zigzag.map((p) => p[3]));
  for (let i = 1; i < smooth.length; i++) expect(smooth[i]![2]).toBeLessThanOrEqual(smooth[i - 1]![2]);
  const wiggle = (line: readonly RiverPoint[]) => Math.max(...line.slice(6, -6).map((p, i) => Math.abs(p[1] - line[i + 7]![1])));
  expect(wiggle(smooth)).toBeLessThan(wiggle(zigzag) / 2);
});

it("a river that ends in a lake ends more quietly than at the sea", () => {
  expect(waterMix("river-to-lake", 1).waves).toBeLessThan(waterMix("river-to-sea", 1).waves);
  expect(waterMix("lake", 0).waves).toBeGreaterThan(0);
});
