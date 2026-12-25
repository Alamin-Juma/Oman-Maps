import { describe, expect, it } from "vitest";
import { touched, type Bookmark } from "@dunialab/mission";
import { readPlace, readPlay, savePlace, savePlay } from "../src/lib/bookmarks.js";
import type { KeyValueStorage } from "../src/lib/queue.js";

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const place = (missionId: string, eventIds: string[] = ["1"]): Bookmark => ({ missionId, missionCode: "c", eventIds, hint: null });
const MINUTE = 60_000;

describe("the child's place", () => {
  it("is kept for each child, pack and mission separately", () => {
    const s = memory();
    savePlace(s, "amani", "pack", place("m1"));
    savePlace(s, "amani", "pack", place("m2", ["2"]));
    savePlace(s, "amani", "pack", place("m1", ["1", "3"])); // moved on
    expect(readPlace(s, "amani", "pack", "m1")?.eventIds).toEqual(["1", "3"]);
    expect(readPlace(s, "amani", "pack", "m2")?.eventIds).toEqual(["2"]);
    expect(readPlace(s, "baraka", "pack", "m1")).toBeNull();
    expect(readPlace(s, "amani", "other", "m1")).toBeNull();
  });

  it("is absent, not broken, when storage is damaged, full or blocked", () => {
    for (const bad of ["{", "7", '[{"profileId":"amani"}]', "null"]) {
      const s = memory();
      s.data.set("dunialab.places.v1", bad);
      s.data.set("dunialab.play.v1", bad);
      expect(readPlace(s, "amani", "pack", "m1")).toBeNull();
      expect(readPlay(s, "amani")).toBeNull();
    }
    const full: KeyValueStorage = { getItem: () => null, setItem: () => { throw new Error("full"); } };
    savePlace(full, "amani", "pack", place("m1"));
    savePlay(full, "amani", touched(null, 0));
    expect(readPlace(full, "amani", "pack", "m1")).toBeNull();
  });
});

describe("play time on the phone", () => {
  it("belongs to one child, and is not kept once it no longer matters", () => {
    const s = memory();
    savePlay(s, "amani", touched(touched(null, 0), MINUTE));
    savePlay(s, "baraka", touched(null, 2 * MINUTE));
    expect(readPlay(s, "amani")?.activeMs).toBe(MINUTE);
    expect(readPlay(s, "baraka")?.activeMs).toBe(0);
    savePlay(s, "baraka", touched(null, 20 * MINUTE));
    expect(readPlay(s, "amani")).toBeNull();
  });

  it("two tabs share one count, so no minute counts twice", () => {
    const s = memory();
    for (const minute of [0, 1, 2, 3]) for (let tab = 0; tab < 2; tab++) savePlay(s, "amani", touched(readPlay(s, "amani"), minute * MINUTE));
    expect(readPlay(s, "amani")?.activeMs).toBe(3 * MINUTE);
  });
});
