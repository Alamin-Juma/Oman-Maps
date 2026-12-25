/**
 * Carrying on an unfinished mission (docs/briefs/break-and-resume.md; findings register R6, D6). Pure.
 *
 * The answers really saved on the phone decide the place. A bookmark only says which of them belong to this time
 * the mission is played, so a crash can neither repeat a saved answer nor skip a question whose answer was lost.
 * Specified by fixtures/resume.json, which the C# version must pass too.
 */
import { fingerprint, type Mission } from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";

export interface Bookmark {
  missionId: string;
  /** The mission's content when it was started: a changed mission starts again. */
  missionCode: string;
  /** Answers given this time, noted before they are saved. */
  eventIds: string[];
  /** The hint on the screen, if any. */
  hint: { taskId: string; hintId: string } | null;
}

/** A place in a mission. */
export interface Position {
  index: number;
  phase: "task" | "hint" | "follow-up";
  hintId: string | null;
}

export const missionCode = (mission: Mission): string => fingerprint(mission);

/** Where to carry on, or null when there is nothing to: not begun, finished, or the mission has changed. */
export function resumeAt(mission: Mission, bookmark: Bookmark, events: readonly AttemptEvent[]): Position | null {
  if (bookmark.missionId !== mission.id) return null;
  const mine = new Set(bookmark.eventIds);
  const answers = new Map(events.filter((e) => mine.has(e.eventId)).map((e) => [e.taskId, e]));
  if (answers.size === 0 && !bookmark.hint) return null;
  if (bookmark.missionCode !== missionCode(mission)) return null;

  for (const [index, task] of mission.tasks.entries()) {
    const answer = answers.get(task.id);
    if (!answer) {
      const hintId = bookmark.hint?.taskId === task.id ? bookmark.hint.hintId : null;
      if (task.type === "explain" && task.hints.some((h) => h.id === hintId)) return { index, phase: "hint", hintId };
      return index === 0 ? null : { index, phase: "task", hintId: null };
    }
    if (task.type === "explain" && !answer.correct && !answers.has(task.followUp.id)) return { index, phase: "follow-up", hintId: null };
  }
  return null;
}
