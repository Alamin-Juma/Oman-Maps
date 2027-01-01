/** Nothing is said about fewer children than this (docs/briefs/teach-again.md). */
const MIN_CHILDREN = 3;
/** Fewer unsure children than this would point at one child. */
const MIN_UNSURE = 2;

interface Answer {
  taskId: string;
  correct: boolean;
  occurredAt: string;
}

export type TeachAgain<W> = { kind: "warm-up"; warmUp: W; share: "half-or-more" | "some" } | { kind: "too-few"; needed: number } | { kind: "nothing" };

/**
 * The one mix-up worth five minutes of a lesson: the warm-up whose questions the largest share of the children who tried
 * them still miss. `answers` has one list for each child. Null when the pack has no warm-ups.
 */
export function teachAgain<W extends { taskIds: readonly string[] }>(answers: readonly (readonly Answer[])[], warmUps: readonly W[]): TeachAgain<W> | null {
  if (warmUps.length === 0) return null;
  const newest = answers.map((list) => {
    const last = new Map<string, Answer>();
    for (const a of list) if (a.occurredAt >= (last.get(a.taskId)?.occurredAt ?? "")) last.set(a.taskId, a);
    return last;
  });
  const counted = warmUps.map((warmUp) => {
    const tried = newest.map((child) => warmUp.taskIds.flatMap((id) => child.get(id) ?? [])).filter((list) => list.length > 0);
    return { warmUp, tried: tried.length, unsure: tried.filter((list) => list.some((a) => !a.correct)).length };
  });
  const enough = counted.filter((c) => c.tried >= MIN_CHILDREN);
  if (enough.length === 0) return { kind: "too-few", needed: MIN_CHILDREN };
  const [worst] = enough
    .filter((c) => c.unsure >= MIN_UNSURE && c.unsure * 3 >= c.tried)
    .sort((a, b) => b.unsure * a.tried - a.unsure * b.tried || b.unsure - a.unsure);
  return worst ? { kind: "warm-up", warmUp: worst.warmUp, share: worst.unsure * 2 >= worst.tried ? "half-or-more" : "some" } : { kind: "nothing" };
}

/** The skill most of the class has mastered, when at least half have. */
export function goingWell(skills: readonly { label: string; mastered: number }[], children: number): string | null {
  const best = skills.reduce<{ label: string; mastered: number } | null>((top, s) => (s.mastered > (top?.mastered ?? 0) ? s : top), null);
  return best && children >= MIN_CHILDREN && best.mastered * 2 >= children ? best.label : null;
}
