import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { EventQueue, type KeyValueStorage, type LockManagerLike } from "../src/lib/queue.js";
import { recoverProgress, type RecoveryClient } from "../src/lib/recover.js";

const ev = (id: string, profileId = "child"): AttemptEvent => ({
  eventId: id, profileId, skillId: "s", taskId: "t", kind: "choice", correct: true, occurredAt: "2027-01-11T06:00:00Z", context: "mission",
});
const memory = (): KeyValueStorage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const serving = (pages: Array<{ events: AttemptEvent[]; next: string | null }>): RecoveryClient & { calls: Array<string | undefined> } => {
  const calls: Array<string | undefined> = [];
  return { calls, events: async (_p, _k, after) => (calls.push(after), pages[calls.length - 1]!) };
};

describe("EventQueue.addSynced (durable learning Part B)", () => {
  it("adds unknown events as synced and marks a known unsynced one as synced, never twice", () => {
    const q = new EventQueue(memory());
    q.add("p", [ev("a")]);
    q.addSynced("p", [ev("a"), ev("b")]);
    expect(q.all("p", "child").map((e) => e.eventId).sort()).toEqual(["a", "b"]);
    expect(q.unsynced("p", "child")).toEqual([]);
  });

  it("does the same inside the cross-tab lock", async () => {
    let chain: Promise<unknown> = Promise.resolve();
    const locks: LockManagerLike = { request: (_n, task) => { const run = chain.then(() => task()); chain = run.catch(() => {}); return run; } };
    const storage = memory();
    const q = new EventQueue(storage, { locks });
    q.addSynced("p", [ev("a")]);
    await q.settled();
    expect(new EventQueue(storage).all("p", "child")).toHaveLength(1);
    expect(new EventQueue(storage).unsynced("p", "child")).toEqual([]);
  });
});

describe("recoverProgress", () => {
  it("follows the cursor until the server says there is no more", async () => {
    const client = serving([{ events: [ev("a")], next: "a" }, { events: [ev("b")], next: null }]);
    const q = new EventQueue(memory());
    expect(await recoverProgress(q, client, "p", "child")).toEqual({ added: 2, pages: 2 });
    expect(client.calls).toEqual([undefined, "a"]);
  });

  it("stops after a page that adds a cursor it has already seen (a server bug must not loop forever)", async () => {
    const client = serving([{ events: [ev("a")], next: "a" }, { events: [ev("a")], next: "a" }]);
    const outcome = await recoverProgress(new EventQueue(memory()), client, "p", "child");
    expect(outcome.error).toBeDefined();
    expect(client.calls).toHaveLength(2);
  });

  it("counts only events that were new to the phone", async () => {
    const q = new EventQueue(memory());
    q.addSynced("p", [ev("a")]);
    expect((await recoverProgress(q, serving([{ events: [ev("a"), ev("b")], next: null }]), "p", "child")).added).toBe(1);
  });
});
