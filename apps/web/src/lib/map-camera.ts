/**
 * Where the 2D map looks when it glides to an answer (docs/briefs/motion.md). Pure.
 */
import type { Feature, Task } from "@dunialab/content";

/** What the map shows after an answer on the map. */
export interface MapMoment {
  /** The place the child tapped. */
  tappedId: string;
  /** The place that was asked for. */
  revealId: string;
  correct: boolean;
  /** Whether the map moves in on the answer. */
  glide: boolean;
  /** Different for every answer, so the same movement can play again. */
  n: number;
}

/**
 * Whether the map may move in on `place` while the next question is asked. Never when that question is on the
 * map (the child needs all of it), nor when its right answer names this place (the map would point at it).
 */
export function glidesTo(next: Task | null | undefined, place: Pick<Feature, "name">): boolean {
  if (next?.type === "locate") return false;
  if (next?.type !== "choice") return true;
  return !next.options.some((o) => next.correctOptionIds.includes(o.id) && o.text.en.includes(place.name.en));
}

/** The point of a line nearest to a place, so a river's marker stands on the river. */
export function nearestTo(line: ReadonlyArray<readonly [number, number]>, place: readonly [number, number]): readonly [number, number] {
  let best = place;
  let least = Infinity;
  for (const point of line) {
    const distance = Math.hypot(point[0] - place[0], point[1] - place[1]);
    if (distance < least) [best, least] = [point, distance];
  }
  return best;
}

/**
 * CSS transform (origin at the top left) that puts a point in the middle, without showing past an edge.
 * Percentages of the map itself, so it is right at any screen size.
 */
export function cameraTransform([x, y]: readonly [number, number], size: { width: number; height: number }, zoom: number): string {
  const shift = (at: number, length: number) => Math.min(0, Math.max((1 - zoom) * 100, 50 - (at / length) * zoom * 100));
  return `translate(${shift(x, size.width).toFixed(3)}%, ${shift(y, size.height).toFixed(3)}%) scale(${zoom})`;
}
