/** How a map of regions is drawn (docs/briefs/region-atlas.md): outlines, colours that differ between neighbours, and where a name goes. Pure. */
import type { RegionShapes } from "@dunialab/content";

type Point = [number, number];
export const COLOURS = 5;

export interface DrawnRegion {
  id: string;
  /** SVG path of every ring; fill with the even-odd rule. */
  d: string;
  box: [Point, Point];
  /** Well inside the region: its name goes here. */
  middle: Point;
  colour: number;
}

const toEdge = ([x, y]: Point, ring: readonly Point[]) => {
  let least = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1]!;
    const [bx, by] = ring[i]!;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    least = Math.min(least, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return least;
};
const within = ([x, y]: Point, ring: readonly Point[]) => {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1]!;
    const [bx, by] = ring[i]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

function boxOf(points: readonly Point[]): [Point, Point] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
}

/** The point of a grid that is furthest from the outline. */
function middleOf(ring: readonly Point[]): Point {
  const [[x0, y0], [x1, y1]] = boxOf(ring);
  let best: Point = [(x0 + x1) / 2, (y0 + y1) / 2];
  let most = -Infinity;
  const N = 12;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p: Point = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
    if (!within(p, ring)) continue;
    const room = toEdge(p, ring);
    if (room > most) [best, most] = [p, room];
  }
  return best;
}

export interface NamePlace { id: string; x: number; y: number; width: number; height: number }

/** The names that can be written without touching each other, given the biggest region first. */
export function namesThatFit(places: readonly NamePlace[]): Set<string> {
  const kept: NamePlace[] = [];
  for (const p of places) {
    if (kept.every((k) => Math.abs(k.x - p.x) >= (k.width + p.width) / 2 || Math.abs(k.y - p.y) >= (k.height + p.height) / 2)) kept.push(p);
  }
  return new Set(kept.map((k) => k.id));
}

/** The corners of the whole map: [[west, south], [east, north]]. */
export const boundsOf = (shapes: RegionShapes): [Point, Point] => boxOf(Object.values(shapes.regions).flatMap((r) => r.rings.flat()));

/** The middle of each region on the globe, for "look further to the north". */
export const centresOf = (shapes: RegionShapes): Record<string, Point> =>
  Object.fromEntries(Object.entries(shapes.regions).map(([id, r]) => [id, middleOf(r.rings[0]!)]));

export function drawRegions(shapes: RegionShapes, project: (at: Point) => Point): DrawnRegion[] {
  const colours = new Map<string, number>();
  return Object.entries(shapes.regions).map(([id, { rings, neighbours }]) => {
    const taken = new Set(neighbours.map((n) => colours.get(n)));
    const colour = Array.from({ length: COLOURS }, (_, c) => c).find((c) => !taken.has(c)) ?? 0;
    colours.set(id, colour);
    const drawn = rings.map((ring) => ring.map(project));
    return {
      id,
      colour,
      d: drawn.map((ring) => `M${ring.slice(0, -1).map((p) => p.map((v) => v.toFixed(2)).join(",")).join("L")}Z`).join(""),
      box: boxOf(drawn.flat()),
      middle: middleOf(drawn[0]!), // the biggest part: the generator puts it first
    };
  });
}

export const SHADES = 5;
/** Up to five shades with about as many regions in each; equal numbers share a shade. `ranges` is the key, lightest first. */
export function fiveSteps(values: Readonly<Record<string, number>>): { stepOf: Record<string, number>; ranges: [number, number][] } {
  const order = Object.entries(values).sort((a, b) => a[1] - b[1]);
  const shades = Math.min(SHADES, new Set(Object.values(values)).size);
  const stepOf: Record<string, number> = {};
  const ranges: [number, number][] = [];
  let share = -1;
  order.forEach(([id, value], i) => {
    const own = Math.floor((i * shades) / order.length);
    if (i === 0 || (own !== share && value !== order[i - 1]![1])) {
      share = own;
      ranges.push([value, value]);
    }
    ranges.at(-1)![1] = value;
    stepOf[id] = ranges.length - 1;
  });
  return { stepOf, ranges };
}
