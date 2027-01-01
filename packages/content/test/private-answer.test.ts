import { describe, expect, it } from "vitest";
import { MAX_ANSWER_WORDS, REDACTED, countWords, privateAnswer, removeNames } from "../src/private-answer.js";

describe("removeNames", () => {
  it.each([
    ["Amani said so", ["amani"], `${REDACTED} said so`],
    ["AMANI's map", ["Amani"], `${REDACTED}'s map`],
    ["the amanita grows", ["Amani"], "the amanita grows"],
    ["Zoe\u0308 and zoe", ["Zoë"], `${REDACTED} and ${REDACTED}`],
    ["Mary knows, Wanjiku too", ["Mary Wanjiku"], `${REDACTED} knows, ${REDACTED} too`],
    ["Jean-Paul", ["jean-paul"], REDACTED],
    ["J is high", ["J"], `${REDACTED} is high`],
    ["a hill", ["Mary A"], "a hill"],
    ["[removed] and Removed", ["Removed"], `${REDACTED} and ${REDACTED}`],
    ["a hill", ["", "  ", "!"], "a hill"],
  ])("%s without %j", (text, names, expected) => expect(removeNames(text, names)).toBe(expected));
});

describe("privateAnswer", () => {
  it.each([
    ["it is 5,199 metres high", `it is ${REDACTED} metres high`],
    ["call +254 712-345-678 now", `call ${REDACTED} now`],
    ["room ٣", `room ${REDACTED}`],
    ["see https://a.b/c or example.co.ke ok", `see ${REDACTED} or ${REDACTED} ok`],
    ["it is cold.The top is high", "it is cold.The top is high"],
    ["I am @amani_k here", `I am ${REDACTED} here`],
  ])("%s", (text, expected) => expect(privateAnswer(text, [])).toBe(expected));

  it("is empty when nothing worth reading is left", () => {
    expect(privateAnswer("Amani 0712 345 678 !!", ["Amani"])).toBe("");
    expect(privateAnswer("  ", [])).toBe("");
  });
});

describe("countWords", () => {
  it("counts what a child would count", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  two\n words ")).toBe(2);
    expect(MAX_ANSWER_WORDS).toBe(40);
  });
});
