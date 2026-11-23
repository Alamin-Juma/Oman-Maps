/**
 * Durable learning, Part B, on the phone (docs/briefs/durable-learning.md; findings register R5).
 *
 * When a parent picks a child on a phone, the app fetches that child's synced events and keeps them as
 * already synced: the progress panel then agrees with the parent's report, nothing is sent twice, and
 * answers already waiting on this phone are kept and still sent.
 */
import { expect } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { DuniaApi } from "../../../apps/web/src/lib/api.js";
import { EventQueue, type KeyValueStorage } from "../../../apps/web/src/lib/queue.js";
import { recoverProgress } from "../../../apps/web/src/lib/recover.js";
import { feature, scenario } from "../support/gherkin.js";

const PACK = "ke.g5.sst.kenya-explorer";
const CHILD = "11111111-1111-4111-8111-111111111111";
let n = 0;
const answer = (minute: number): AttemptEvent => ({
  eventId: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  profileId: CHILD,
  skillId: "map.elements",
  taskId: "m1-t1-title",
  kind: "choice",
  correct: true,
  occurredAt: `2027-01-11T06:${String(minute).padStart(2, "0")}:00.000Z`,
  context: "mission",
});
const memory = (): KeyValueStorage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

/** A server holding these events, answering in pages of `size`, counting what is sent to it. */
function server(events: AttemptEvent[], size = 500) {
  const seen = { gets: 0, syncs: 0 };
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "POST") {
      seen.syncs++;
      const body = JSON.parse(String(init?.body)) as { events: AttemptEvent[] };
      return new Response(JSON.stringify({ accepted: body.events.length, duplicates: 0, skills: [] }), { status: 200 });
    }
    seen.gets++;
    const after = new URL(url).searchParams.get("after");
    const start = after ? events.findIndex((e) => e.eventId === after) + 1 : 0;
    const page = events.slice(start, start + size);
    const next = start + size < events.length ? page.at(-1)!.eventId : null;
    return new Response(JSON.stringify({ events: page, next }), { status: 200 });
  }) as typeof fetch;
  return { api: new DuniaApi("http://api.test", () => "token", fetchImpl), seen };
}

feature("A new phone recovers the child's progress", () => {
  scenario("a fresh phone shows the progress that was synced from another phone", async ({ given, when, then, and }) => {
    const q = new EventQueue(memory());
    const onServer = [answer(1), answer(2), answer(3)];
    const { api } = server(onServer);
    let outcome: Awaited<ReturnType<typeof recoverProgress>> | undefined;
    await given("a phone that has never seen this child", () => expect(q.all(PACK, CHILD)).toEqual([]));
    await when("the parent picks the child", async () => {
      outcome = await recoverProgress(q, api, PACK, CHILD);
    });
    await then("the three answers are on this phone", () => {
      expect(q.all(PACK, CHILD).map((e) => e.eventId).sort()).toEqual(onServer.map((e) => e.eventId).sort());
      expect(outcome).toMatchObject({ added: 3 });
    });
    await and("they count as already synced, so nothing is sent again", () => expect(q.unsynced(PACK, CHILD)).toEqual([]));
  });

  scenario("answers already on the phone are neither duplicated nor lost", async ({ given, when, then }) => {
    const q = new EventQueue(memory());
    const both = answer(4);
    const onlyHere = answer(5);
    const onlyThere = answer(6);
    await given("one answer on both, one only here (not yet synced), one only on the server", () => {
      q.add(PACK, [both, onlyHere]);
    });
    await when("progress is recovered", async () => {
      await recoverProgress(q, server([both, onlyThere]).api, PACK, CHILD);
    });
    await then("the phone holds each answer once, and the one only here is still waiting to sync", () => {
      expect(q.all(PACK, CHILD).map((e) => e.eventId).sort()).toEqual([both, onlyHere, onlyThere].map((e) => e.eventId).sort());
      expect(q.unsynced(PACK, CHILD).map((e) => e.eventId)).toEqual([onlyHere.eventId]);
    });
  });

  scenario("many answers arrive over several pages", async ({ when, then }) => {
    const q = new EventQueue(memory());
    const onServer = Array.from({ length: 7 }, (_, i) => answer(10 + i));
    const { api, seen } = server(onServer, 3);
    await when("progress is recovered", async () => {
      await recoverProgress(q, api, PACK, CHILD);
    });
    await then("all seven are on the phone, fetched in three pages", () => {
      expect(q.all(PACK, CHILD)).toHaveLength(7);
      expect(seen.gets).toBe(3);
    });
  });

  scenario("without a connection, nothing changes and the parent is told why", async ({ when, then }) => {
    const q = new EventQueue(memory());
    q.add(PACK, [answer(20)]);
    const offline = new DuniaApi("http://api.test", () => "token", (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    let outcome: Awaited<ReturnType<typeof recoverProgress>> | undefined;
    await when("recovery is tried offline", async () => {
      outcome = await recoverProgress(q, offline, PACK, CHILD);
    });
    await then("the phone keeps what it had, and the outcome says it failed", () => {
      expect(q.all(PACK, CHILD)).toHaveLength(1);
      expect(outcome!.added).toBe(0);
      expect(outcome!.error).toBeDefined();
    });
  });

  scenario("an event for another child in the server's answer is never stored", async ({ then }) => {
    await then("it is ignored, and the rest are kept", async () => {
      const q = new EventQueue(memory());
      const stray = { ...answer(30), profileId: "22222222-2222-4222-8222-222222222222" };
      await recoverProgress(q, server([answer(31), stray]).api, PACK, CHILD);
      expect(q.all(PACK, CHILD)).toHaveLength(1);
      expect(q.all(PACK, stray.profileId)).toEqual([]);
    });
  });
});
