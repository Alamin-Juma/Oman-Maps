import { describe, expect, it } from "vitest";
import { sentenceParts } from "../src/sentence.js";

describe("sentenceParts", () => {
  it("splits a sentence into words and blanks, in the order the language writes them", () => {
    expect(sentenceParts("Because {2}, so {1}.")).toEqual([{ text: "Because " }, { gap: 1 }, { text: ", so " }, { gap: 0 }, { text: "." }]);
  });
  it("copes with a blank at the start or the end, and with none", () => {
    expect(sentenceParts("{1} is low")).toEqual([{ gap: 0 }, { text: " is low" }]);
    expect(sentenceParts("low is {1}")).toEqual([{ text: "low is " }, { gap: 0 }]);
    expect(sentenceParts("no blank {x}")).toEqual([{ text: "no blank {x}" }]);
  });
});
