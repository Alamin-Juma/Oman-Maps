import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { validatePack, type ContentPack, type Task } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import { createReviewSession, reviewTasks, type ReviewPack } from "../src/index.js";

type Answer = [skillId: string, taskId: string, kind: AttemptEvent["kind"], correct: boolean, at: string];
interface Fixture {
  limit: number;
  skills: { id: string; topic: string }[];
  tasks: { id: string; skillId: string; type: string; followUp?: string }[];
  cases: { name: string; today: string; answers: Answer[]; expected: string[] }[];
}
const fixture: Fixture = JSON.parse(readFileSync(new URL("../fixtures/review-choice.json", import.meta.url), "utf8"));
const pack = {
  skills: fixture.skills.map((s) => ({ id: s.id, subStrandId: s.topic })),
  missions: [{ tasks: fixture.tasks.map((t) => ({ ...t, ...(t.followUp ? { followUp: { id: t.followUp } } : {}) })) }],
} as unknown as ReviewPack;
const toEvents = (answers: Answer[]): AttemptEvent[] =>
  answers.map(([skillId, taskId, kind, correct, occurredAt], i) => ({ eventId: `e${i}`, profileId: "p", skillId, taskId, kind, correct, occurredAt, context: "mission" }));

describe("which questions a review asks (shared fixture, to be shared with Unity)", () => {
  for (const c of fixture.cases) {
    it(c.name, () => expect(reviewTasks(pack, toEvents(c.answers), c.today, { limit: fixture.limit }).map((t) => t.id)).toEqual(c.expected));
  }

  it("asks at most five by default", () => {
    const six = fixture.cases.at(-1)!;
    expect(reviewTasks(pack, toEvents(six.answers), six.today)).toHaveLength(5);
  });

  it("does not depend on the order the events are stored in", () => {
    const six = fixture.cases.at(-1)!;
    const ids = (events: AttemptEvent[]) => reviewTasks(pack, events, six.today).map((t) => t.id);
    expect(ids(toEvents(six.answers).reverse())).toEqual(ids(toEvents(six.answers)));
  });
});

describe("playing a review", () => {
  const require = createRequire(import.meta.url);
  const kenya = validatePack(JSON.parse(readFileSync(require.resolve("@dunialab/content/packs/kenya-explorer.json"), "utf8"))).pack as ContentPack;
  const task = (id: string) => kenya.missions.flatMap((m) => m.tasks).find((t) => t.id === id) as Task;
  const choice = kenya.missions.flatMap((m) => m.tasks).find((t) => t.type === "choice")!;

  it("plays one question and records it as a review, on the day it was answered", () => {
    let now = "2027-01-12T20:59:00Z"; // 23:59 in Nairobi
    const s = createReviewSession({ tasks: [task(choice.id), task(choice.id)], profileId: "p", now: () => now });
    if (choice.type !== "choice") throw new Error("unreachable");
    s.answerChoice(choice.correctOptionIds);
    now = "2027-01-12T21:01:00Z"; // past midnight
    s.answerChoice(choice.correctOptionIds);
    expect(s.state().phase).toBe("done");
    expect(s.events().map((e) => [e.context, e.occurredAt])).toEqual([["review", "2027-01-12T20:59:00Z"], ["review", "2027-01-12T21:01:00Z"]]);
  });

  it("refuses an empty review instead of showing a finished one", () => {
    expect(() => createReviewSession({ tasks: [], profileId: "p" })).toThrow(/at least one question/);
  });
});
