import { describe, expect, it } from "vitest";
import { dragged, focusOn, WHOLE, zoomed, type View } from "../src/lib/map-zoom.js";

const size = { width: 600, height: 800 };
/** Where a point of the map is seen. */
const seen = (v: View, [x, y]: [number, number]) => [x * v.k + v.x, y * v.k + v.y];
const noEdgeShows = (v: View) => v.x <= 0 && v.y <= 0 && v.x + size.width * v.k >= size.width && v.y + size.height * v.k >= size.height;

describe("zooming the map", () => {
  it("keeps the point under the finger where it is", () => {
    const v = zoomed(WHOLE, 2, [300, 400], size);
    expect(v.k).toBe(2);
    expect(seen(v, [300, 400])).toEqual([300, 400]);
  });
  it("never shows past an edge, and stays between the whole map and the closest view", () => {
    for (const at of [[0, 0], [600, 800], [10, 790]] as [number, number][]) expect(noEdgeShows(zoomed(WHOLE, 3, at, size))).toBe(true);
    expect(zoomed(WHOLE, 0.1, [1, 1], size)).toEqual(WHOLE);
    expect(zoomed(WHOLE, 1000, [300, 400], size).k).toBe(8);
  });
  it("drags with the finger, up to the edge", () => {
    const near = zoomed(WHOLE, 2, [300, 400], size);
    expect(dragged(near, -50, 20, size)).toEqual({ k: 2, x: near.x - 50, y: near.y + 20 });
    expect(dragged(near, 5000, 5000, size)).toEqual({ k: 2, x: 0, y: 0 });
    expect(dragged(WHOLE, 40, 40, size)).toEqual(WHOLE);
  });
  it("goes close to a small place and not to a big one, and keeps the place on the screen", () => {
    const small = focusOn([[20, 30], [40, 50]], size);
    expect(small.k).toBeGreaterThan(2);
    expect(noEdgeShows(small)).toBe(true);
    const [x, y] = seen(small, [30, 40]);
    expect(x! > 0 && x! < 600 && y! > 0 && y! < 800).toBe(true);
    expect(focusOn([[0, 0], [500, 700]], size)).toEqual(WHOLE);
  });
});
