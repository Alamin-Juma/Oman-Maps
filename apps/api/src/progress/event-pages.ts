/**
 * One page of a child's learning events (durable learning, Part B; findings register R5).
 * Pure: the controller loads the events, this orders and pages them.
 *
 * Order: by time, then by event id in code-unit order (the same tie-break the mastery engine uses),
 * so every client pages the same way. The cursor is the id of the last event a page returned.
 */
import type { AttemptEvent } from "@dunialab/mastery";

export interface EventPage {
  events: AttemptEvent[];
  /** Pass as `after` to get the next page; null when this page is the last. */
  next: string | null;
}

const codeUnitOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** @returns the page, or null when `after` is not one of the events (a bad cursor, never "the end"). */
export function pageOfEvents(events: readonly AttemptEvent[], after: string | undefined, size: number): EventPage | null {
  // Instants, not strings: "09:00+03:00" and "06:00Z" are the same moment.
  const ordered = [...events].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || codeUnitOrder(a.eventId, b.eventId));
  let start = 0;
  if (after !== undefined) {
    const at = ordered.findIndex((e) => e.eventId === after);
    if (at < 0) return null;
    start = at + 1;
  }
  const page = ordered.slice(start, start + size);
  const more = start + size < ordered.length;
  return { events: page, next: more && page.length > 0 ? page[page.length - 1]!.eventId : null };
}
