/**
 * Feature: a child who stops in the middle carries on from the same question (docs/briefs/break-and-resume.md;
 * findings register R6). The answers saved on the phone decide the place, so nothing is asked or saved twice.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validatePack } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import { createMissionSession, missionCode, resumeAt, type Bookmark, type MissionSession } from "@dunialab/mission";

const pack = validatePack(JSON.parse(readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8"))).pack!;
const mission = pack.missions[0]!; // three choices, then an explanation
const start = (at?: Parameters<typeof createMissionSession>[0]["at"]) => createMissionSession({ pack, missionId: mission.id, profileId: "p", ...(at ? { at } : {}) });
const stop = (session: MissionSession): { bookmark: Bookmark; events: AttemptEvent[] } => {
  const { hint, task, phase } = session.state();
  return {
    events: session.events(),
    bookmark: { missionId: mission.id, missionCode: missionCode(mission), eventIds: session.events().map((e) => e.eventId), hint: phase === "hint" ? { taskId: task!.id, hintId: hint!.id } : null },
  };
};
const answerChoices = (session: MissionSession, n: number) => {
  for (let i = 0; i < n; i++) session.answerChoice([(session.state().task as { correctOptionIds: string[] }).correctOptionIds[0]!]);
};

describe("Feature: carrying on an unfinished mission", () => {
  it("Given two answered questions, when the child comes back, then the third is asked and the whole mission is saved once", async () => {
    const first = start();
    answerChoices(first, 2);
    const { bookmark, events } = stop(first);

    const again = start(resumeAt(mission, bookmark, events)!);
    expect(again.state().index).toBe(2);
    answerChoices(again, 1);
    await again.answerExplain(mission.tasks[3]!.type === "explain" ? mission.tasks[3]!.exemplar.en : "", "en");
    expect(again.state().phase).toBe("done");
    expect([...events, ...again.events()].map((e) => e.taskId)).toEqual(mission.tasks.map((t) => t.id));
  });

  it("Given a hint on the screen, when the child comes back, then the same hint is there and there is no second one", async () => {
    const first = start();
    answerChoices(first, 3);
    await first.answerExplain("I do not know", "en");
    expect(first.state().phase).toBe("hint");
    const { bookmark, events } = stop(first);

    const again = start(resumeAt(mission, bookmark, events)!);
    expect(again.state().hint).toEqual(first.state().hint);
    await again.answerExplain("I still do not know", "en");
    expect(again.state().phase).toBe("follow-up");
  });

  it("Given a wrong explanation, when the child comes back, then the follow-up is asked and the wrong answer is not saved again", async () => {
    const first = start();
    answerChoices(first, 3);
    await first.answerExplain("I do not know", "en");
    await first.answerExplain("I do not know", "en");
    const { bookmark, events } = stop(first);

    const again = start(resumeAt(mission, bookmark, events)!);
    expect(again.state().phase).toBe("follow-up");
    answerChoices(again, 1);
    expect(again.events().map((e) => e.kind)).toEqual(["follow-up"]);
    expect(again.state().phase).toBe("done");
  });

  it("Given lessons that changed, then the mission starts from the beginning", () => {
    const first = start();
    answerChoices(first, 2);
    const { bookmark, events } = stop(first);
    const edited = structuredClone(mission);
    edited.tasks[3]!.prompt.en += " Now.";
    expect(resumeAt(edited, bookmark, events)).toBeNull();
  });
});
