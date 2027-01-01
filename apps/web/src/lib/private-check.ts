import { checkExplanationLocally, countWords, MAX_ANSWER_WORDS, privateAnswer } from "@dunialab/content";
import type { ExplanationChecker } from "@dunialab/mission";

/**
 * Checks an answer on the phone first. Only when the phone is not satisfied does a copy go out for a
 * second look, without names, numbers, links or emails (docs/briefs/private-answers.md).
 */
export const privateChecker =
  (send: ExplanationChecker, names: () => readonly string[]): ExplanationChecker =>
  async (task, answer, locale, attempt) => {
    const own = checkExplanationLocally(task, answer, locale, attempt);
    if (own.outcome === "accepted" || countWords(answer) > MAX_ANSWER_WORDS) return own;
    const copy = privateAnswer(answer, names());
    if (!copy) return own;
    const second = await send(task, copy, locale, attempt);
    // The same rules on a copy with words missing know less than this phone does.
    return second.checkedBy === "local" ? own : second;
  };
