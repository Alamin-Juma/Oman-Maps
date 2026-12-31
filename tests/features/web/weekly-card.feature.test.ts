/** Feature: the parent's weekly card and the text they can share (docs/briefs/weekly-card.md). */
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Report } from "../../../apps/web/src/lib/api.js";
import { cardText } from "../../../apps/web/src/lib/weekly-card.js";

const component = new URL("../../../apps/web/src/components/WeeklyCard.tsx", import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, "");
const { WeeklyCard } = (await import(component)) as { WeeklyCard: FunctionComponent<Record<string, unknown>> };

const line = (label: string, over: object = {}) => ({ skillId: label, label, status: "practising" as const, masteredThisWeek: false, needsSupport: false, attemptsThisWeek: 2, correctThisWeek: 1, ...over });
const week = (over: Partial<Report> = {}): Report => ({
  profile: { id: "1", nickname: "Amani" }, pack: { id: "p", title: "Kenya Explorer" }, fromDay: "2027-01-04", toDay: "2027-01-10",
  activeDays: 3, skillsMasteredThisWeek: 1, skillsMasteredTotal: 1,
  lines: [line("Knows map parts", { status: "mastered", masteredThisWeek: true }), line("Uses a scale", { needsSupport: true }), line("Finds lakes", { status: "not-started", attemptsThisWeek: 0 })],
  activity: { skillId: "x", text: "Look at a map together." }, ...over,
});
const card = (report: Report, over: object = {}) => renderToStaticMarkup(createElement(WeeklyCard, { report, locale: "en", waiting: 0, ...over }));

describe("Feature: the weekly card", () => {
  it("says what was mastered, what needs help, one thing to do together, and that it is practice", () => {
    const html = card(week());
    for (const text of ["Amani", "4 to 10 January", "Mastered this week", "Knows map parts", "Could use your help", "Uses a scale", "Do this together", "Look at a map together.", "not a school assessment"]) expect(html).toContain(text);
    expect(html).not.toContain("Finds lakes"); // nothing to say about it yet
    expect(html).not.toMatch(/%|minutes played/);
  });
  it("after a week with nothing, blames nobody and still offers the activity", () => {
    const html = card(week({ activeDays: 0, skillsMasteredThisWeek: 0, lines: [line("Finds lakes", { status: "not-started", attemptsThisWeek: 0 })] }));
    expect(html).toContain("No missions this week. A new week is a new start.");
    expect(html).toContain("Look at a map together.");
  });
  it("tells the parent when answers on this phone are not counted yet", () => {
    expect(card(week(), { waiting: 4 })).toContain("4 answers on this phone are not counted yet");
    expect(card(week())).not.toContain("not counted yet");
  });
  it("leaves the activity out when the lessons have none", () => {
    expect(card(week({ activity: null }))).not.toContain("Do this together");
  });
  it("the text to share has no child's name, in either language", () => {
    const en = cardText(week(), "en");
    expect(en).toContain("Knows map parts");
    expect(en).toContain("Look at a map together.");
    expect(en).toContain("not a school assessment");
    expect(en).not.toContain("Amani");
    const sw = cardText(week(), "sw");
    expect(sw).toContain("si mtihani wa shule");
    expect(sw).not.toMatch(/Amani|This week|together\?/);
  });
  it("a week across two months names both", () => {
    expect(cardText(week({ fromDay: "2027-01-29", toDay: "2027-02-04" }), "en")).toContain("29 January to 4 February");
  });
});
