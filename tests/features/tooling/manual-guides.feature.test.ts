/** Every feature brief that is built has a step-by-step manual guide a person can follow (CLAUDE.md rule 5). */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const DOCS = fileURLToPath(new URL("../../../docs", import.meta.url));
const GUIDES = join(DOCS, "manual-tests");
/** Not features: the template, a handover note, and a spike that has not been run. */
const NOT_FEATURES = ["_template.md", "3d-explorer-handover.md", "tier-b-spike.md"];

const briefs = readdirSync(join(DOCS, "briefs")).filter((f) => f.endsWith(".md") && !NOT_FEATURES.includes(f));
const guides = readdirSync(GUIDES).filter((f) => /^\d\d-.*\.md$/.test(f));

describe("Feature: every feature has a manual test guide", () => {
  it.each(briefs)("Given the brief %s, Then it links to a guide that exists", (brief) => {
    const text = readFileSync(join(DOCS, "briefs", brief), "utf8");
    const linked = [...text.matchAll(/\.\.\/manual-tests\/(\d\d-[\w-]+\.md)/g)].map((m) => m[1]!);
    expect(linked, `${brief} links to no guide`).not.toHaveLength(0);
    for (const guide of linked) expect(existsSync(join(GUIDES, guide)), guide).toBe(true);
  });

  it("Then the guides' front page lists every guide", () => {
    const index = readFileSync(join(GUIDES, "README.md"), "utf8");
    expect(guides.length).toBeGreaterThan(1);
    expect(guides.filter((g) => !index.includes(`(${g})`))).toEqual([]);
  });

  it.each(guides.filter((g) => g !== "00-walkthrough.md"))("Then %s says how to start, what to do, what to see and what must not happen", (guide) => {
    const text = readFileSync(join(GUIDES, guide), "utf8");
    for (const part of ["## Start", "| # | Do this | You should see |", "## Must not happen"]) expect(text).toContain(part);
  });
});
