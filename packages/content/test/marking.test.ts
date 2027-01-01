import { describe, expect, it } from "vitest";
import { kappa, markingGates, readMarks, type Mark } from "../src/marking.js";

const tasks = new Set(["q"]);
const HEAD = "question,language,answer,teacher1,teacher2,agreed";
const mark = (over: Partial<Mark> = {}): Mark => ({ row: 2, question: "q", language: "en", answer: "a", teacher1: true, teacher2: true, agreed: true, checker: true, ...over });
const many = (n: number, over: Partial<Mark>) => Array.from({ length: n }, () => mark(over));
const no = { teacher1: false, teacher2: false, agreed: false } as const;
const gate = (marks: Mark[], id: string) => markingGates(marks).find((g) => g.id === id)!;

describe("readMarks", () => {
  it("reads what spreadsheets write", () => {
    const expected = [{ row: 2, question: "q", language: "sw", answer: 'say "high", cold', teacher1: true, teacher2: false, agreed: true, checker: undefined }];
    const line = (s: string) => [HEAD.split(",").join(s), ["q", "sw", '"say ""high"", cold"', "Ndiyo", "0", " YES "].join(s), "", ""].join("\r\n");
    for (const s of [",", ";", "\t"]) expect(readMarks(`\uFEFF${line(s)}`, tasks)).toEqual({ marks: expected, problems: [] });
  });
  it("reads an answer over two lines, and counts rows as the spreadsheet does", () => {
    const { marks } = readMarks(`${HEAD}\nq,en,"one\ntwo",yes,yes,\nq,en,three,no,hapana,`, tasks);
    expect(marks.map((m) => [m.row, m.answer, m.agreed])).toEqual([[2, "one\ntwo", true], [3, "three", false]]);
  });
  it("names a missing column, and an empty file", () => {
    expect(readMarks("question,answer\nq,a", tasks).problems[0]).toContain('Column "language" is missing');
    expect(readMarks("", tasks).problems).toHaveLength(1);
    expect(readMarks(HEAD, tasks).problems[0]).toContain("no answers");
  });
});

describe("kappa", () => {
  it("is agreement beyond luck", () => {
    // 20 both yes, 5 yes/no, 10 no/yes, 15 both no: the textbook example, 0.4
    const pairs = [...Array(20).fill([true, true]), ...Array(5).fill([true, false]), ...Array(10).fill([false, true]), ...Array(15).fill([false, false])] as [boolean, boolean][];
    expect(kappa(pairs)).toBeCloseTo(0.4, 10);
    expect(kappa([[true, true], [false, false]])).toBe(1);
  });
  it("cannot be measured when everybody always says the same", () => {
    expect(kappa([[true, true], [true, true]])).toBeNull();
    expect(kappa([])).toBeNull();
  });
});

describe("the gates", () => {
  it("do not round a miss into a pass, and the limit itself passes", () => {
    const at = (wrong: number, of: number) => gate([...many(60, {}), ...many(of - wrong, { ...no, checker: false }), ...many(wrong, { ...no, checker: true })], "false-understood").verdict;
    expect(at(5, 100)).toBe("go");
    expect(at(6, 100)).toBe("fix");
    expect(at(10, 100)).toBe("fix");
    expect(at(11, 100)).toBe("stop");
  });
  it("measures the checker against how well the teachers agree with each other", () => {
    // The teachers differ on 10 of 60; the checker always gives the agreed mark.
    const marks = [...many(30, {}), ...many(20, { ...no, checker: false }), ...many(10, { teacher2: false })];
    expect(gate(marks, "agreement").verdict).toBe("go");
    expect(gate(marks.map((m) => ({ ...m, teacher1: true, teacher2: true })), "agreement").verdict).toBe("not-measurable");
    // Teachers who agree no better than luck are no standard to hold a checker to.
    const luck = [...many(15, {}), ...many(15, { teacher2: false }), ...many(15, { teacher1: false, agreed: false, checker: false }), ...many(15, { ...no, checker: false })];
    expect(gate(luck, "agreement").verdict).toBe("not-measurable");
  });
  it("unsure is its own gate, and is left out of agreement", () => {
    const marks = [...many(40, {}), ...many(40, { ...no, checker: false }), ...many(20, { checker: "unsure" })];
    expect(gate(marks, "unsure").verdict).toBe("go");
    expect(gate(marks, "agreement")).toMatchObject({ verdict: "go", value: 1 });
    expect(gate([...marks, mark({ checker: "unsure" })], "unsure").verdict).toBe("fix");
  });
  it("the language gap counts Kiswahili and mixed answers together, and in both directions", () => {
    const en = many(20, {}), sw = (wrong: number) => [...many(10, { language: "sw" }), ...many(10 - wrong, { language: "mixed" }), ...many(wrong, { language: "mixed", checker: false })];
    expect(gate([...en, ...sw(1)], "language-gap").verdict).toBe("go");
    expect(gate([...en, ...sw(2)], "language-gap").verdict).toBe("fix");
    expect(gate([...en, ...sw(3)], "language-gap").verdict).toBe("stop");
    expect(gate([...sw(0), ...many(17, {}), ...many(3, { checker: false })], "language-gap").verdict).toBe("stop");
    expect(gate([...many(19, {}), ...sw(0)], "language-gap").verdict).toBe("not-enough");
  });
  it("too few answers is never a pass", () => {
    expect(markingGates(many(49, {})).map((g) => g.verdict)).not.toContain("go");
    expect(gate([...many(60, {}), ...many(19, { ...no, checker: false })], "false-understood").verdict).toBe("not-enough");
  });
});
