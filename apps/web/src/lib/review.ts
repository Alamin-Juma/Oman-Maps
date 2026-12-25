/**
 * What the quick review needs from the child's saved answers (docs/briefs/spaced-review.md).
 * "Today" is the child's local day, not the UTC one: at 1 a.m. in Nairobi it is already today.
 */
import type { ContentPack, Locale } from "@dunialab/content";
import { computeSkillStates, DEFAULT_RULES, localDay, ordinal, type AttemptEvent } from "@dunialab/mastery";

export const childsToday = (now: Date = new Date()): string => localDay(now.toISOString(), DEFAULT_RULES.utcOffsetMinutes);

/** "Next review: Friday 15 January", or null when nothing is scheduled after today. */
export function nextReviewNote(pack: Pick<ContentPack, "skills">, events: readonly AttemptEvent[], today: string, locale: Locale): string | null {
  const states = computeSkillStates(events);
  const next = pack.skills
    .map((s) => (Object.hasOwn(states, s.id) ? states[s.id]!.nextReviewDay : null))
    .filter((d): d is string => d !== null && d > today)
    .sort(ordinal)[0];
  if (!next) return null;
  // The day is a plain calendar date, so it is formatted in UTC to stay that date everywhere.
  const day = new Date(`${next}T00:00:00Z`).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");
  return locale === "sw" ? `Marudio yajayo: ${day}` : `Next review: ${day}`;
}
