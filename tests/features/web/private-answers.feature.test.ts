/**
 * Feature: a child's words stay on the phone unless a second look is needed, and then they leave
 * without names, numbers, links or emails. Specified by docs/briefs/private-answers.md.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { expect } from "vitest";
import { checkExplanationLocally, validatePack, type ExplainTask, type ExplanationFeedback } from "@dunialab/content";
import { privateChecker } from "../../../apps/web/src/lib/private-check.js";
import { feature, scenario } from "../support/gherkin.js";

const require = createRequire(import.meta.url);
const pack = validatePack(JSON.parse(readFileSync(require.resolve("@dunialab/content/packs/kenya-explorer.json"), "utf8"))).pack!;
const task = pack.missions.flatMap((m) => m.tasks).find((t): t is ExplainTask => t.id === "m4-t4-explain")!;
const GOOD = "Mount Kenya is very high so it is colder than the coast";

function server(reply: Partial<ExplanationFeedback> = {}) {
  const sent: string[] = [];
  const send = async (_task: ExplainTask, answer: string): Promise<ExplanationFeedback> => {
    sent.push(answer);
    return { outcome: "accepted", hintId: null, criteriaMet: [], confidence: 0.9, checkedBy: "ai", flagForTeacher: false, ...reply };
  };
  return { sent, send };
}

feature("A child's words stay on the phone unless a second look is needed", () => {
  scenario("an answer the phone accepts is never sent", async ({ given, when, then, and }) => {
    const { sent, send } = server();
    const check = privateChecker(send, () => ["Amani"]);
    let result!: ExplanationFeedback;
    await given("an answer the phone can see is right", () => expect(checkExplanationLocally(task, GOOD, "en").outcome).toBe("accepted"));
    await when("it is checked", async () => { result = await check(task, GOOD, "en", 1); });
    await then("the phone answers and nothing was sent", () => {
      expect(result).toMatchObject({ outcome: "accepted", checkedBy: "local" });
      expect(sent).toEqual([]);
    });
    await and("an answer the phone is unsure of does go out, so the check above can fail", async () => {
      expect((await check(task, "there is snow there all year", "en", 1)).checkedBy).toBe("ai");
      expect(sent).toEqual(["there is snow there all year"]);
    });
  });

  scenario("names, numbers, emails and links do not leave the phone", async ({ when, then }) => {
    const { sent, send } = server();
    await when("a child types them into an answer that needs a second look", async () => {
      await privateChecker(send, () => ["Amani", "Zoë Wanjiku"])(
        task, "AMANI and zoe say snow stays there. Amani's number is 0712 345 678, class 5B, amani@example.com or www.example.com/amani", "en", 1);
    });
    await then("the copy that leaves has none of them, and still has the child's point", () => {
      expect(sent).toHaveLength(1);
      expect(sent[0]).not.toMatch(/amani|zo[eë]|\d|example|@/i);
      expect(sent[0]).toContain("say snow stays there");
    });
  });

  scenario("a nickname that is also an answer word still counts", async ({ when, then }) => {
    const { sent, send } = server();
    let result!: ExplanationFeedback;
    const names = () => ["High", "Colder"];
    await when("children are nicknamed High and Colder", async () => { result = await privateChecker(send, names)(task, GOOD, "en", 1); });
    await then("the phone checks what the child really wrote", () => {
      expect(result.outcome).toBe("accepted");
      expect(sent).toEqual([]);
    });
  });

  scenario("nothing is sent when nothing is left, or when the answer is too long", async ({ given, then, and }) => {
    const { sent, send } = server();
    const check = privateChecker(send, () => ["Amani"]);
    await given("an answer that is only a name and a number", async () => {
      expect((await check(task, "Amani 0712 345 678 !!", "en", 1)).checkedBy).toBe("local");
    });
    await and("one of 41 words", async () => {
      expect((await check(task, Array(41).fill("snow").join(" "), "en", 1)).checkedBy).toBe("local");
    });
    await then("nothing was sent, though 40 words would have been", async () => {
      expect(sent).toEqual([]);
      await check(task, Array(40).fill("snow").join(" "), "en", 1);
      expect(sent).toHaveLength(1);
    });
  });

  scenario("when the server only used the same rules, the phone's own answer wins", async ({ when, then }) => {
    const { send } = server({ outcome: "hint", hintId: "from-the-cleaned-copy", checkedBy: "local" });
    let result!: ExplanationFeedback;
    const answer = "it is High up there";
    await when("the cleaned copy lost a word the phone had counted", async () => { result = await privateChecker(send, () => ["High"])(task, answer, "en", 1); });
    await then("the child gets the hint for what they really wrote", () => expect(result).toEqual(checkExplanationLocally(task, answer, "en", 1)));
  });
});
