/**
 * Bring a child's synced progress onto this phone (durable learning, Part B; findings register R5).
 *
 * Fetches the child's events for one pack, page by page, and keeps them as already synced: the
 * progress panel then agrees with the parent's report, and nothing is sent to the server twice.
 * Answers waiting on this phone are kept and still sent. An event the server returns for another
 * child is never stored (the owner of an event never changes).
 */
import type { AttemptEvent } from "@dunialab/mastery";
import type { EventQueue } from "./queue.js";

export interface RecoveryClient {
  events(profileId: string, packId: string, after?: string): Promise<{ events: AttemptEvent[]; next: string | null }>;
}

export interface RecoveryOutcome {
  /** Events that were new to this phone. */
  added: number;
  pages: number;
  /** Set when recovery stopped early (no connection, a refusal, a bad answer); what arrived is kept. */
  error?: unknown;
}

export async function recoverProgress(queue: EventQueue, client: RecoveryClient, packId: string, profileId: string): Promise<RecoveryOutcome> {
  const outcome: RecoveryOutcome = { added: 0, pages: 0 };
  const seenCursors = new Set<string>();
  let after: string | undefined;
  try {
    for (;;) {
      const page = await client.events(profileId, packId, after);
      outcome.pages++;
      const mine = page.events.filter((e) => e.profileId === profileId);
      const known = new Set(queue.all(packId, profileId).map((e) => e.eventId));
      outcome.added += mine.filter((e) => !known.has(e.eventId)).length;
      queue.addSynced(packId, mine);
      if (page.next === null) break;
      if (seenCursors.has(page.next)) throw new Error("the server repeated a page; recovery stopped");
      seenCursors.add(page.next);
      after = page.next;
    }
  } catch (error) {
    outcome.error = error;
  }
  return outcome;
}
