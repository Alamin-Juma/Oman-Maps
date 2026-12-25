/**
 * When to suggest a break (docs/briefs/break-and-resume.md; product definition, Wellbeing). Pure.
 *
 * Counts play, not the clock: time passes only while the child is touching the app. It never locks anyone out.
 * Specified by fixtures/play-time.json, which the C# version must pass too.
 */
const MINUTE = 60_000;

export const PLAY_RULES = {
  /** Play before the first suggestion (founder, 25 Dec 2026). */
  breakAfterMs: 20 * MINUTE,
  /** Play between one suggestion and the next, when the child carries on. */
  againAfterMs: 10 * MINUTE,
  /** A pause this long is a rest: the count starts again. */
  restMs: 10 * MINUTE,
  /** After this long without a touch, nobody is playing. */
  idleMs: 2 * MINUTE,
} as const;

export interface PlayTime {
  activeMs: number;
  /** Epoch milliseconds of the last sign of play. */
  lastAt: number;
  /** The app went out of sight at `lastAt`: nothing counts until the next touch. */
  away: boolean;
  /** Play time at which a break is next suggested. */
  nextBreakMs: number;
}

/** The child touched the app. */
export function touched(time: PlayTime | null, now: number): PlayTime {
  const gap = time ? now - time.lastAt : 0; // negative when the phone's clock was moved back
  if (!time || gap >= PLAY_RULES.restMs) return { activeMs: 0, lastAt: now, away: false, nextBreakMs: PLAY_RULES.breakAfterMs };
  const played = time.away ? 0 : Math.max(0, Math.min(gap, PLAY_RULES.idleMs));
  return { ...time, activeMs: time.activeMs + played, lastAt: now, away: false };
}

/** The app went out of sight. */
export const awayFrom = (time: PlayTime | null, now: number): PlayTime => ({ ...touched(time, now), away: true });

export const breakDue = (time: PlayTime | null): boolean => time !== null && time.activeMs >= time.nextBreakMs;

/** A break was suggested, whatever the child chose: do not ask again at once. */
export const breakSuggested = (time: PlayTime): PlayTime => ({ ...time, nextBreakMs: time.activeMs + PLAY_RULES.againAfterMs });
