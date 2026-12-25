import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ContentPack, Feature, Task } from "@dunialab/content";
import { cameraTransform, glidesTo, nearestTo } from "../src/lib/map-camera.js";
import { riverLines } from "../src/lib/river-lines.js";
import { MasteryMoment } from "../src/components/MasteryMoment.js";

const size = { width: 640, height: 720 };
const view = (x: number, y: number, zoom = 2) => {
  const m = /^translate\((-?[\d.]+)%, (-?[\d.]+)%\) scale\(([\d.]+)\)$/.exec(cameraTransform([x, y], size, zoom))!;
  const [tx, ty, scale] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return { left: -tx / scale / 100 * size.width, top: -ty / scale / 100 * size.height, scale };
};

describe("the map camera", () => {
  it("puts the place in the middle", () => {
    expect(view(320, 360)).toEqual({ left: 160, top: 180, scale: 2 });
    expect(view(300, 400).left).toBeCloseTo(140);
    expect(view(300, 400).top).toBeCloseTo(220);
  });

  it("never shows past an edge", () => {
    for (const [x, y] of [[0, 0], [640, 720], [5, 700], [-50, 900]] as const) {
      const v = view(x, y);
      expect(v.left).toBeGreaterThanOrEqual(0);
      expect(v.top).toBeGreaterThanOrEqual(0);
      expect(v.left + size.width / 2).toBeLessThanOrEqual(size.width);
      expect(v.top + size.height / 2).toBeLessThanOrEqual(size.height);
    }
  });

  it("glides when the mission is over, and not before another map question", () => {
    const place = { name: { en: "Big Hill", sw: "Kilima" } } as Feature;
    const choice = (right: string) => ({ type: "choice", correctOptionIds: ["b"], options: [{ id: "a", text: { en: "Big Hill", sw: "Kilima" } }, { id: "b", text: { en: right, sw: "x" } }] }) as unknown as Task;
    expect(glidesTo(null, place)).toBe(true);
    expect(glidesTo(choice("Because it is high"), place)).toBe(true); // Big Hill is only a wrong option
    expect(glidesTo(choice("Big Hill"), place)).toBe(false); // it would point at the answer
    expect(glidesTo({ type: "locate" } as Task, place)).toBe(false);
  });

  it("finds the point of a line nearest to a place", () => {
    expect(nearestTo([[0, 0], [5, 1], [10, 0]], [6, 3])).toEqual([5, 1]);
    expect(nearestTo([], [6, 3])).toEqual([6, 3]);
  });
});

describe("river lines", () => {
  const pack = { printTarget: { bounds: [[0, 0], [10, 10]] }, features: [{ id: "r", kind: "river" }, { id: "m", kind: "mountain" }] } as unknown as ContentPack;
  const river = (featureId: string, points: number[][]) => ({ schemaVersion: 1, rivers: [{ featureId, points }] });
  const at = (lon: number, lat: number) => [lon, lat, 0, 0, 0];

  it("drops points too close to see, and always keeps both ends", () => {
    const line = riverLines(river("r", [at(0, 0), at(0.001, 0), at(1, 0), at(1.001, 0), at(1.002, 0)]), pack).r;
    expect(line).toEqual([[0, 0], [1, 0], [1.002, 0]]);
  });

  it("an invalid file, or a river the pack does not have, gives no line, so the pack's own is drawn", () => {
    expect(riverLines({ nonsense: true }, pack)).toEqual({});
    expect(riverLines(null, pack)).toEqual({});
    expect(riverLines(river("gone", [at(0, 0), at(1, 1)]), pack)).toEqual({});
    expect(riverLines(river("m", [at(0, 0), at(1, 1)]), pack)).toEqual({});
  });
});

describe("the mastery moment", () => {
  const pack = { skills: [{ id: "a", parentLabel: { en: "Knows A", sw: "Anajua A" } }, { id: "b", parentLabel: { en: "Knows B", sw: "Anajua B" } }] } as unknown as ContentPack;
  const html = (skillIds: string[], locale: "en" | "sw" = "en") => renderToStaticMarkup(createElement(MasteryMoment, { pack, skillIds, locale }));

  it("one celebration names every skill mastered together, in words as well as badges", () => {
    const both = html(["a", "b"]);
    expect(both.match(/<h3/g)).toHaveLength(1);
    expect(both).toContain("Knows A");
    expect(both).toContain("Knows B");
    expect(both.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(2);
    expect(html(["b"], "sw")).toContain("Anajua B");
  });

  it("shows nothing when nothing was mastered", () => expect(html([])).toBe(""));
});
