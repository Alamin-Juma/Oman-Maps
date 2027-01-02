/** Zooming and dragging a 2D map (docs/briefs/region-atlas.md). Pure; lengths are in the map's own units. */
type Point = readonly [number, number];
interface Size { width: number; height: number }
/** A point p of the map is seen at p * k + (x, y). */
export interface View { k: number; x: number; y: number }

export const WHOLE: View = { k: 1, x: 0, y: 0 };
const CLOSEST = 8;
/** How close the map goes by itself: the neighbours stay in sight. */
const FOCUS = 4;

/** Never past an edge. */
function kept(k: number, x: number, y: number, { width, height }: Size): View {
  const within = (v: number, length: number) => Math.min(0, Math.max(length * (1 - k), v)) || 0;
  return { k, x: within(x, width), y: within(y, height) };
}

/** Closer (factor over 1) or further, keeping `at`, a point on the screen, where it is. */
export function zoomed(view: View, factor: number, [ax, ay]: Point, size: Size): View {
  const k = Math.min(CLOSEST, Math.max(1, view.k * factor));
  const grow = k / view.k;
  return kept(k, ax - (ax - view.x) * grow, ay - (ay - view.y) * grow, size);
}

export const dragged = (view: View, dx: number, dy: number, size: Size): View => kept(view.k, view.x + dx, view.y + dy, size);

/** A place in the middle, with its surroundings. */
export function focusOn([[x0, y0], [x1, y1]]: readonly [Point, Point], size: Size): View {
  const k = Math.min(FOCUS, Math.max(1, 0.4 * Math.min(size.width / (x1 - x0), size.height / (y1 - y0))));
  return kept(k, size.width / 2 - ((x0 + x1) / 2) * k, size.height / 2 - ((y0 + y1) / 2) * k, size);
}
