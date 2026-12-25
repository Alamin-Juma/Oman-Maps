import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { childsToday, nextReviewNote } from "../src/lib/review.js";

const pack = { skills: [{ id: "A" }, { id: "B" }] } as unknown as Parameters<typeof nextReviewNote>[0];
const ev = (skillId: string, occurredAt: string): AttemptEvent => ({ eventId: `${skillId}${occurredAt}`, profileId: "p", skillId, taskId: "t", kind: "choice", correct: true, occurredAt, context: "mission" });

describe("the child's day", () => {
  it("is the day in Nairobi, not in UTC", () => {
    expect(childsToday(new Date("2027-01-11T20:59:00Z"))).toBe("2027-01-11");
    expect(childsToday(new Date("2027-01-11T21:00:00Z"))).toBe("2027-01-12");
  });
});

describe("when the next review is", () => {
  const events = [ev("A", "2027-01-11T07:00:00Z"), ev("B", "2027-01-13T07:00:00Z")]; // due on the 12th and the 14th

  it("names the earliest day after today, in the child's language", () => {
    expect(nextReviewNote(pack, events, "2027-01-11", "en")).toBe("Next review: Tuesday 12 January");
    expect(nextReviewNote(pack, events, "2027-01-12", "en")).toBe("Next review: Thursday 14 January");
    expect(nextReviewNote(pack, events, "2027-01-11", "sw")).toMatch(/^Marudio yajayo: .*12.*Januari/);
  });

  it("says nothing when nothing is scheduled, or only for a skill the pack no longer has", () => {
    expect(nextReviewNote(pack, [], "2027-01-11", "en")).toBeNull();
    expect(nextReviewNote(pack, [ev("GONE", "2027-01-11T07:00:00Z")], "2027-01-11", "en")).toBeNull();
  });
});
