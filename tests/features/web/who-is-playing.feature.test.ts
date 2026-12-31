/** Feature: several children on one phone, each opened with their own pictures, with no connection (docs/briefs/shared-phone.md, D5). */
import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { readPlace, readPlay, removeRecords, savePlace, savePlay } from "../../../apps/web/src/lib/bookmarks.js";
import { erasePhone, Family, LOCK_AFTER_MS, shouldLock } from "../../../apps/web/src/lib/family.js";
import { PICTURES as OFFERED } from "../../../apps/web/src/lib/pictures.js";
import { EventQueue, type KeyValueStorage } from "../../../apps/web/src/lib/queue.js";

const PICTURES = ["lion", "mango", "drum"];
const WRONG = ["sun", "moon", "fish"];
const amani = { id: "a", nickname: "Amani", grade: 5, picturesTag: "tag-1" };
const baraka = { id: "b", nickname: "Baraka", grade: 4, picturesTag: "tag-2" };
const offline = async () => { throw new TypeError("Failed to fetch"); };
const neverAsk = async () => { throw new Error("the server must not be asked"); };
function phone(data = new Map<string, string>()): { storage: Required<KeyValueStorage>; data: Map<string, string> } {
  return { data, storage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) } };
}

describe("Feature: who is playing", () => {
  it("Given a child added on this phone, When it is opened later with no connection, Then their pictures open it in any order", async () => {
    const { storage, data } = phone();
    const family = new Family(storage);
    family.update([amani, baraka]);
    await family.remember("a", PICTURES);
    const later = new Family(storage); // the app opened again
    expect(later.children.map((c) => c.nickname)).toEqual(["Amani", "Baraka"]);
    expect(await later.open("a", ["drum", "lion", "mango"], 0, neverAsk)).toEqual({ kind: "right" });
    expect(await later.open("a", WRONG, 0, neverAsk)).toEqual({ kind: "wrong" });
    expect([...data.values()].join()).not.toMatch(/lion|mango|drum/); // only a hash is kept
  });

  it("Given a new phone, Then the server checks once and the phone remembers; with no connection it says so", async () => {
    const family = new Family(phone().storage);
    family.update([amani]);
    expect(await family.open("a", PICTURES, 0, offline)).toEqual({ kind: "needs-connection" });
    let asked = 0;
    const server = async (p: string[]) => { asked++; return p.includes("lion"); };
    expect(await family.open("a", WRONG, 0, server)).toEqual({ kind: "wrong" });
    expect(await family.open("a", PICTURES, 0, server)).toEqual({ kind: "right" });
    expect(await family.open("a", PICTURES, 0, neverAsk)).toEqual({ kind: "right" });
    expect(asked).toBe(2);
  });

  it("Given three wrong tries, Then the child waits 30 seconds, and opening the app again does not skip it", async () => {
    const { storage } = phone();
    const family = new Family(storage);
    family.update([amani, baraka]);
    await family.remember("a", PICTURES);
    await family.remember("b", PICTURES);
    expect(await family.open("a", WRONG, 1_000, neverAsk)).toEqual({ kind: "wrong" });
    expect(await family.open("a", WRONG, 2_000, neverAsk)).toEqual({ kind: "wrong" });
    expect(await family.open("a", WRONG, 3_000, neverAsk)).toEqual({ kind: "wait", seconds: 30 });
    const again = new Family(storage);
    expect(await again.open("a", PICTURES, 13_000, neverAsk)).toEqual({ kind: "wait", seconds: 20 });
    expect(await again.open("b", PICTURES, 13_000, neverAsk)).toEqual({ kind: "right" }); // a brother is not held up
    expect(await again.open("a", PICTURES, 33_001, neverAsk)).toEqual({ kind: "right" });
    expect(await again.open("a", WRONG, 34_000, neverAsk)).toEqual({ kind: "wrong" }); // the count starts again
  });

  it("Given a phone clock moved back, Then nobody waits longer than 30 seconds", async () => {
    const family = new Family(phone().storage);
    family.update([amani]);
    await family.remember("a", PICTURES);
    for (let i = 0; i < 3; i++) await family.open("a", WRONG, 1_000_000, neverAsk);
    expect(await family.open("a", PICTURES, 0, neverAsk)).toEqual({ kind: "right" });
  });

  it("Given the pictures were changed on another phone, When this phone hears of it, Then the old ones stop working", async () => {
    const family = new Family(phone().storage);
    family.update([amani]);
    await family.remember("a", PICTURES);
    family.update([amani]); // nothing changed: still remembered
    expect(await family.open("a", PICTURES, 0, neverAsk)).toEqual({ kind: "right" });
    family.update([{ ...amani, picturesTag: "tag-9" }]);
    expect(await family.open("a", PICTURES, 0, async () => false)).toEqual({ kind: "wrong" });
  });

  it("Given a child deleted on another phone, Then this phone says so until its copy is removed", () => {
    const { storage } = phone();
    const family = new Family(storage);
    family.update([amani, baraka]);
    family.update([baraka]);
    expect(family.children.map((c) => c.id)).toEqual(["b"]);
    expect(new Family(storage).deletedElsewhere).toEqual([{ id: "a", nickname: "Amani" }]);
    family.forget("a");
    expect(new Family(storage).deletedElsewhere).toEqual([]);
  });

  it("When the family signs out, Then no name or hash stays on the phone", async () => {
    const { storage, data } = phone();
    const family = new Family(storage);
    family.update([amani]);
    await family.remember("a", PICTURES);
    family.clear();
    expect(data.size).toBe(0);
    expect(family.children).toEqual([]);
  });

  it("Given damaged saved data, Then the app still opens", () => {
    for (const bad of ["{", "[]", '{"children":[{"id":1}]}']) expect(new Family(phone(new Map([["dunialab.family.v1", bad]])).storage).children).toEqual([]);
  });

  it("locks a child who has been away for 10 minutes, not one who looked away", () => {
    expect(shouldLock(1_000, 1_000 + LOCK_AFTER_MS - 1)).toBe(false);
    expect(shouldLock(1_000, 1_000 + LOCK_AFTER_MS)).toBe(true);
    expect(shouldLock(null, 1e12)).toBe(false);
  });
});

describe("Feature: a child's answers can be removed from this phone (D1)", () => {
  const event = (id: string, profileId: string): AttemptEvent => ({ eventId: id, profileId, skillId: "s", taskId: "t", kind: "choice", correct: true, occurredAt: "2027-01-11T06:00:00Z", context: "mission" });
  const locks = { request: async <T,>(_: string, task: () => T | Promise<T>) => task() };
  it.each([["with a cross-tab lock", { locks }], ["without one", {}]])("removes one child's answers and nobody else's, %s", async (_, options) => {
    const { storage, data } = phone();
    const queue = new EventQueue(storage, options);
    queue.add("p", [event("1", "a"), event("2", "b")]);
    data.set("dunialab.events.v1.damaged", '"a copy that may hold the child\'s answers"');
    queue.removeLearner("a");
    await queue.settled();
    const reopened = new EventQueue(storage);
    expect(reopened.all("p", "a")).toEqual([]);
    expect(reopened.all("p", "b")).toHaveLength(1);
    expect(data.has("dunialab.events.v1.damaged")).toBe(false);
  });

  it("counts the answers still waiting, for one learner in every pack, or for the whole phone", () => {
    const queue = new EventQueue(phone().storage);
    queue.add("p", [event("1", "a"), event("2", "b")]);
    queue.add("q", [event("3", "a")]);
    queue.markSynced(["1"]);
    expect([queue.waiting("a"), queue.waiting("b"), queue.waiting()]).toEqual([1, 1, 2]);
  });

  it("removes one child's place and play time, not another's", () => {
    const { storage } = phone();
    const place = { missionId: "m", missionCode: "1.1", eventIds: ["1"], hint: null };
    for (const id of ["a", "b"]) {
      savePlace(storage, id, "p", place);
      savePlay(storage, id, { activeMs: 1, lastAt: 1, nextBreakMs: 1, away: false });
    }
    removeRecords(storage, "a");
    expect([readPlace(storage, "a", "p", "m"), readPlay(storage, "a")]).toEqual([null, null]);
    expect(readPlace(storage, "b", "p", "m")).toMatchObject(place);
    expect(readPlay(storage, "b")).not.toBeNull();
  });

  it("can empty the phone of everything DuniaLab saved, and touches nothing else", () => {
    const data = new Map([["dunialab.events.v1", "[]"], ["dunialab.token", "t"], ["dunialab.anything.later", "x"], ["another-app", "keep"]]);
    erasePhone({ get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, removeItem: (k) => void data.delete(k) });
    expect([...data.keys()]).toEqual(["another-app"]);
  });
});

describe("Feature: the secret pictures", () => {
  it("offers twelve different pictures, named in both languages for a child who listens to the screen", () => {
    expect(OFFERED).toHaveLength(12);
    for (const key of ["id", "emoji", "sw"] as const) expect(new Set(OFFERED.map((p) => p[key])).size).toBe(12);
  });
});
