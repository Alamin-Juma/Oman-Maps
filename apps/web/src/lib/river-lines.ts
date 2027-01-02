/**
 * Real river lines for the 2D map, from the generated 3D river file (docs/briefs/motion.md).
 * Runs in the BUILD (vite.config.ts), which writes the light result into the app: it is there offline, and the
 * phone downloads neither the full file nor the validation library. The app imports only the type.
 */
import { LakesFile, RiversFile, type ContentPack } from "@dunialab/content";

/** River feature id -> [longitude, latitude] points from source to sea. */
export type RiverLines = Record<string, Array<[number, number]>>;

/** The map is about 600 units wide; points closer than about one unit cannot be told apart. */
const STEPS_ACROSS = 500;

type Point = [number, number];
const round = (v: number) => Math.round(v * 1000) / 1000;

/** Without the points closer than `gap` to the one before; the first and the last stay. */
function thinned(points: readonly (readonly [number, number])[], gap: number): Point[] {
  let last: readonly number[] | undefined;
  return points.filter((p, i) => {
    const keep = !last || i === points.length - 1 || Math.hypot(p[0] - last[0]!, p[1] - last[1]!) >= gap;
    if (keep) last = p;
    return keep;
  }).map((p) => [round(p[0]), round(p[1])]);
}

/** Every lake and river of a pack, for a map of the country's regions. A missing or damaged file gives none. */
export function waterOf(lakesFile: unknown, riversFile: unknown, gap: number): { lakes: Point[][]; rivers: Point[][] } {
  return {
    lakes: LakesFile.safeParse(lakesFile).data?.lakes.map((l) => thinned(l.outline, gap)) ?? [],
    rivers: RiversFile.safeParse(riversFile).data?.rivers.map((r) => thinned(r.points.map((p) => [p[0], p[1]]), gap)) ?? [],
  };
}

/** An invalid file, or a river the pack does not have, gives no line: the map then draws the pack's own path. */
export function riverLines(file: unknown, pack: Pick<ContentPack, "features" | "printTarget">): RiverLines {
  const parsed = RiversFile.safeParse(file);
  if (!parsed.success) return {};
  const rivers = new Set(pack.features.filter((f) => f.kind === "river").map((f) => f.id));
  const [[west], [east]] = pack.printTarget.bounds;
  const gap = Math.abs(east - west) / STEPS_ACROSS;
  const lines: RiverLines = {};
  for (const { featureId, points } of parsed.data.rivers) {
    if (!rivers.has(featureId)) continue;
    lines[featureId] = thinned(points.map((p) => [p[0], p[1]]), gap);
  }
  return lines;
}
