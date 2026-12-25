/**
 * The questions of a quick review (docs/briefs/spaced-review.md; findings register P1).
 *
 * `@dunialab/mastery` decides WHICH skills are due and in what order; this picks one teacher-reviewed
 * question for each. Pure and deterministic: the same events always give the same questions, on every
 * tier. Specified by fixtures/review-choice.json, which the C# version must pass too.
 */
import type { ContentPack, Task } from "@dunialab/content";
import { buildReviewQueue, computeSkillStates, DEFAULT_RULES, type AttemptEvent, type MasteryRules } from "@dunialab/mastery";

/** The parts of a content pack a review reads. */
export interface ReviewPack {
  skills: readonly Pick<ContentPack["skills"][number], "id" | "subStrandId">[];
  missions: readonly { tasks: readonly Task[] }[];
}

/** At most this many questions in one review, one per skill (founder, 25 Dec 2026). */
export const REVIEW_LIMIT = 5;

/**
 * One question for each skill due on `today` (the child's local day), most overdue first with topics
 * mixed. Empty when nothing is due.
 *
 * For each skill: its explanation question while none has been accepted (mastery needs one);
 * otherwise the question the child answered longest ago.
 */
export function reviewTasks(
  pack: ReviewPack,
  events: readonly AttemptEvent[],
  today: string,
  { limit = REVIEW_LIMIT, rules = DEFAULT_RULES }: { limit?: number; rules?: MasteryRules } = {},
): Task[] {
  const bySkill = new Map<string, Task[]>();
  for (const task of pack.missions.flatMap((m) => m.tasks)) {
    const list = bySkill.get(task.skillId);
    if (list) list.push(task);
    else bySkill.set(task.skillId, [task]);
  }
  const lastAnswered = new Map<string, number>();
  for (const e of events) lastAnswered.set(e.taskId, Math.max(lastAnswered.get(e.taskId) ?? -Infinity, Date.parse(e.occurredAt)));

  // Skills the pack no longer has are left out BEFORE the queue is cut to its limit.
  const states = computeSkillStates(events.filter((e) => bySkill.has(e.skillId)), rules);
  const topics = Object.fromEntries(pack.skills.map((s) => [s.id, s.subStrandId]));

  return buildReviewQueue(states, today, topics, limit).map(({ skillId }) => {
    const tasks = bySkill.get(skillId)!;
    if (!states[skillId]!.hasCorrectExplanation) {
      const explain = tasks.find((t) => t.type === "explain");
      if (explain) return explain;
    }
    const answeredAt = (t: Task) => Math.max(lastAnswered.get(t.id) ?? -Infinity, t.type === "explain" ? (lastAnswered.get(t.followUp.id) ?? -Infinity) : -Infinity);
    const met = tasks.filter((t) => answeredAt(t) > -Infinity);
    // None met: a new pack version replaced them. Any question of the skill is still reviewed content.
    return (met.length ? met : tasks).reduce((oldest, t) => (answeredAt(t) < answeredAt(oldest) ? t : oldest));
  });
}
