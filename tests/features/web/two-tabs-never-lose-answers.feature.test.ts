/**
 * Durable learning, Part A (docs/briefs/durable-learning.md; findings register R3, CR22).
 *
 * A family phone may have the app open in two tabs. Every save re-reads what is stored and merges, but
 * another tab could still save in the instant between that re-read and the write, and its answer was
 * lost. Now every save runs inside a cross-tab exclusive lock (the browser's Web Locks API), so saves
 * cannot interleave. The screen never waits for the lock: an answer is on screen at once.
 *
 * The lock here is a stand-in with the same rules as `navigator.locks` (one holder at a time, in order).
 */
import { expect } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { EventQueue, type KeyValueStorage, type LockManagerLike } from "../../../apps/web/src/lib/queue.js";
import { feature, scenario } from "../support/gherkin.js";

const PACK = "ke.g5.sst.kenya-explorer";
let n = 0;
const play = (profileId: string): AttemptEvent => ({
  eventId: `two-tabs-${++n}`,
  profileId,
  skillId: "map.elements",
  taskId: "m1-t1-title",
  kind: "choice",
  correct: true,
  occurredAt: "2027-01-11T06:00:00Z",
  context: "mission",
});

/** One phone's storage, shared by its tabs. */
function phone() {
  const data = new Map<string, string>();
  let full = false;
  const storage: KeyValueStorage & { fill(on: boolean): void } = {
    fill: (on) => (full = on),
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (full) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
  return storage;
}

/** Same rules as navigator.locks for one lock name: one holder at a time, first come first served. */
function locks(): LockManagerLike & { requests: () => number } {
  let chain: Promise<unknown> = Promise.resolve();
  let requests = 0;
  return {
    requests: () => requests,
    request: (_name, task) => {
      requests++;
      const run = chain.then(() => task());
      chain = run.catch(() => {});
      return run;
    },
  };
}

feature("Two tabs on one phone never lose each other's answers", () => {
  scenario("a tab that saves in the instant between another tab's re-read and its write keeps its answer (CR22)", async ({ given, when, then }) => {
    const storage = phone();
    const shared = locks();
    const tabOne = new EventQueue(storage, { locks: shared });
    const tabTwo = new EventQueue(storage, { locks: shared });
    const fromOne = play("amani");
    const fromTwo = play("baraka");
    await given("tab two answers at the exact moment tab one has read the stored answers but not yet written", () => {
      const realSet = storage.setItem.bind(storage);
      let interleaved = false;
      storage.setItem = (k, v) => {
        if (!interleaved) {
          interleaved = true;
          tabTwo.add(PACK, [fromTwo]); // the window that used to lose an answer
        }
        return realSet(k, v);
      };
    });
    await when("both tabs finish saving", async () => {
      tabOne.add(PACK, [fromOne]);
      await Promise.all([tabOne.settled(), tabTwo.settled()]);
    });
    await then("both answers are on the phone", () => {
      const onPhone = new EventQueue(storage);
      expect(onPhone.all(PACK, "amani").map((e) => e.eventId)).toEqual([fromOne.eventId]);
      expect(onPhone.all(PACK, "baraka").map((e) => e.eventId)).toEqual([fromTwo.eventId]);
      expect(shared.requests()).toBeGreaterThanOrEqual(2); // every save went through the lock
    });
  });

  scenario("the answer is on screen at once, before the save finishes", async ({ when, then, and }) => {
    const q = new EventQueue(phone(), { locks: locks() });
    const answer = play("amani");
    await when("the child answers", () => q.add(PACK, [answer]));
    await then("the progress shows it straight away", () => expect(q.all(PACK, "amani")).toHaveLength(1));
    await and("it is saved once the lock is free", async () => {
      await q.settled();
      expect(q.notSaved).toBe(false);
    });
  });

  scenario("if the lock cannot be taken, the answer stays and the app says it is not saved", async ({ given, when, then }) => {
    const failing: LockManagerLike = { request: () => Promise.reject(new Error("lock unavailable")) };
    const q = new EventQueue(phone(), { locks: failing });
    await given("a browser whose lock request fails", () => {});
    await when("the child answers", async () => {
      q.add(PACK, [play("amani")]);
      await q.settled();
    });
    await then("the answer is kept for this session, with the not-saved warning", () => {
      expect(q.all(PACK, "amani")).toHaveLength(1);
      expect(q.notSaved).toBe(true);
    });
  });

  scenario("storage full while holding the lock: kept in memory, then saved with the other tab's answers once space is back", async ({ given, when, then }) => {
    const storage = phone();
    const shared = locks();
    const tabOne = new EventQueue(storage, { locks: shared });
    const tabTwo = new EventQueue(storage, { locks: shared });
    const [a, b, c] = [play("amani"), play("baraka"), play("amani")];
    await given("tab one could not save because the phone was full", async () => {
      storage.fill(true);
      tabOne.add(PACK, [a]);
      await tabOne.settled();
      expect(tabOne.notSaved).toBe(true);
    });
    await when("space is freed, tab two saves, then tab one answers again", async () => {
      storage.fill(false);
      tabTwo.add(PACK, [b]);
      await tabTwo.settled();
      tabOne.add(PACK, [c]);
      await tabOne.settled();
    });
    await then("all three answers are on the phone and the warning is gone", () => {
      const onPhone = new EventQueue(storage);
      expect(onPhone.all(PACK, "amani").map((e) => e.eventId).sort()).toEqual([a.eventId, c.eventId].sort());
      expect(onPhone.all(PACK, "baraka").map((e) => e.eventId)).toEqual([b.eventId]);
      expect(tabOne.notSaved).toBe(false);
    });
  });

  scenario("positive control: without the lock (an older browser) the app still works as before", async ({ then }) => {
    await then("an answer is saved at once", () => {
      const storage = phone();
      const q = new EventQueue(storage);
      q.add(PACK, [play("amani")]);
      expect(new EventQueue(storage).all(PACK, "amani")).toHaveLength(1);
    });
  });
});
