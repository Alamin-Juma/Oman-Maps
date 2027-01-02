/**
 * The journey down a river (docs/briefs/moving-rivers.md): where the water has got to, and where the camera looks.
 * Pure: it works for any line of points from a source to a mouth.
 */
import type { LonLat } from "./geo.js";

/** [lon, lat, elevationMetres, distanceKm, widthHint], as in rivers.json. */
export type RiverPoint = readonly [number, number, number, number, number];

export interface JourneyMoment {
  /** How far the water has come. */
  km: number;
  /** What the camera looks at: near the front of the water, without the river's small bends. Local km. */
  x: number;
  z: number;
  heightKm: number;
  /** The way the water goes, clockwise from north, in radians. The camera looks the same way, from behind. */
  heading: number;
}

export type RiverStage = "source" | "flowing" | "mouth";
export const stageAt = (progress: number): RiverStage => (progress >= 1 ? "mouth" : progress < 0.15 ? "source" : "flowing");

/** Starts and ends gently. */
const gently = (p: number) => 0.5 * p + 0.5 * p * p * (3 - 2 * p);
/** The camera looks at the middle of this much river, as a share of its length, so small bends do not shake it. */
const LOOK = 0.02;
/** The flow's direction is taken across this much river on each side. */
const TURN = 0.1;

export function journeyOf(points: readonly RiverPoint[], toLocal: (p: readonly [number, number]) => [number, number]) {
  const lengthKm = points.at(-1)![3];
  const sample = (km: number): [number, number, number] => {
    const d = Math.max(0, Math.min(lengthKm, km));
    let lo = 0;
    let hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid]![3] <= d) lo = mid;
      else hi = mid;
    }
    const a = points[lo]!;
    const b = points[hi]!;
    const t = b[3] > a[3] ? (d - a[3]) / (b[3] - a[3]) : 1;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  /** The middle of the river between two distances. */
  const middle = (from: number, to: number): [number, number] => {
    let [x, z] = [0, 0];
    for (let i = 0; i <= 8; i++) {
      const p = toLocal(sample(from + ((to - from) * i) / 8) as unknown as [number, number]);
      x += p[0] / 9;
      z += p[1] / 9;
    }
    return [x, z];
  };
  /** When the water reaches the point of the river nearest to a place. */
  const progressTo = (place: readonly [number, number]): number => {
    const [x, z] = toLocal(place);
    const away = (p: RiverPoint) => { const [px, pz] = toLocal([p[0], p[1]]); return Math.hypot(px - x, pz - z); };
    const share = points.reduce((best, p) => (away(p) < away(best) ? p : best))[3] / lengthKm;
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (gently(mid) < share) lo = mid;
      else hi = mid;
    }
    return hi;
  };
  return {
    lengthKm,
    progressTo,
    pointAt: (km: number): LonLat => { const p = sample(km); return [p[0], p[1]]; },
    at(progress: number): JourneyMoment {
      const p = Math.max(0, Math.min(1, progress));
      const km = gently(p) * lengthKm;
      const [x, z] = middle(km - LOOK * lengthKm, km + LOOK * lengthKm);
      const back = middle(km - TURN * lengthKm, km);
      const ahead = middle(km, km + TURN * lengthKm);
      return { km, x, z, heightKm: sample(km)[2] / 1000, heading: Math.atan2(ahead[0] - back[0], -(ahead[1] - back[1])) };
    },
  };
}
export type Journey = ReturnType<typeof journeyOf>;
