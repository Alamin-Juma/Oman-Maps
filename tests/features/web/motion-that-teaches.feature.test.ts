/**
 * Feature: motion that teaches (docs/briefs/motion.md).
 *   The map moves to show an answer, never to give the next one away; rivers follow their real path; and
 *   mastering a skill is celebrated when it is earned, not whenever mastered skills appear on the phone.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validatePack } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import { glidesTo, nearestTo } from "../../../apps/web/src/lib/map-camera.js";
import { newlyMastered } from "../../../apps/web/src/lib/mastery-moment.js";
import { riverLines } from "../../../apps/web/src/lib/river-lines.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8"));
const pack = validatePack(read("packages/content/packs/kenya-explorer.json")).pack!;
const skills = pack.skills.map((s) => s.id);

let n = 0;
const answer = (day: string, kind: AttemptEvent["kind"], correct = true): AttemptEvent => ({
  eventId: `e${++n}`, profileId: "p", skillId: "map.elements", taskId: "t", kind, correct, occurredAt: `${day}T07:00:00Z`, context: "mission",
});

describe("Feature: motion that teaches", () => {
  it("Given a skill practised yesterday, when today's answers master it, then it is celebrated once", () => {
    const before = [answer("2027-01-11", "choice"), answer("2027-01-11", "explain")];
    const today = answer("2027-01-12", "choice");
    expect(newlyMastered(before, [...before, today], skills)).toEqual(["map.elements"]);
    expect(newlyMastered([...before, today], [...before, today, answer("2027-01-12", "choice")], skills)).toEqual([]);
  });

  it("Given answers that do not master a skill, then nothing is celebrated", () => {
    expect(newlyMastered([], [answer("2027-01-11", "choice")], skills)).toEqual([]);
  });

  it("Given every question of every mission, then the map never moves in on a place that is, or could be, the next answer", () => {
    let glides = 0;
    let stays = 0;
    for (const mission of pack.missions) {
      mission.tasks.forEach((task, i) => {
        if (task.type !== "locate") return;
        const next = mission.tasks[i + 1] ?? null;
        const place = pack.features.find((f) => f.id === task.featureId)!;
        const answers = next?.type === "choice" ? next.options.filter((o) => next.correctOptionIds.includes(o.id)).map((o) => o.text.en) : [];
        const givesAway = next?.type === "locate" || answers.some((a) => a.includes(place.name.en));
        expect(glidesTo(next, place), task.id).toBe(!givesAway);
        givesAway ? stays++ : glides++;
      });
    }
    expect(glides).toBeGreaterThan(0); // both cases exist in the real missions
    expect(stays).toBeGreaterThan(0);
  });

  it("Given the generated river file, then every river of the pack has its real, light line from source to sea", () => {
    const file = read(`content-assets/${pack.id}/3d/rivers.json`);
    const lines = riverLines(file, pack);
    for (const river of pack.features.filter((f) => f.kind === "river")) {
      const line = lines[river.id]!;
      const full = file.rivers.find((r: { featureId: string }) => r.featureId === river.id).points;
      expect(line.length).toBeGreaterThan(river.path!.length * 5); // far truer than the pack's sketch
      expect(line.length).toBeLessThan(full.length);
      expect(line[0]![0]).toBeCloseTo(full[0][0], 2);
      expect(line.at(-1)![1]).toBeCloseTo(full.at(-1)[1], 2);
      expect(line).toContainEqual(nearestTo(line, river.anchor)); // its marker stands on the river
    }
  });
});
