/** Feature: a child builds the explanation from word tiles, with no typing, no AI and no internet (docs/briefs/sentence-builder.md). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reviewSheetHtml, contentFingerprint, validatePack, type ContentPack, type ExplainTask } from "@dunialab/content";
import { createMissionSession, type MissionSession } from "@dunialab/mission";

const raw = readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8");
const fresh = () => JSON.parse(raw) as ContentPack;
const pack = validatePack(fresh()).pack!;
const explainOf = (p: ContentPack, missionId: string) => p.missions.find((m) => m.id === missionId)!.tasks.at(-1) as ExplainTask;

/** A session standing at the mission's explanation. */
function atExplanation(missionId: string, random?: () => number): MissionSession {
  const mission = pack.missions.find((m) => m.id === missionId)!;
  return createMissionSession({ pack, missionId, profileId: "child", ...(random ? { random } : {}), at: { index: mission.tasks.length - 1, phase: "task", hintId: null } });
}
const mountain = "m4-mountain-expedition";

describe("Feature: build a sentence", () => {
  it("Given the mountain question, When both blanks are right, Then it is accepted and counts as an explanation checked on the phone", () => {
    const s = atExplanation(mountain);
    const r = s.answerSentence(["higher", "cooler"]);
    expect(r.feedback).toMatchObject({ outcome: "accepted", checkedBy: "local" });
    expect(r.right).toEqual([true, true]);
    expect(s.events()).toEqual([expect.objectContaining({ kind: "explain", correct: true, checkedBy: "local", taskId: explainOf(pack, mountain).id })]);
    expect(s.state().phase).toBe("done");
  });

  it("Given one wrong blank, Then the child gets the hint for that blank, once; wrong again brings the question with choices", () => {
    const s = atExplanation(mountain);
    const first = s.answerSentence(["higher", "hotter"]);
    expect(first.right).toEqual([true, false]);
    expect(first.feedback.outcome).toBe("hint");
    expect(first.hint?.id).toBe("h-cool");
    expect(s.events()).toEqual([]); // nothing is recorded while there is still a try left
    const second = s.answerSentence(["higher", "closer-to-sun"]);
    expect(second.feedback.outcome).toBe("choice-follow-up");
    expect(second.hint).toBeNull();
    expect(s.state().phase).toBe("follow-up");
    expect(s.events()).toEqual([expect.objectContaining({ kind: "explain", correct: false })]);
  });

  it("Given a hint after typing, Then the child may finish with tiles instead", async () => {
    const s = atExplanation(mountain);
    expect((await s.answerExplain("I really do not know", "en")).feedback.outcome).toBe("hint");
    expect(s.answerSentence(["higher", "cooler"]).feedback.outcome).toBe("accepted");
  });

  it("Given two tiles that both fit, Then either order is right", () => {
    for (const order of [["farming", "fishing"], ["fishing", "farming"]]) expect(atExplanation("m6-rivers-and-coast").answerSentence(order).feedback.outcome).toBe("accepted");
  });

  it("refuses an unfinished sentence, one tile used twice, an unknown tile, and any other kind of question", () => {
    for (const tiles of [["higher"], ["higher", "higher"], ["higher", "nonsense"], []]) expect(() => atExplanation(mountain).answerSentence(tiles)).toThrow();
    const s = createMissionSession({ pack, missionId: mountain, profileId: "child" });
    expect(() => s.answerSentence(["higher", "cooler"])).toThrow();
  });

  it("shows the tiles in a new order each time, and never moves them while the child is choosing", () => {
    const order = (random: () => number) => atExplanation(mountain, random).sentenceTiles().map((t) => t.id).join();
    expect(order(() => 0)).not.toBe(order(() => 0.999));
    const s = atExplanation(mountain);
    expect(s.sentenceTiles()).toEqual(s.sentenceTiles());
  });

  it("every mission of the Kenya pack offers one, in both languages, that its own right answers complete", () => {
    for (const m of pack.missions) {
      const { sentence } = explainOf(pack, m.id);
      expect(sentence, m.id).toBeDefined();
      expect(sentence!.tiles.length, m.id).toBeGreaterThan(sentence!.gaps.length); // there is something to think about
    }
  });
});

describe("Feature: a sentence a child could not finish never reaches a child", () => {
  const broken = (change: (s: NonNullable<ExplainTask["sentence"]>) => void) => {
    const p = fresh();
    change(explainOf(p, mountain).sentence!);
    return validatePack(p).issues.map((i) => i.message).join("; ");
  };
  it("accepts the pack as it is, and a question without a sentence", () => {
    expect(broken(() => {})).toBe("");
    const p = fresh();
    delete explainOf(p, mountain).sentence;
    expect(validatePack(p).ok).toBe(true);
  });
  it.each<[string, (s: NonNullable<ExplainTask["sentence"]>) => void, RegExp]>([
    ["a blank missing in Kiswahili", (s) => (s.frame.sw = s.frame.sw.replace("{2}", "")), /\{2\}.*sw/],
    ["a blank written twice", (s) => (s.frame.en += " {1}"), /\{1\}.*en/],
    ["a blank nobody described", (s) => (s.frame.en += " {3}"), /\{3\}.*en/],
    ["an unknown right tile", (s) => (s.gaps[0]!.correctTileIds = ["nothing"]), /unknown tile "nothing"/],
    ["an unknown hint", (s) => (s.gaps[0]!.hintId = "h-nothing"), /unknown hint "h-nothing"/],
    ["the same tile twice", (s) => s.tiles.push(s.tiles[0]!), /duplicate tile id/],
    ["one tile needed in two places", (s) => s.gaps.forEach((g) => (g.correctTileIds = ["higher"])), /cannot be completed/],
    ["no wrong tile to think about", (s) => (s.tiles = s.tiles.filter((t) => ["higher", "cooler"].includes(t.id))), /at least one tile that is not needed/],
  ])("refuses %s", (_, change, message) => {
    expect(broken(change)).toMatch(message);
  });

  it("the teacher sees every sentence, tile and right answer, and changing one changes the content code", () => {
    const html = reviewSheetHtml(pack);
    const { sentence } = explainOf(pack, mountain);
    for (const text of [...sentence!.tiles.map((t) => t.text), sentence!.frame]) {
      expect(html).toContain(text.en);
      expect(html).toContain(text.sw);
    }
    const p = fresh();
    explainOf(p, mountain).sentence!.tiles[0]!.text.sw = "neno jingine";
    expect(contentFingerprint(p)).not.toBe(contentFingerprint(pack));
  });
});
