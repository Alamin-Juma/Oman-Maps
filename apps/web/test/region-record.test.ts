import { describe, expect, it } from "vitest";
import { adoptRecords, readFound, removeRecords, saveFound } from "../src/lib/bookmarks.js";

function phone() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

describe("what a child can find on a map of regions", () => {
  it("is kept for each child and each map", () => {
    const p = phone();
    expect(saveFound(p, "ann", "zz", { found: ["a"], missed: ["b"] })).toBe(true);
    saveFound(p, "ben", "zz", { found: ["c"], missed: [] });
    saveFound(p, "ann", "yy", { found: ["d"], missed: [] });
    saveFound(p, "ann", "zz", { found: ["a", "b"], missed: [] });
    expect(readFound(p, "ann", "zz")).toEqual({ found: ["a", "b"], missed: [] });
    expect(readFound(p, "ben", "zz").found).toEqual(["c"]);
    expect(readFound(p, "new", "zz")).toEqual({ found: [], missed: [] });
  });
  it("moves from the guest to the child, whose own record wins, and goes when the child is removed", () => {
    const p = phone();
    saveFound(p, "guest", "zz", { found: ["a"], missed: [] });
    saveFound(p, "guest", "yy", { found: ["x"], missed: [] });
    saveFound(p, "ann", "zz", { found: ["own"], missed: [] });
    adoptRecords(p, "guest", "ann");
    expect([readFound(p, "ann", "zz").found, readFound(p, "ann", "yy").found, readFound(p, "guest", "yy").found]).toEqual([["own"], ["x"], []]);
    removeRecords(p, "ann");
    expect(readFound(p, "ann", "zz").found).toEqual([]);
  });
  it("says when it could not be kept, and ignores damaged data", () => {
    const full = { ...phone(), setItem: () => { throw new Error("full"); } };
    expect(saveFound(full, "ann", "zz", { found: ["a"], missed: [] })).toBe(false);
    // The app's own storage answers false instead (queue.ts, browserStorage).
    expect(saveFound({ ...phone(), setItem: () => false }, "ann", "zz", { found: ["a"], missed: [] })).toBe(false);
    const p = phone();
    p.data.set("dunialab.regions.v1", JSON.stringify([{ profileId: "ann", atlasId: "zz", found: "a", missed: [] }, 7]));
    expect(readFound(p, "ann", "zz")).toEqual({ found: [], missed: [] });
  });
});
