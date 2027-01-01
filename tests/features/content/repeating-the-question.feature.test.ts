/**
 * Feature: repeating the question is not an explanation (findings register A10). An answer is accepted only when it adds at
 * least one idea that the question did not already give. Found with the fair-marking check, docs/briefs/fair-marking.md.
 */
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkExplanationLocally, validatePack, type ExplainTask, type Locale } from "@dunialab/content";

const dir = new URL("../../../packages/content/packs/", import.meta.url);
const questions = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .flatMap((f) => validatePack(JSON.parse(readFileSync(new URL(f, dir), "utf8"))).pack!.missions)
  .flatMap((m) => m.tasks)
  .filter((t): t is ExplainTask => t.type === "explain");
const cases = questions.flatMap((q) => (["en", "sw"] as Locale[]).map((locale) => [q.id, locale, q] as const));
const question = (id: string) => questions.find((q) => q.id === id)!;

describe("Feature: repeating the question is not an explanation", () => {
  it.each(cases)("%s (%s): the question itself gets help, in either language, and a good answer is still accepted", (_, locale, q) => {
    for (const words of [q.prompt[locale], q.prompt[locale].toUpperCase(), `${q.prompt[locale]} I do not know.`]) {
      const first = checkExplanationLocally(q, words, locale, 1);
      expect([first.outcome, q.hints.some((h) => h.id === first.hintId)]).toEqual(["hint", true]);
      expect(checkExplanationLocally(q, words, locale, 2).outcome).toBe("choice-follow-up");
    }
    expect(checkExplanationLocally(q, q.prompt[locale], locale === "en" ? "sw" : "en").outcome).toBe("hint"); // the app's language does not matter
    expect(checkExplanationLocally(q, q.exemplar[locale], locale).outcome).toBe("accepted");
  });

  it.each([
    ["m1-t4-explain", "it is hard because it has no key and no scale"],
    ["m4-t4-explain", "because it is cooler near the top than at the coast"],
    ["m5-t4-explain", "because water collects on the floor"],
  ])("%s: part of the question is not enough: %s", (id, answer) => expect(checkExplanationLocally(question(id), answer, "en").outcome).toBe("hint"));

  it.each([
    ["m1-t4-explain", "no scale so you cannot tell how far, and no key", "en"],
    ["m4-t4-explain", "the top is high so it is cooler", "en"],
    ["m5-t4-explain", "the floor is low so the water stays there", "en"],
    ["m4-t4-explain", "kwa sababu kilele kiko juu na kuna baridi", "sw"],
  ] as const)("%s: a short answer may use the question's own words when it adds an idea: %s", (id, answer, locale) => expect(checkExplanationLocally(question(id), answer, locale).outcome).toBe("accepted"));
});
