import { describe, expect, it } from "vitest";
import { chooseTrip, RegionTrip, wayBetween } from "../src/index.js";

/** a - b - c - d - e in a row, and an island. */
const row = { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c", "e"], e: ["d"], island: [] };

describe("a trip over borders", () => {
  it("finds the way, and says when there is none", () => {
    expect(wayBetween(row, "a", "d")).toEqual(["a", "b", "c", "d"]);
    expect(wayBetween(row, "a", "a")).toEqual(["a"]);
    expect(wayBetween(row, "a", "island")).toBeNull();
    expect(() => new RegionTrip(row, "a", "island")).toThrow("no way");
  });
  it("chooses three borders or more where the map has them, at both ends of chance", () => {
    for (const chance of [0, 0.5, 0.999]) {
      const { from, to } = chooseTrip(row, () => chance)!;
      expect(wayBetween(row, from, to)!.length - 1).toBeGreaterThanOrEqual(3);
    }
    expect(chooseTrip({ a: ["b"], b: ["a"] }, () => 0)).toEqual({ from: "a", to: "b" });
    expect(chooseTrip({ a: [], b: [] }, () => 0)).toBeNull();
  });
  it("goes to a neighbour, refuses a jump, goes back, and ends", () => {
    const trip = new RegionTrip(row, "a", "c");
    expect(trip.tap("c")).toEqual({ kind: "far", tapped: "c", from: "a" });
    expect(trip.tap("b")).toEqual({ kind: "step", arrived: false });
    expect(trip.tap("b")).toBeNull();
    expect(trip.tap("a")).toEqual({ kind: "back" });
    expect(trip.path).toEqual(["a"]);
    trip.tap("b");
    expect(trip.tap("c")).toEqual({ kind: "step", arrived: true });
    expect(trip.tap("b")).toBeNull();
  });
});
