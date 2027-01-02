/** Feature: travel from one region to another through its neighbours (docs/briefs/map-games.md). */
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import type { RegionShapes } from "@dunialab/content";
import { chooseTrip, RegionTrip, wayBetween, type Neighbours } from "@dunialab/mission";
import { feature, scenario } from "../support/gherkin.js";

/** a - b - c - d in a row, with a longer way round: a - x - y - z - d. */
const made: Neighbours = { a: ["b", "x"], b: ["a", "c"], c: ["b", "d"], d: ["c", "z"], x: ["a", "y"], y: ["x", "z"], z: ["y", "d"] };
const shapes = JSON.parse(readFileSync(new URL("../../../packages/content/atlases/shapes/kenya-counties.json", import.meta.url), "utf8")) as RegionShapes;
const kenya: Neighbours = Object.fromEntries(Object.entries(shapes.regions).map(([id, r]) => [id, r.neighbours]));

feature("travel the map", () => {
  scenario("a child travels from neighbour to neighbour", async ({ given, when, then, and }) => {
    const trip = new RegionTrip(made, "a", "d");
    await given("a trip from a to d", () => expect([trip.at, trip.to, trip.arrived]).toEqual(["a", "d", false]));
    await when("the child taps a place that is not next door, they stay, and learn why", () => {
      expect(trip.tap("c")).toEqual({ kind: "far", tapped: "c", from: "a" });
      expect(trip.at).toBe("a");
    });
    await then("neighbours lead on to the end", () => {
      expect(trip.tap("b")).toEqual({ kind: "step", arrived: false });
      trip.tap("c");
      expect(trip.tap("d")).toEqual({ kind: "step", arrived: true });
      expect(trip.path).toEqual(["a", "b", "c", "d"]);
    });
    await and("after arriving, nothing moves any more", () => {
      expect(trip.tap("c")).toBeNull();
      expect(trip.path).toHaveLength(4);
    });
  });

  scenario("a longer way is a good trip too, and the shortest can be seen", async ({ when, then }) => {
    const trip = new RegionTrip(made, "a", "d");
    await when("the child goes the long way round", () => { for (const id of ["x", "y", "z", "d"]) trip.tap(id); });
    await then("they arrive, and both ways are known", () => {
      expect(trip.arrived).toBe(true);
      expect([trip.path.length - 1, trip.shortest.length - 1]).toEqual([4, 3]);
    });
  });

  scenario("a child can turn back", async ({ when, then }) => {
    const trip = new RegionTrip(made, "a", "d");
    await when("they go the wrong way and tap a place they came through", () => {
      trip.tap("x");
      trip.tap("y");
      expect(trip.tap("a")).toEqual({ kind: "back" });
    });
    await then("they are there again, and the detour is forgotten", () => expect(trip.path).toEqual(["a"]));
    await then("tapping where they already are does nothing", () => expect(trip.tap("a")).toBeNull());
  });

  scenario("every trip across Kenya can be made, and is neither trivial nor endless", async ({ then }) => {
    await then("all counties can be reached from each other", () => {
      for (const to of Object.keys(kenya)) expect(wayBetween(kenya, "nairobi", to), to).not.toBeNull();
    });
    await then("200 chosen trips cross three to six borders", () => {
      let seed = 1;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 200; i++) {
        const { from, to } = chooseTrip(kenya, random)!;
        const borders = wayBetween(kenya, from, to)!.length - 1;
        expect(borders).toBeGreaterThanOrEqual(3);
        expect(borders).toBeLessThanOrEqual(6);
      }
    });
  });

  scenario("a map too small for such a trip", async ({ then }) => {
    await then("offers the longest trip it has", () => {
      const { from, to } = chooseTrip({ p: ["q"], q: ["p"] }, () => 0)!;
      expect([from, to].sort()).toEqual(["p", "q"]);
    });
    await then("one region, or islands that do not touch, offer none", () => {
      expect(chooseTrip({ p: [] }, () => 0)).toBeNull();
      expect(chooseTrip({ p: [], q: [] }, () => 0)).toBeNull();
      expect(wayBetween({ p: [], q: [] }, "p", "q")).toBeNull();
    });
  });
});
