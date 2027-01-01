import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { endOfYear, newClassCode, readClassCode } from "../src/classes/class-code.js";
import { classTable } from "../src/classes/class-table.js";
import { teachAgain } from "../src/classes/teach-again.js";

describe("class codes", () => {
  it("are eight letters and digits nobody confuses, and are not repeated", () => {
    const codes = Array.from({ length: 500 }, newClassCode);
    for (const c of codes) expect(c).toMatch(/^[2-9BCDFGHJKMNPQRSTVWXZ]{4}-[2-9BCDFGHJKMNPQRSTVWXZ]{4}$/);
    expect(new Set(codes).size).toBe(500);
    expect(new Set(codes.join("")).size).toBe(28); // every character is used, and the dash
  });
  it("are read however a person types them", () => {
    for (const typed of ["BCDF-2345", " bcdf 2345 ", "bcdf2345", "b c d f–2 3 4 5"]) expect(readClassCode(typed), typed).toBe("BCDF-2345");
    for (const wrong of ["", "BCDF", "BCDF-23456", "ACDF-2345", "BCDF-0345"]) expect(readClassCode(wrong), wrong).toBeNull();
  });
  it("the year ends at midnight in the class's own time, not in London's", () => {
    expect(endOfYear(Date.UTC(2027, 0, 11), 180).toISOString()).toBe("2027-12-31T21:00:00.000Z");
    expect(endOfYear(Date.UTC(2027, 11, 31, 21, 30), 180).toISOString()).toBe("2028-12-31T21:00:00.000Z"); // already 1 January in Nairobi
  });
});

describe("the class table", () => {
  const rules = { utcOffsetMinutes: 180, today: "2027-01-20" };
  const skills = [{ id: "a", label: "Uses a key" }, { id: "b", label: "Uses a scale" }];
  const right = (skillId: string, taskId: string, at: string): AttemptEvent => ({ eventId: `${skillId}${taskId}${at}`, profileId: "p", skillId, taskId, kind: "choice", correct: true, occurredAt: at, context: "mission" });
  const member = (nickname: string, joined: string, events: AttemptEvent[] = []) => ({ id: nickname + joined, nickname, joinedAt: new Date(joined), events });

  it("uses the same mastery rules as the phone, and counts who has learned each skill", () => {
    const learned = [right("a", "1", "2027-01-11T05:00:00Z"), right("a", "2", "2027-01-12T05:00:00Z"), { ...right("a", "3", "2027-01-13T05:00:00Z"), kind: "explain" as const }];
    const t = classTable([member("Amani", "2027-01-10T05:00:00Z", learned), member("Zuri", "2027-01-10T05:00:00Z", [right("a", "1", "2027-01-11T05:00:00Z")])], skills, rules);
    expect(t.children.map((c) => c.skills)).toEqual([{ a: "mastered", b: "not-started" }, { a: "practising", b: "not-started" }]);
    expect(t.skills).toEqual([{ ...skills[0], mastered: 1 }, { ...skills[1], mastered: 0 }]);
  });
  it("lists children by nickname, then by the day they joined, never by how they are doing", () => {
    const t = classTable([member("zuri", "2027-01-10T05:00:00Z", [right("a", "1", "2027-01-11T05:00:00Z")]), member("Amani", "2027-01-12T05:00:00Z"), member("Amani", "2027-01-10T05:00:00Z")], skills, rules);
    expect(t.children.map((c) => `${c.nickname} ${c.joinedOn}`)).toEqual(["Amani 2027-01-10", "Amani 2027-01-12", "zuri 2027-01-10"]);
  });
  it("gives the latest answer as a local day, and never a day in the future from a phone with a wrong clock", () => {
    const day = (at: string) => classTable([member("A", "2027-01-10T05:00:00Z", [right("a", "1", at)])], skills, rules).children[0]!.latestAnswerOn;
    expect(day("2027-01-11T22:00:00Z")).toBe("2027-01-12");
    expect(day("2031-01-01T00:00:00Z")).toBe("2027-01-20");
    expect(classTable([member("A", "2027-01-10T05:00:00Z")], skills, rules).children[0]!.latestAnswerOn).toBeNull();
  });
});

describe("what to teach again", () => {
  const warmUps = [{ id: "one", taskIds: ["1", "2"] }, { id: "two", taskIds: ["3"] }];
  /** One string for each child: task then + or -, oldest first. */
  const pick = (...children: string[]) =>
    teachAgain(children.map((c) => c.split(" ").filter(Boolean).map((x, i) => ({ taskId: x[0]!, correct: x[1] === "+", occurredAt: `2027-01-${10 + i}T05:00:00Z` }))), warmUps);

  it("takes the largest share, not the largest number", () => {
    expect(pick("1- 3-", "1- 3-", "1- 3+", "1+", "1+", "1+")).toEqual({ kind: "warm-up", warmUp: warmUps[1], share: "half-or-more" });
  });
  it("counts a child once, by the newest answer to each question", () => {
    expect(pick("1- 2-", "1+", "1+")).toEqual({ kind: "nothing" });
    expect(pick("1- 1+", "1- 1+", "1+")).toEqual({ kind: "nothing" });
    expect(pick("1+ 1-", "2-", "1+")).toMatchObject({ share: "half-or-more" });
    const late = [{ taskId: "1", correct: true, occurredAt: "2027-01-10T05:00:00Z" }, { taskId: "1", correct: false, occurredAt: "2027-01-08T05:00:00Z" }];
    expect(teachAgain([late, late, late], warmUps)).toEqual({ kind: "nothing" }); // an old answer that arrives last is still old
  });
  it("two of six is some; two of seven is not enough to suggest anything", () => {
    expect(pick("1-", "1-", "1+", "1+", "1+", "1+")).toMatchObject({ kind: "warm-up", share: "some" });
    expect(pick("1-", "1-", "1+", "1+", "1+", "1+", "1+")).toEqual({ kind: "nothing" });
  });
  it("waits for three children on the same questions, and is silent without warm-ups", () => {
    expect(pick("1-", "1-", "3-", "3-", "")).toEqual({ kind: "too-few", needed: 3 });
    expect(teachAgain([], [])).toBeNull();
  });
});
