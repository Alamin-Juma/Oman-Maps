/**
 * Product definition, "The child's experience in one session":
 *   "Review: short spaced-review questions come back over the following days and weeks, mixing topics so
 *    the child does not just repeat the last thing studied."
 * Findings register P1; brief docs/briefs/spaced-review.md. The scheduling existed; no child ever saw it.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect } from "vitest";
import { validatePack, type Task } from "@dunialab/content";
import { computeSkillStates, type AttemptEvent } from "@dunialab/mastery";
import { createMissionSession, createReviewSession, reviewTasks, type MissionSession } from "@dunialab/mission";
import { feature, scenario } from "../support/gherkin.js";

const require = createRequire(import.meta.url);
const pack = validatePack(JSON.parse(readFileSync(require.resolve("@dunialab/content/packs/kenya-explorer.json"), "utf8"))).pack!;
const at = (day: string) => ({ now: () => `${day}T06:00:00.000Z` });
const topicOf = (t: Task) => pack.skills.find((s) => s.id === t.skillId)!.subStrandId;

/** Answer every question of a session; explanations use the teacher's own exemplar, or a wrong answer. */
async function playAll(s: MissionSession, explainWell = true) {
  while (s.state().phase !== "done") {
    const t = s.state().task!;
    if (t.type === "choice") s.answerChoice(t.correctOptionIds);
    else if (t.type === "locate") s.answerLocate(t.featureId);
    else await s.answerExplain(explainWell ? t.exemplar.en : "I do not know", "en");
  }
  return s.events();
}
const playMission = (index: number, day: string, profileId = "amani") =>
  playAll(createMissionSession({ pack, missionId: pack.missions[index]!.id, profileId, ...at(day) }));

feature("What a child learned comes back as a quick review", () => {
  scenario("a brand-new child has nothing to review", async ({ then }) => {
    await then("no review is offered", () => expect(reviewTasks(pack, [], "2027-01-11")).toEqual([]));
  });

  scenario("the day after a mission, one question on that skill comes back; then not again until it is due", async ({ given, when, then, and }) => {
    let events: AttemptEvent[] = [];
    let asked: Task[] = [];
    await given("Amani finished one mission on Monday", async () => {
      events = await playMission(0, "2027-01-11");
      expect(reviewTasks(pack, events, "2027-01-11")).toEqual([]); // not the same day
    });
    await when("she opens the app on Tuesday and plays the review", async () => {
      asked = reviewTasks(pack, events, "2027-01-12");
      events = [...events, ...(await playAll(createReviewSession({ tasks: asked, profileId: "amani", ...at("2027-01-12") })))];
    });
    await then("she was asked one question, on Monday's skill", () => {
      expect(asked.map((t) => t.skillId)).toEqual([pack.missions[0]!.tasks[0]!.skillId]);
    });
    await and("it is done for now, and returns three days later", () => {
      expect(reviewTasks(pack, events, "2027-01-12")).toEqual([]);
      expect(reviewTasks(pack, events, "2027-01-14")).toEqual([]);
      expect(reviewTasks(pack, events, "2027-01-15")).toHaveLength(1);
    });
  });

  scenario("with every skill due, five questions are asked, mixing the two parts of the map strand", async ({ given, when, then, and }) => {
    let events: AttemptEvent[] = [];
    let first: Task[] = [];
    await given("Amani played all six missions last week", async () => {
      for (let i = 0; i < 6; i++) events.push(...(await playMission(i, `2027-01-0${i + 4}`)));
    });
    await when("she opens the review", () => {
      first = reviewTasks(pack, events, "2027-01-18");
    });
    await then("five different skills come up, never two in a row from the same part while both are due", () => {
      expect(new Set(first.map((t) => t.skillId)).size).toBe(5);
      for (let i = 1; i < first.length; i++) expect(topicOf(first[i]!)).not.toBe(topicOf(first[i - 1]!));
    });
    await and("the sixth is still waiting afterwards", async () => {
      events.push(...(await playAll(createReviewSession({ tasks: first, profileId: "amani", ...at("2027-01-18") }))));
      const rest = reviewTasks(pack, events, "2027-01-18");
      expect(rest).toHaveLength(1);
      expect(first.map((t) => t.skillId)).not.toContain(rest[0]!.skillId);
    });
  });

  scenario("leaving part-way keeps what was answered; the rest is still due", async ({ given, when, then }) => {
    let events: AttemptEvent[] = [];
    await given("two skills are due", async () => {
      events = [...(await playMission(0, "2027-01-11")), ...(await playMission(3, "2027-01-11"))];
      expect(reviewTasks(pack, events, "2027-01-12")).toHaveLength(2);
    });
    await when("Amani answers one question and leaves", async () => {
      const [one] = reviewTasks(pack, events, "2027-01-12");
      events.push(...(await playAll(createReviewSession({ tasks: [one!], profileId: "amani", ...at("2027-01-12") }))));
    });
    await then("one skill is still waiting", () => expect(reviewTasks(pack, events, "2027-01-12")).toHaveLength(1));
  });

  scenario("a mission that practised the skill today counts: it is not asked again today", async ({ then }) => {
    await then("nothing is due", async () => {
      const events = [...(await playMission(0, "2027-01-11")), ...(await playMission(0, "2027-01-12"))];
      expect(reviewTasks(pack, events, "2027-01-12")).toEqual([]);
    });
  });

  scenario("a skill the child could not explain comes back the next day (founder, 25 Dec 2026)", async ({ given, when, then }) => {
    let events: AttemptEvent[] = [];
    await given("the review asks Amani to explain, because she never has", async () => {
      const mission = createMissionSession({ pack, missionId: pack.missions[0]!.id, profileId: "amani", ...at("2027-01-11") });
      events = await playAll(mission, false);
      expect(reviewTasks(pack, events, "2027-01-12")[0]!.type).toBe("explain");
    });
    await when("she cannot, and gets the easier follow-up right", async () => {
      const tasks = reviewTasks(pack, events, "2027-01-12");
      const answered = await playAll(createReviewSession({ tasks, profileId: "amani", ...at("2027-01-12") }), false);
      expect(answered.map((e) => [e.kind, e.correct])).toEqual([["explain", false], ["follow-up", true]]);
      events.push(...answered);
    });
    await then("it is asked again tomorrow, not in three days", () => {
      expect(computeSkillStates(events)[pack.missions[0]!.tasks[0]!.skillId]!.nextReviewDay).toBe("2027-01-13");
      expect(reviewTasks(pack, events, "2027-01-13")).toHaveLength(1);
    });
  });
});
