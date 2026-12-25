/**
 * Which skills the answers just given have mastered (docs/briefs/motion.md). Only the app's own answers are
 * compared, so skills that arrive already mastered (a new phone, a reload) are never celebrated.
 */
import { computeSkillStates, type AttemptEvent } from "@dunialab/mastery";

export function newlyMastered(before: readonly AttemptEvent[], after: readonly AttemptEvent[], skillIds: readonly string[]): string[] {
  const was = computeSkillStates(before, undefined, skillIds);
  const is = computeSkillStates(after, undefined, skillIds);
  return skillIds.filter((id) => is[id]!.status === "mastered" && was[id]!.status !== "mastered");
}
