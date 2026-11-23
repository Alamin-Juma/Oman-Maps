import { describe, expect, it } from "vitest";
import type { AttemptEvent } from "@dunialab/mastery";
import { pageOfEvents } from "../src/progress/event-pages.js";

const ev = (id: string, at: string): AttemptEvent => ({
  eventId: id, profileId: "p", skillId: "s", taskId: "t", kind: "choice", correct: true, occurredAt: at, context: "mission",
});

/** A page that must exist (the cursor is valid). */
const pageOf = (...args: Parameters<typeof pageOfEvents>) => {
  const page = pageOfEvents(...args);
  if (!page) throw new Error("expected a page, got a bad-cursor refusal");
  return page;
};

describe("pageOfEvents (durable learning Part B)", () => {
  const events = [ev("c", "2027-01-11T06:00:02Z"), ev("a", "2027-01-11T06:00:00Z"), ev("b", "2027-01-11T06:00:00Z"), ev("d", "2027-01-11T06:00:03Z")];

  it("orders by time, then by id (code-unit order), so every client pages the same way", () => {
    expect(pageOf(events, undefined, 10).events.map((e) => e.eventId)).toEqual(["a", "b", "c", "d"]);
  });

  it("pages with a cursor: the id of the last event received", () => {
    const first = pageOf(events, undefined, 2);
    expect(first.events.map((e) => e.eventId)).toEqual(["a", "b"]);
    expect(first.next).toBe("b");
    const second = pageOf(events, first.next!, 2);
    expect(second.events.map((e) => e.eventId)).toEqual(["c", "d"]);
    expect(second.next).toBeNull();
  });

  it("says there is no next page when the last page is exactly full", () => {
    expect(pageOf(events, undefined, 4).next).toBeNull();
  });

  it("returns null for a cursor that is not one of the events", () => {
    expect(pageOfEvents(events, "zzz", 2)).toBeNull();
  });
  it("orders by the moment, whatever the time zone it was written in", () => {
    const mixed = [ev("late", "2027-01-11T06:30:00Z"), ev("early", "2027-01-11T09:10:00+03:00")];
    expect(pageOf(mixed, undefined, 10).events.map((e) => e.eventId)).toEqual(["early", "late"]);
  });
});
