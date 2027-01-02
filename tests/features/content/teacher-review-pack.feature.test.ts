/**
 * Feature: a teacher can check every word a child will see, on paper (product definition: only approved packs
 * ship). The sheet is made from the content pack, so nothing can be left out, and it names the exact content
 * that was checked, so a later edit cannot pass as approved.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentFingerprint, reviewSheetHtml, validatePack, type ContentPack } from "@dunialab/content";

const pack = validatePack(JSON.parse(readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8"))).pack!;
const text = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, "\n")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** Every English and Kiswahili string anywhere in the pack, found by walking it, not by listing fields. */
function wording(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => wording(v, found));
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "en" || key === "sw") (Array.isArray(v) ? v : [v]).forEach((s) => found.add(s as string));
      else wording(v, found);
    }
  }
  return found;
}

describe("Feature: a paper review pack for the teacher", () => {
  it("Given the real lessons, then every English and Kiswahili word a child or the checker uses is on the sheet", () => {
    const strings = [...wording(pack)];
    expect(strings.length).toBeGreaterThan(200); // the walk really found the content
    const sheet = text(reviewSheetHtml(pack));
    expect(strings.filter((s) => !sheet.includes(s))).toEqual([]);
    for (const skill of pack.skills) expect(sheet).toContain(skill.outcome);
  });

  it("Given a question, then its right answers are marked, and only those", () => {
    const html = reviewSheetHtml(pack);
    const choices = [...pack.missions.flatMap((m) => m.tasks.flatMap((t) => (t.type === "choice" ? [t] : t.type === "explain" ? [t.followUp] : []))), ...(pack.challenges ?? []).map((c) => c.question),
      ...pack.features.flatMap((f) => (f.stops ?? []).map((s) => ({ options: s.options, correctOptionIds: [s.correct] })))];
    expect(pack.features.some((f) => f.stops)).toBe(true); // also the questions along a river
    expect(html.match(/class="option right"/g)).toHaveLength(choices.reduce((n, c) => n + c.correctOptionIds.length, 0));
    expect(html.match(/class="option"/g)).toHaveLength(choices.reduce((n, c) => n + c.options.length - c.correctOptionIds.length, 0));
  });

  it("Given a sheet that was signed, when one word of the lessons changes, then the fingerprint no longer matches", () => {
    const signed = contentFingerprint(pack);
    expect(reviewSheetHtml(pack)).toContain(signed);
    const edited: ContentPack = structuredClone(pack);
    edited.missions[0]!.tasks[0]!.prompt.sw += "!";
    expect(contentFingerprint(edited)).not.toBe(signed);
    // Recording the approval itself does not change what was checked.
    expect(contentFingerprint({ ...pack, review: { status: "approved", reviewedBy: "A teacher" } })).toBe(signed);
  });
});
