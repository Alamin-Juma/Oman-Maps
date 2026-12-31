/**
 * Mission session: one child playing one mission.
 *
 * Pure and tier-agnostic. Tier A/B (Unity) and Tier C (web) render it;
 * nothing here knows about screens, cameras or networks. That is what keeps
 * learning results comparable across tiers.
 *
 * Rules encoded here:
 *  - Tasks are played in order, one attempt each (the teacher's explanation is shown on a miss).
 *  - Explanation: at most ONE hint, then the multiple-choice follow-up.
 *  - The answers to a choice are in a new order each time it is asked, so position never gives it away (P10).
 *  - Exactly one AttemptEvent per task resolution (+1 for a follow-up), queued locally.
 */
import {
  checkExplanationLocally,
  checkSentence,
  type ChoiceTask,
  type ContentPack,
  type ExplainTask,
  type ExplanationFeedback,
  type Hint,
  type LocalizedText,
  type Locale,
  type Mission,
  type SentenceResult,
  type SentenceTask,
  type Task,
} from "@dunialab/content";
import type { AttemptEvent } from "@dunialab/mastery";
import type { Position } from "./resume.js";

export type Phase = "task" | "hint" | "follow-up" | "done";

export type ExplanationChecker = (
  task: ExplainTask,
  answer: string,
  locale: Locale,
  attempt: number,
) => Promise<ExplanationFeedback> | ExplanationFeedback;

/** What every session needs, whatever it plays. */
interface PlayOptions {
  profileId: string;
  /** ISO-8601 UTC clock. Injected for determinism in tests. */
  now?: () => string;
  /** UUID generator. Injected for determinism in tests. */
  newId?: () => string;
  /** Random number in [0, 1), for the order of the answers. Injected for determinism in tests. */
  random?: () => number;
  /**
   * Longest wait for an online checker before the on-device rubric answers (findings register
   * CR27). A verdict that arrives later is ignored. Default {@link DEFAULT_CHECKER_TIMEOUT_MS}.
   */
  checkerTimeoutMs?: number;
}

export interface SessionOptions extends PlayOptions {
  pack: ContentPack;
  missionId: string;
  context?: AttemptEvent["context"];
  /** Carry on from here (`resumeAt`), instead of from the first question. */
  at?: Position;
}

export interface ReviewSessionOptions extends PlayOptions {
  /** The questions to ask, from `reviewTasks`. At least one. */
  tasks: readonly Task[];
}

/** A mission never waits on the network for longer than this (product rule 4). */
export const DEFAULT_CHECKER_TIMEOUT_MS = 6000;

export interface SessionState {
  mission: Mission;
  phase: Phase;
  /** 0-based index of the current task. */
  index: number;
  total: number;
  /** The task to render: the mission task, or the explain task's follow-up in "follow-up" phase. */
  task: Task | null;
  /** Set in "hint" phase. */
  hint: Hint | null;
}

export interface StepResult {
  correct: boolean;
  /** Teacher-written explanation to show after the answer. */
  explanation: LocalizedText;
}

export class MissionSession {
  private index = 0;
  private phase: Phase = "task";
  private hint: Hint | null = null;
  private readonly queue: AttemptEvent[] = [];
  /** Choices as shown in this session: the order is drawn once, so a redraw never moves an answer. */
  private readonly shown = new Map<ChoiceTask, ChoiceTask>();
  /** The word tiles as shown: drawn once for each question, like the choices. */
  private readonly shownTiles = new Map<ExplainTask, SentenceTask["tiles"]>();
  /** The explanation check in progress, if any: one attempt at a time (findings register CR26). */
  private inFlight: Promise<{ feedback: ExplanationFeedback; hint: Hint | null }> | null = null;

  constructor(
    readonly mission: Mission,
    private readonly opts: Required<PlayOptions> & { context: AttemptEvent["context"] },
    at?: Position,
  ) {
    if (!(Number.isFinite(opts.checkerTimeoutMs) && opts.checkerTimeoutMs > 0)) {
      throw new Error(`checkerTimeoutMs must be a positive number of milliseconds, got ${String(opts.checkerTimeoutMs)}`);
    }
    if (at) {
      const task = mission.tasks[at.index];
      const hint = task?.type === "explain" ? (task.hints.find((h) => h.id === at.hintId) ?? null) : null;
      if (!task || (at.phase !== "task" && task.type !== "explain") || (at.phase === "hint" && !hint)) throw new Error(`mission "${mission.id}" has no such place to carry on from`);
      this.index = at.index;
      this.phase = at.phase;
      this.hint = at.phase === "hint" ? hint : null;
    }
  }

  state(): SessionState {
    const t = this.mission.tasks[this.index] ?? null;
    const task = this.phase === "done" ? null : this.phase === "follow-up" && t?.type === "explain" ? t.followUp : t;
    return {
      mission: this.mission,
      phase: this.phase,
      index: this.index,
      total: this.mission.tasks.length,
      task: task?.type === "choice" ? this.asShown(task) : task,
      hint: this.hint,
    };
  }

  private asShown(task: ChoiceTask): ChoiceTask {
    let shown = this.shown.get(task);
    if (!shown) {
      shown = { ...task, options: shuffled(task.options, this.opts.random) };
      this.shown.set(task, shown);
    }
    return shown;
  }

  /** The word tiles of the current explanation, in the order to show them; none when it has no sentence to build. */
  sentenceTiles(): SentenceTask["tiles"] {
    const { task } = this.state();
    if (task?.type !== "explain" || !task.sentence) return [];
    let shown = this.shownTiles.get(task);
    if (!shown) {
      shown = shuffled(task.sentence.tiles, this.opts.random);
      this.shownTiles.set(task, shown);
    }
    return shown;
  }

  /** Events recorded so far (copy). Persist these in the device's offline queue. */
  events(): AttemptEvent[] {
    return [...this.queue];
  }

  answerChoice(optionIds: string[]): StepResult {
    const task = this.state().task;
    if (task?.type !== "choice" || (this.phase !== "task" && this.phase !== "follow-up")) {
      throw new Error(`answerChoice is not valid now (phase=${this.phase}, task=${task?.type})`);
    }
    const correct = sameSet(optionIds, task.correctOptionIds);
    this.record(task, this.phase === "follow-up" ? "follow-up" : "choice", correct);
    this.advance();
    return { correct, explanation: task.explanation };
  }

  answerLocate(featureId: string): StepResult {
    const task = this.state().task;
    if (task?.type !== "locate" || this.phase !== "task") {
      throw new Error(`answerLocate is not valid now (phase=${this.phase}, task=${task?.type})`);
    }
    const correct = featureId === task.featureId;
    this.record(task, "locate", correct);
    this.advance();
    return { correct, explanation: task.explanation };
  }

  /**
   * @param checker optional online checker (e.g. the API). Any error falls back to the
   *                on-device rubric checker, so a mission never waits on the network.
   */
  answerExplain(
    answer: string,
    locale: Locale,
    checker?: ExplanationChecker,
  ): Promise<{ feedback: ExplanationFeedback; hint: Hint | null }> {
    // A second submission while one is being checked gets that same result: it must not record a
    // second event or advance twice, which would skip the next task (findings register CR26).
    if (this.inFlight) return this.inFlight;
    const task = this.state().task;
    if (task?.type !== "explain" || (this.phase !== "task" && this.phase !== "hint")) {
      return Promise.reject(new Error(`answerExplain is not valid now (phase=${this.phase}, task=${task?.type})`));
    }
    const run = this.checkAndApply(task, answer, locale, checker).finally(() => {
      this.inFlight = null;
    });
    this.inFlight = run;
    return run;
  }

  /** The explanation built from word tiles: one tile for each blank. Checked here, never sent anywhere. */
  answerSentence(tileIds: readonly string[]): SentenceResult {
    const task = this.state().task;
    if (task?.type !== "explain" || (this.phase !== "task" && this.phase !== "hint") || this.inFlight) {
      throw new Error(`answerSentence is not valid now (phase=${this.phase}, task=${task?.type})`);
    }
    const result = checkSentence(task, tileIds, this.phase === "hint" ? 2 : 1);
    this.apply(task, result.feedback);
    return result;
  }

  private async checkAndApply(
    task: ExplainTask,
    answer: string,
    locale: Locale,
    checker?: ExplanationChecker,
  ): Promise<{ feedback: ExplanationFeedback; hint: Hint | null }> {
    const attempt = this.phase === "hint" ? 2 : 1;

    let feedback: ExplanationFeedback;
    try {
      feedback = checker
        ? await withDeadline(Promise.resolve(checker(task, answer, locale, attempt)), this.opts.checkerTimeoutMs)
        : checkExplanationLocally(task, answer, locale, attempt);
    } catch {
      // Any failure, including the deadline, is answered by the on-device rubric.
      feedback = checkExplanationLocally(task, answer, locale, attempt);
    }
    // Never more than one hint, whatever a checker says.
    if (feedback.outcome === "hint" && attempt >= 2) feedback = { ...feedback, outcome: "choice-follow-up", hintId: null };

    this.apply(task, feedback);
    return { feedback, hint: this.hint };
  }

  /** One rule for every way of explaining: right, or one hint, or the multiple-choice question. */
  private apply(task: ExplainTask, feedback: ExplanationFeedback) {
    if (feedback.outcome === "accepted") {
      this.record(task, "explain", true, feedback.checkedBy);
      this.hint = null;
      this.advance();
    } else if (feedback.outcome === "hint") {
      this.hint = task.hints.find((h) => h.id === feedback.hintId) ?? task.hints[0] ?? null;
      this.phase = "hint";
    } else {
      this.record(task, "explain", false, feedback.checkedBy);
      this.hint = null;
      this.phase = "follow-up";
    }
  }

  private record(task: Task | ChoiceTask, kind: AttemptEvent["kind"], correct: boolean, checkedBy?: "ai" | "local") {
    this.queue.push({
      eventId: this.opts.newId(),
      profileId: this.opts.profileId,
      skillId: task.skillId,
      taskId: task.id,
      kind,
      correct,
      occurredAt: this.opts.now(),
      context: this.opts.context,
      ...(checkedBy ? { checkedBy } : {}),
    });
  }

  private advance() {
    this.index += 1;
    this.phase = this.index >= this.mission.tasks.length ? "done" : "task";
  }
}

/** A fair shuffle (Fisher-Yates) of a copy. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function sameSet(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  return sa.size === new Set(b).size && b.every((x) => sa.has(x));
}

/**
 * RFC 4122 v4 UUID. `crypto.randomUUID` exists only in secure contexts (HTTPS/localhost);
 * a phone opening the dev server by LAN IP over plain HTTP lacks it, so fall back to
 * `crypto.getRandomValues`, which is available everywhere and equally secure.
 */
export function uuid(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // variant 10
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const withDefaults = (opts: PlayOptions): Required<PlayOptions> => ({
  profileId: opts.profileId,
  now: opts.now ?? (() => new Date().toISOString()),
  newId: opts.newId ?? uuid,
  random: opts.random ?? Math.random,
  checkerTimeoutMs: opts.checkerTimeoutMs ?? DEFAULT_CHECKER_TIMEOUT_MS,
});

export function createMissionSession(opts: SessionOptions): MissionSession {
  const mission = opts.pack.missions.find((m) => m.id === opts.missionId);
  if (!mission) throw new Error(`mission "${opts.missionId}" not found in pack "${opts.pack.id}"`);
  return new MissionSession(mission, { ...withDefaults(opts), context: opts.context ?? "mission" }, opts.at);
}

/**
 * A quick review: the chosen questions, played exactly like a mission (one hint, follow-up, time
 * limit) and recorded with `context: "review"`, which is what schedules the next one.
 */
export function createReviewSession(opts: ReviewSessionOptions): MissionSession {
  if (opts.tasks.length === 0) throw new Error("a review needs at least one question");
  const review: Mission = {
    id: "quick-review",
    subStrandId: "quick-review",
    title: { en: "Quick review", sw: "Marudio ya haraka" },
    intro: { en: "A few questions to help you remember.", sw: "Maswali machache ya kukusaidia kukumbuka." },
    minutes: opts.tasks.length,
    tasks: [...opts.tasks],
  };
  return new MissionSession(review, { ...withDefaults(opts), context: "review" });
}

/**
 * Settle with `work`, or reject once `ms` have passed. A late result is simply never observed,
 * so it cannot change an attempt that the local rubric already answered (findings register CR27).
 * A timer, not I/O: the package stays free of network and framework code.
 */
function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`checker did not answer within ${ms} ms`)), ms);
  });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}
