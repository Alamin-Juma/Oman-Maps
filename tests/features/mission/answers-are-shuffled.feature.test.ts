/**
 * Feature: a right answer shows knowledge, not position (findings register P10). In the first pack the right
 * answer is written first in most questions, so a child who always taps the first button could look as if they
 * knew the topic. The answers are therefore put in a new order each time a question is asked.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validatePack } from "@dunialab/content";
import { createMissionSession, createReviewSession, type MissionSession } from "@dunialab/mission";

const pack = validatePack(JSON.parse(readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8"))).pack!;

/** Always taps the first button, and gives explanations that do not explain. Returns [right, asked]. */
async function tapFirst(session: MissionSession): Promise<[number, number]> {
  let right = 0;
  let asked = 0;
  for (let task = session.state().task; task; task = session.state().task) {
    if (task.type === "choice") {
      asked++;
      if (session.answerChoice([task.options[0]!.id]).correct) right++;
    } else if (task.type === "locate") session.answerLocate(task.featureId);
    else await session.answerExplain("I do not know", "en");
  }
  return [right, asked];
}

describe("Feature: a right answer shows knowledge, not position", () => {
  it("Given a child who always taps the first answer, then they do no better than guessing", async () => {
    let right = 0;
    let asked = 0;
    for (let i = 0; i < 200; i++) {
      for (const mission of pack.missions) {
        const [r, a] = await tapFirst(createMissionSession({ pack, missionId: mission.id, profileId: "p" }));
        right += r;
        asked += a;
      }
    }
    expect(asked).toBe(200 * 17); // every choice question and every follow-up
    const choices = pack.missions.flatMap((m) => m.tasks.flatMap((t) => (t.type === "choice" ? [t] : t.type === "explain" ? [t.followUp] : [])));
    const guessing = choices.reduce((sum, c) => sum + c.correctOptionIds.length / c.options.length, 0) / choices.length;
    // 3,400 questions: chance alone stays within 0.05 of guessing (more than 5 standard deviations).
    expect(Math.abs(right / asked - guessing)).toBeLessThan(0.05);
  });

  it("Given a question on the screen, when the screen redraws, then the answers do not move", () => {
    const session = createReviewSession({ tasks: [pack.missions[0]!.tasks[0]!], profileId: "p" });
    const order = () => { const t = session.state().task; return t?.type === "choice" ? t.options.map((o) => o.id) : []; };
    const first = order();
    expect(first.length).toBeGreaterThan(2);
    for (let i = 0; i < 50; i++) expect(order()).toEqual(first);
  });
});
