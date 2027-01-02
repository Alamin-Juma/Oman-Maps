/**
 * "Find it" on a map of regions (docs/briefs/region-atlas.md). Practice only: it makes no learning event and moves no skill. Pure.
 */
import { shuffled } from "./shuffle.js";

export const FIND_IT_ROUND = 10;
/** Wrong taps before the place is shown. */
const WRONG_TAPS = 2;

export const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
export type Compass = (typeof COMPASS)[number];
type LonLat = readonly [number, number];

/** Which way to look on a north-up map. */
export function compassBetween(from: LonLat, to: LonLat): Compass {
  const east = (to[0] - from[0]) * Math.cos((((from[1] + to[1]) / 2) * Math.PI) / 180);
  const turn = (Math.atan2(east, to[1] - from[1]) * 4) / Math.PI;
  return COMPASS[(Math.round(turn) + 8) % 8]!;
}

/** What one child found at the first tap the last time it was asked, and what not; the longest ago first. */
export interface FoundRecord {
  readonly found: readonly string[];
  readonly missed: readonly string[];
}

export function recordFound({ found, missed }: FoundRecord, id: string, yes: boolean): FoundRecord {
  const without = (list: readonly string[]) => list.filter((x) => x !== id);
  return { found: yes ? [...without(found), id] : without(found), missed: yes ? without(missed) : [...without(missed), id] };
}

/** The places of the next round: those missed, then new ones, then those found longest ago; asked in a mixed order. */
export function chooseRound(ids: readonly string[], { found, missed }: FoundRecord, random: () => number, count = FIND_IT_ROUND): string[] {
  const has = new Set(ids);
  const known = new Set([...found, ...missed]);
  const fresh = shuffled(ids.filter((id) => !known.has(id)), random);
  return shuffled([...missed.filter((id) => has.has(id)), ...fresh, ...found.filter((id) => has.has(id))].slice(0, count), random);
}

export type TapResult =
  | { kind: "right"; tries: number }
  /** `shown`: the child has had enough tries and now sees the place. */
  | { kind: "wrong"; tapped: string; look: Compass; shown: boolean };

export class FindIt {
  readonly results: { id: string; found: boolean }[] = [];
  private at = 0;
  private wrong = 0;
  private done = false;

  constructor(readonly ids: readonly string[], private readonly centres: Readonly<Record<string, LonLat>>) {}

  /** The place to find; null at the end. */
  get asked(): string | null {
    return this.ids[this.at] ?? null;
  }

  /** Null when the tap does not count: the place was found already, or is being shown. */
  tap(id: string): TapResult | null {
    const asked = this.asked;
    if (asked === null || this.done) return null;
    if (id === asked) {
      this.done = true;
      this.results.push({ id, found: this.wrong === 0 });
      return { kind: "right", tries: this.wrong + 1 };
    }
    if (this.wrong >= WRONG_TAPS) return null;
    this.wrong++;
    return { kind: "wrong", tapped: id, look: compassBetween(this.centres[id]!, this.centres[asked]!), shown: this.wrong >= WRONG_TAPS };
  }

  next(): void {
    if (!this.done) return;
    this.at++;
    this.wrong = 0;
    this.done = false;
  }
}
