import { describe, expect, it } from "vitest";
import type { ChoiceTask } from "@dunialab/content";
import { createReviewSession } from "../src/index.js";

const text = (s: string) => ({ en: s, sw: s });
const task: ChoiceTask = { type: "choice", id: "q", skillId: "s", prompt: text("?"), options: ["a", "b", "c", "d"].map((id) => ({ id, text: text(id) })), correctOptionIds: ["a"], explanation: text("!") };
const orderWith = (random: () => number) => {
  const shown = createReviewSession({ tasks: [task], profileId: "p", random }).state().task as ChoiceTask;
  return shown.options.map((o) => o.id).join("");
};

describe("the order of the answers", () => {
  it("every order is possible, equally often", () => {
    // Each step of a fair shuffle of four has 4, 3 and 2 outcomes: walk all 24 of them.
    const orders = new Map<string, number>();
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
      const steps = [(i + 0.5) / 4, (j + 0.5) / 3, (k + 0.5) / 2];
      const order = orderWith(() => steps.shift()!);
      orders.set(order, (orders.get(order) ?? 0) + 1);
    }
    expect(orders.size).toBe(24);
    expect([...orders.keys()].every((o) => [...o].sort().join("") === "abcd")).toBe(true); // nothing lost or repeated
  });

  it("does not change the pack, and an answer is still judged by its id", () => {
    const before = structuredClone(task);
    const session = createReviewSession({ tasks: [task], profileId: "p", random: () => 0 });
    expect((session.state().task as ChoiceTask).options[0]!.id).not.toBe("a");
    expect(task).toEqual(before);
    expect(session.answerChoice(["a"]).correct).toBe(true);
  });
});
