/** The sentence a child completes with word tiles (docs/briefs/sentence-builder.md). Pure; no AI. */
import type { ExplanationFeedback } from "./feedback.js";
import type { ExplainTask, Hint, SentenceTask } from "./schema.js";

/** The words around the blanks, in reading order. A blank is its place in `gaps`. */
export type SentencePart = { text: string } | { gap: number };

export function sentenceParts(frame: string): SentencePart[] {
  return frame.split(/(\{\d+\})/).filter(Boolean).map((part) => {
    const blank = /^\{(\d+)\}$/.exec(part);
    return blank ? { gap: Number(blank[1]) - 1 } : { text: part };
  });
}

export interface SentenceResult {
  feedback: ExplanationFeedback;
  hint: Hint | null;
  /** For each blank, was the tile right? */
  right: boolean[];
}

/**
 * @param tileIds the tile in each blank, in the order of `gaps`.
 * @param attempt 1-based. One hint at most, then the multiple-choice question: the same rule as for a written answer.
 */
export function checkSentence(task: ExplainTask, tileIds: readonly string[], attempt = 1): SentenceResult {
  const { sentence } = task;
  if (!sentence) throw new Error(`task "${task.id}" has no sentence to build`);
  const known = new Set(sentence.tiles.map((t) => t.id));
  if (tileIds.length !== sentence.gaps.length || new Set(tileIds).size !== tileIds.length || !tileIds.every((id) => known.has(id))) {
    throw new Error("every blank needs its own tile");
  }
  const right = sentence.gaps.map((g, i) => g.correctTileIds.includes(tileIds[i]!));
  const firstWrong = sentence.gaps[right.indexOf(false)];
  const hint = firstWrong && attempt < 2 ? (task.hints.find((h) => h.id === firstWrong.hintId) ?? null) : null;
  const outcome = !firstWrong ? "accepted" : hint ? "hint" : "choice-follow-up";
  return { feedback: { outcome, hintId: hint?.id ?? null, criteriaMet: [], confidence: 1, checkedBy: "local", flagForTeacher: false }, hint, right };
}

/** Why a child could not finish this sentence, or a teacher would not mean it. Empty when it is sound. */
export function sentenceProblems(sentence: SentenceTask, hintIds: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const ids = sentence.tiles.map((t) => t.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problems.push(`duplicate tile id "${id}"`);
  for (const locale of ["en", "sw"] as const) {
    const found = sentenceParts(sentence.frame[locale]).flatMap((p) => ("gap" in p ? [p.gap] : []));
    const all = new Set([...found, ...sentence.gaps.keys()]);
    for (const gap of all) {
      const times = found.filter((g) => g === gap).length;
      if (times !== 1 || !sentence.gaps[gap]) problems.push(`the blank {${gap + 1}} must be described once and appear once in the "${locale}" sentence`);
    }
  }
  for (const gap of sentence.gaps) {
    for (const id of gap.correctTileIds) if (!ids.includes(id)) problems.push(`unknown tile "${id}"`);
    if (!hintIds.has(gap.hintId)) problems.push(`unknown hint "${gap.hintId}"`);
  }
  const canFill = (gap: number, used: readonly string[]): boolean =>
    gap === sentence.gaps.length || sentence.gaps[gap]!.correctTileIds.some((id) => !used.includes(id) && canFill(gap + 1, [...used, id]));
  if (!canFill(0, [])) problems.push("the sentence cannot be completed: two blanks need the same tile");
  const needed = new Set(sentence.gaps.flatMap((g) => g.correctTileIds));
  if (ids.every((id) => needed.has(id))) problems.push("offer at least one tile that is not needed");
  return problems;
}
