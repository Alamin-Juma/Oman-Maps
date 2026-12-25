import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Mission } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import { awayFrom, breakDue, breakSuggested, missionCode, resumeAt, touched, type Bookmark, type PlayTime } from "../src/index.js";

const read = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8"));
const text = (s: string) => ({ en: s, sw: s });
const mission = {
  id: "m", subStrandId: "s", title: text("M"), intro: text("I"), minutes: 5,
  tasks: [
    { type: "choice", id: "q1", skillId: "a", prompt: text("?"), options: [], correctOptionIds: [], explanation: text("!") },
    { type: "explain", id: "q2", skillId: "a", prompt: text("?"), hints: [{ id: "h2", criterionId: "c", text: text("h") }], followUp: { type: "choice", id: "q2f" } },
    { type: "locate", id: "q3", skillId: "a", prompt: text("?"), featureId: "f", explanation: text("!") },
  ],
} as unknown as Mission;
const bookmark = (part: Partial<Bookmark>): Bookmark => ({ missionId: "m", missionCode: missionCode(mission), eventIds: [], hint: null, ...part });

describe("where an unfinished mission carries on (shared fixture)", () => {
  for (const c of read("resume").cases) {
    it(c.name, () => expect(resumeAt(mission, bookmark(c.bookmark), c.events as AttemptEvent[])).toEqual(c.expected));
  }

  it("not at all when the mission changed, or the bookmark is for another one", () => {
    const events = [{ eventId: "1", taskId: "q1", kind: "choice", correct: true }] as AttemptEvent[];
    expect(resumeAt(mission, bookmark({ eventIds: ["1"] }), events)).not.toBeNull(); // positive control
    expect(resumeAt({ ...mission, title: text("Changed") }, bookmark({ eventIds: ["1"] }), events)).toBeNull();
    expect(resumeAt(mission, bookmark({ eventIds: ["1"], missionId: "other" }), events)).toBeNull();
  });
});

describe("when a break is suggested (shared fixture)", () => {
  const MINUTE = 60_000;
  for (const c of read("play-time").cases) {
    it(c.name, () => {
      let time: PlayTime | null = null;
      for (const [what, minute] of c.steps as Array<[string, number]>) {
        const now = minute * MINUTE;
        time = what === "touch" ? touched(time, now) : what === "away" ? awayFrom(time, now) : breakSuggested(time!);
      }
      expect(time!.activeMs / MINUTE).toBe(c.activeMinutes);
      expect(breakDue(time)).toBe(c.due);
    });
  }
  it("nobody has played: no break", () => expect(breakDue(null)).toBe(false));
});
