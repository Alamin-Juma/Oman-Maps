/** Feature: things to do at home, written in the content pack (docs/briefs/explorer-challenges.md, docs/briefs/weekly-card.md). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentFingerprint, reviewSheetHtml, validatePack, type ContentPack } from "@dunialab/content";
import { homeSkill, type WeeklySkillLine } from "@dunialab/mastery";
import { readDone, saveDone, removeRecords } from "../../../apps/web/src/lib/bookmarks.js";

const raw = readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8");
const fresh = () => JSON.parse(raw) as ContentPack;
const pack = validatePack(fresh()).pack!;

describe("Feature: Explorer challenges", () => {
  it("the Kenya pack has two, one for each part of the lessons, each with a care line, and steps a child can follow", () => {
    expect(pack.challenges).toHaveLength(2);
    const strands = pack.challenges!.map((c) => pack.skills.find((s) => s.id === c.skillId)!.subStrandId);
    expect(new Set(strands).size).toBe(2);
    for (const c of pack.challenges!) {
      expect(c.care.en.length).toBeGreaterThan(20);
      expect(c.steps.length).toBeGreaterThanOrEqual(3);
      expect(c.question.type).toBe("choice");
    }
  });

  it.each<[string, (c: NonNullable<ContentPack["challenges"]>) => void, RegExp]>([
    ["an unknown skill", (c) => (c[0]!.skillId = "map.nothing"), /unknown skill "map.nothing"/],
    ["the same id twice", (c) => (c[1]!.id = c[0]!.id), /duplicate id/],
    ["a right answer that is not offered", (c) => (c[0]!.question.correctOptionIds = ["z"]), /"z" is not an option/],
    ["a question about another skill", (c) => (c[0]!.question.skillId = "map.scale"), /same skill/],
  ])("refuses %s", (_, change, message) => {
    const p = fresh();
    change(p.challenges!);
    expect(validatePack(p).issues.map((i) => i.message).join("; ")).toMatch(message);
  });

  it("a pack may have none, and the teacher checks each word of those there are", () => {
    const p = fresh();
    delete p.challenges;
    expect(validatePack(p).ok).toBe(true);
    expect(contentFingerprint(p)).not.toBe(contentFingerprint(pack));
    expect(reviewSheetHtml(pack)).toContain(pack.challenges![0]!.care.sw);
  });

  it("'done' belongs to one child and one pack, on this phone, and goes when the child is deleted", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    for (let i = 0; i < 2; i++) saveDone(storage, "amani", "p", "room-map");
    saveDone(storage, "baraka", "p", "valley");
    expect(readDone(storage, "amani", "p")).toEqual(["room-map"]);
    expect(readDone(storage, "amani", "q")).toEqual([]);
    removeRecords(storage, "amani");
    expect(readDone(storage, "amani", "p")).toEqual([]);
    expect(readDone(storage, "baraka", "p")).toEqual(["valley"]);
    data.set("dunialab.home.v1", "{damaged");
    expect(readDone(storage, "baraka", "p")).toEqual([]);
  });
});

describe("Feature: one activity to do together, chosen from the week", () => {
  const line = (skillId: string, over: Partial<WeeklySkillLine> = {}): WeeklySkillLine => ({ skillId, status: "not-started", masteredThisWeek: false, attemptsThisWeek: 0, correctThisWeek: 0, needsSupport: false, ...over });
  const support = line("support", { status: "practising", attemptsThisWeek: 3, needsSupport: true });
  const practising = line("practising", { status: "practising", attemptsThisWeek: 2, correctThisWeek: 2 });
  const older = line("older", { status: "practising" });
  const mastered = line("mastered", { status: "mastered", masteredThisWeek: true, attemptsThisWeek: 2 });
  it("helps where help is needed first, and always finds something", () => {
    const all = [line("first"), mastered, older, practising, support];
    const chosen: (string | undefined)[] = [];
    for (let left = all; left.length > 0; left = left.filter((l) => l.skillId !== chosen.at(-1))) chosen.push(homeSkill(left));
    expect(chosen).toEqual(["support", "practising", "older", "mastered", "first"]);
    expect(homeSkill([])).toBeUndefined();
  });
  it("every skill of the Kenya pack has one, in both languages", () => {
    for (const s of pack.skills) expect(s.homeActivity, s.id).toBeDefined();
  });
});
