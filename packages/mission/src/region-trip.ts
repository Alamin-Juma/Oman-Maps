/** A trip across a map of regions, from neighbour to neighbour (docs/briefs/map-games.md). Practice only. Pure. */

export type Neighbours = Readonly<Record<string, readonly string[]>>;

/** Borders to cross: enough to think about, few enough to finish. */
export const TRIP_BORDERS = { least: 3, most: 6 } as const;

/** How many borders lie between a region and every region that can be reached from it. */
function bordersFrom(neighbours: Neighbours, from: string): Map<string, { borders: number; before: string | null }> {
  const reached = new Map([[from, { borders: 0, before: null as string | null }]]);
  for (const [id, { borders }] of reached) { // also visits what is added on the way
    for (const n of neighbours[id] ?? []) if (!reached.has(n)) reached.set(n, { borders: borders + 1, before: id });
  }
  return reached;
}

/** One of the shortest ways, both ends included; null when the two are not joined by land. */
export function wayBetween(neighbours: Neighbours, from: string, to: string): string[] | null {
  const reached = bordersFrom(neighbours, from);
  if (!reached.has(to)) return null;
  const way: string[] = [];
  for (let at: string | null = to; at !== null; at = reached.get(at)!.before) way.unshift(at);
  return way;
}

/** Null when no two regions touch. On a small map, the longest trip it has. */
export function chooseTrip(neighbours: Neighbours, random: () => number): { from: string; to: string } | null {
  const pairs = Object.keys(neighbours).flatMap((from) => [...bordersFrom(neighbours, from)].map(([to, { borders }]) => ({ from, to, borders })));
  const longest = Math.min(TRIP_BORDERS.most, pairs.reduce((most, p) => Math.max(most, p.borders), 0));
  if (longest === 0) return null;
  const good = pairs.filter((p) => p.borders <= longest && p.borders >= Math.min(TRIP_BORDERS.least, longest));
  const { from, to } = good[Math.floor(random() * good.length)]!;
  return { from, to };
}

export type TripTap = { kind: "step"; arrived: boolean } | { kind: "back" } | { kind: "far"; tapped: string; from: string };

export class RegionTrip {
  /** Every region on the way so far. */
  readonly path: string[];
  readonly shortest: readonly string[];

  constructor(private readonly neighbours: Neighbours, from: string, readonly to: string) {
    const way = wayBetween(neighbours, from, to);
    if (!way) throw new Error(`There is no way from "${from}" to "${to}"`);
    this.path = [from];
    this.shortest = way;
  }

  get at(): string {
    return this.path.at(-1)!;
  }
  get arrived(): boolean {
    return this.at === this.to;
  }

  /** Null when the tap changes nothing: the traveller is there already, or the trip is over. */
  tap(id: string): TripTap | null {
    if (this.arrived || id === this.at) return null;
    const before = this.path.indexOf(id);
    if (before >= 0) {
      this.path.length = before + 1;
      return { kind: "back" };
    }
    if (!this.neighbours[this.at]?.includes(id)) return { kind: "far", tapped: id, from: this.at };
    this.path.push(id);
    return { kind: "step", arrived: this.arrived };
  }
}
