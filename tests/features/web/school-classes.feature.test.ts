/** Feature: what a parent reads before a child joins a class, and what a teacher sees (docs/briefs/teacher-classes.md). */
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, type ClassTable } from "../../../apps/web/src/lib/api.js";
import { problemText } from "../../../apps/web/src/lib/account.js";

const load = async (file: string) => (await import(new URL(`../../../apps/web/src/components/${file}.tsx`, import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, ""))) as Record<string, FunctionComponent<Record<string, unknown>>>;
const { ClassPromise } = await load("JoinClass");
const { ClassTableView } = await load("ClassTable");
const show = (c: FunctionComponent<Record<string, unknown>> | undefined, props: Record<string, unknown>) => renderToStaticMarkup(createElement(c!, props));

const table = (over: Partial<ClassTable> = {}): ClassTable => ({
  class: { id: "c", schoolName: "Mwangaza Primary", className: "Grade 5 Blue", grade: 5, code: null, codeExpiresAt: null, endsAt: "2027-12-31T21:00:00.000Z", children: 2 },
  skills: [{ id: "a", label: "Uses a key", mastered: 1 }, { id: "b", label: "Uses a scale", mastered: 0 }],
  children: [
    { memberId: "1", nickname: "Amani", joinedOn: "2027-01-04", latestAnswerOn: "2027-01-19", skills: { a: "mastered", b: "practising" } },
    { memberId: "2", nickname: "Zuri", joinedOn: "2027-01-05", latestAnswerOn: null, skills: { a: "not-started", b: "not-started" } },
  ],
  ...over,
});
const tableHtml = (t = table(), locale = "en") => show(ClassTableView, { table: t, locale, today: "2027-01-20", onRemove: () => {} });

describe("Feature: joining a class is an informed choice", () => {
  const promise = (over: object = {}) => show(ClassPromise, { found: { schoolName: "Mwangaza Primary", className: "Grade 5 Blue", grade: 5 }, child: { nickname: "Amani", grade: 5 }, locale: "en", ...over });
  it("names the school and class, what the teacher will and will not see, and that nobody checked who made the class", () => {
    for (const text of ["Mwangaza Primary", "Grade 5 Blue", "Amani", "nickname", "which skills", "the day of the last answer", "not see your email", "has not checked"]) expect(promise(), text).toContain(text);
    expect(promise()).not.toContain("is in Grade");
  });
  it("points out a class for another grade", () => {
    expect(promise({ found: { schoolName: "M", className: "6", grade: 6 } })).toContain("This class is for Grade 6. Amani is in Grade 5.");
  });
  it("says it in Kiswahili too", () => expect(promise({ locale: "sw" })).not.toMatch(/teacher|nickname|checked/));
  it("a school's name is shown as text, never run", () => expect(promise({ found: { schoolName: "<img src=x>", className: "B", grade: 5 } })).not.toContain("<img"));
});

describe("Feature: the teacher's class table tells the truth", () => {
  it("gives a status in words for each child and skill, and how many have mastered each skill", () => {
    const html = tableHtml();
    for (const text of ["Amani", "Mastered", "Practising", "Not started", "1 of 2", "0 of 2"]) expect(html).toContain(text);
    expect(html).not.toMatch(/%|score|rank/i);
    expect(html).toMatch(/<th scope="col"[^>]*>Uses a key/);
    expect(html).toMatch(/<th scope="row"[^>]*>Amani/);
  });
  it("a child with nothing received is not a child who failed", () => expect(tableHtml()).toContain("Nothing received yet"));
  it("marks old news as old, from the fifteenth day", () => {
    const seen = (day: string) => tableHtml(table({ children: [{ ...table().children[0]!, latestAnswerOn: day }] }));
    expect(seen("2027-01-06")).not.toContain("may not have been online");
    expect(seen("2027-01-05")).toContain("may not have been online");
  });
  it("an empty class says what to do, and shows no table", () => {
    const html = tableHtml(table({ children: [] }));
    expect(html).toContain("No children yet");
    expect(html).not.toContain("<table");
  });
  it("tells two children with one nickname apart", () => {
    const [amani] = table().children;
    const html = tableHtml(table({ children: [amani!, { ...amani!, memberId: "3", joinedOn: "2027-01-09" }] }));
    expect(html).toContain("joined 4 January");
    expect(html).toContain("joined 9 January");
    expect(tableHtml()).not.toContain("joined 4 January"); // not needed when names differ
  });
  it("speaks Kiswahili", () => expect(tableHtml(table(), "sw")).not.toMatch(/Mastered|Practising|Not started|Nothing received/));
});

describe("Feature: what to teach again", () => {
  const warmUp = { kind: "warm-up", share: "half-or-more", skill: "Uses a scale", mixUp: "Centimetres are kilometres.", minutes: 5, steps: ["Draw a line.", "Measure it."], listenFor: "Times fifty" } as const;
  const html = (teachAgain: ClassTable["teachAgain"], goingWell: string | null = null, locale = "en") => tableHtml(table({ teachAgain, goingWell }), locale);
  it("gives the likely mix-up, how common it is in words, and the steps", () => {
    for (const text of ["What to teach again", "Uses a scale", "At least half of the children who tried this", "Likely mix-up", "Centimetres are kilometres.", "5 minutes", "Draw a line.", "Measure it.", "Listen for", "Times fifty"]) expect(html(warmUp), text).toContain(text);
    expect(html({ ...warmUp, share: "some" })).toContain("Some of the children who tried this");
  });
  it("too few answers, and nothing to teach again, are different messages", () => {
    expect(html({ kind: "too-few", needed: 3 })).toContain("Not enough answers yet. We wait until 3 children have tried the same questions");
    expect(html({ kind: "nothing" })).toContain("Nothing to teach again just now");
  });
  it("says what is going well, and only when something is", () => {
    expect(html({ kind: "nothing" }, "Uses a key")).toContain("Going well");
    expect(html({ kind: "nothing" })).not.toContain("Going well");
  });
  it("shows nothing for lessons without warm-ups, or an older server", () => {
    expect(html(null)).not.toContain("What to teach again");
    expect(tableHtml()).not.toContain("What to teach again");
  });
  it("speaks Kiswahili", () => {
    for (const card of [warmUp, { kind: "too-few", needed: 3 }, { kind: "nothing" }] as const) expect(html(card, "K", "sw")).not.toMatch(/teach|children|enough|Listen|Going|minutes/);
  });
  it("the parent is told before a child joins", () => {
    expect(show(ClassPromise, { found: { schoolName: "M", className: "B", grade: 5 }, child: { nickname: "Amani", grade: 5 }, locale: "en" })).toContain("what the class as a whole should practise again");
  });
});

describe("Feature: a class problem is explained", () => {
  const says = (status: number) => problemText(new ApiError(status, "x"), "join-class", "en");
  it("each refusal has its own words", () => {
    expect(says(404)).toBe("This code does not work. It may be old. Ask the teacher for a new one.");
    expect(says(409)).toBe("This class is full. Please tell the teacher.");
    expect(says(403)).toBe("That password is not right. Nothing was changed.");
    expect(says(412)).toContain("agree to our data promise");
    expect(problemText(new ApiError(409, "x"), "new-class", "en")).toBe("You already have 10 classes. Close one first.");
  });
});
