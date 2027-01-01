import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { countWords, lineId, MAX_ANSWER_WORDS } from "@dunialab/content";
import type { ContentPack, ExplanationFeedback, Feature, Hint, Locale, Task } from "@dunialab/content";
import { createMissionSession, createReviewSession, missionCode, type Bookmark, type Position, type ExplanationChecker, type MissionSession } from "@dunialab/mission";
import type { AttemptEvent } from "@dunialab/mastery";
import { t } from "../lib/packs.js";
import { applyInMissionScope } from "../lib/session.js";
import { glidesTo, type MapMoment } from "../lib/map-camera.js";
import { keepSounds } from "../lib/narration.js";
import { voice } from "../lib/voice.js";
import { BreakCard } from "./BreakCard.js";
import { Listen } from "./Listen.js";
import { SentenceBuilder } from "./SentenceBuilder.js";
import { MasteryMoment } from "./MasteryMoment.js";

/** What to play: one of the pack's missions, or a quick review of chosen questions. */
export type Play = { kind: "mission"; missionId: string; carryOn?: { at: Position; eventIds: readonly string[] } } | { kind: "review"; tasks: readonly Task[] };

interface Props {
  pack: ContentPack;
  /** Must stay the same object while it is played: a new one starts a new session. */
  play: Play;
  profileId: string;
  locale: Locale;
  checker?: ExplanationChecker;
  isSignInCurrent: () => boolean;
  /** Keeps the child's place in a mission. Called before the answers themselves are saved. */
  onPlace: (bookmark: Bookmark) => void;
  /** Asked between questions: is it time to suggest a break? */
  isBreakDue: () => boolean;
  /** The child chose to rest, or to keep playing. */
  onBreak: (choice: "rest" | "continue") => void;
  onEvents: (events: AttemptEvent[]) => void;
  onExit: () => void;
  /** Lets the map send taps to the current locate task. */
  registerTapHandler: (fn: ((f: Feature) => void) | null) => void;
  /** Shows an answer on the map. */
  showOnMap: (moment: MapMoment) => void;
  /** Brings the whole map back, when the child has moved on. */
  showWholeMap: () => void;
  /** Skills mastered since this was started. */
  mastered: readonly string[];
  /** Shown when it is finished, for example when the next review is. */
  doneNote?: string | null;
}

const tryThis = (locale: Locale) => (locale === "sw" ? "Tujaribu swali hili." : "Let's try this question instead.");

interface Banner {
  tone: "good" | "info" | "try";
  text: string;
  /** Its recording, in the language it was written in: the text stays as it is when the language changes. */
  src?: string | undefined;
}

/** Feedback arrives softly; the tick draws itself. The words carry the meaning. */
function Feedback({ banner, locale }: { banner: Banner; locale: Locale }) {
  return (
    <p className={`banner ${banner.tone}`}>
      {banner.tone === "good" && <svg className="tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M4 13l5 5L20 6" /></svg>}
      <span>{banner.text}</span>
      <Listen key={locale} src={banner.src} locale={locale} />
    </p>
  );
}

export function MissionPlayer({ pack, play, profileId, locale, checker, isSignInCurrent, onPlace, isBreakDue, onBreak, onEvents, onExit, registerTapHandler, showOnMap, showWholeMap, mastered, doneNote }: Props) {
  const session = useMemo<MissionSession>(
    () => (play.kind === "review" ? createReviewSession({ tasks: play.tasks, profileId }) : createMissionSession({ pack, missionId: play.missionId, profileId, ...(play.carryOn ? { at: play.carryOn.at } : {}) })),
    [pack, play, profileId],
  );
  const [, setTick] = useState(0);
  const [banner, setBannerState] = useState<Banner | null>(() => {
    // Carrying on: say again what was on the screen.
    const { phase, hint, task } = session.state();
    if (phase === "hint" && hint) return { tone: "try", text: `💡 ${t(hint.text, locale)}`, src: voice(pack.id, lineId.hint(task!.id, hint.id), locale) };
    return phase === "follow-up" ? { tone: "info", text: tryThis(locale) } : null;
  });
  const [onBreakNow, setOnBreakNow] = useState(false);
  const answers = useRef(0);
  const setBanner = (b: Banner) => {
    answers.current += 1;
    setBannerState(b);
  };
  const [answer, setAnswer] = useState("");
  /** Children start with word tiles where the question has them, and may choose to write instead. */
  const [writing, setWriting] = useState(false);
  const [placed, setPlaced] = useState<{ taskId: string; tiles: (string | null)[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const emitted = useRef(0);
  const live = useRef(true);
  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const state = session.state();
  const task = state.task;

  const flush = () => {
    const all = session.events();
    const now = session.state();
    if (play.kind === "mission") {
      onPlace({
        missionId: session.mission.id,
        missionCode: missionCode(session.mission),
        eventIds: [...(play.carryOn?.eventIds ?? []), ...all.map((e) => e.eventId)],
        hint: now.phase === "hint" && now.task && now.hint ? { taskId: now.task.id, hintId: now.hint.id } : null,
      });
    }
    if (all.length > emitted.current) {
      onEvents(all.slice(emitted.current));
      emitted.current = all.length;
    }
    // Only between questions, and not when one is left: finishing feels better than stopping there.
    if (now.phase === "task" && now.index < now.total - 1 && isBreakDue()) setOnBreakNow(true);
    setTick((n) => n + 1);
  };

  // Map taps go to locate tasks only.
  useEffect(() => {
    if (task?.type === "locate" && state.phase === "task" && !onBreakNow) {
      registerTapHandler((f) => {
        const r = session.answerLocate(f.id);
        setBanner({ tone: r.correct ? "good" : "info", text: t(r.explanation, locale), src: voice(pack.id, lineId.after(task.id), locale) });
        const asked = pack.features.find((place) => place.id === task.featureId);
        showOnMap({ tappedId: f.id, revealId: task.featureId, correct: r.correct, glide: asked !== undefined && glidesTo(session.state().task, asked), n: answers.current });
        flush();
      });
    } else {
      registerTapHandler(null);
    }
    return () => registerTapHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, state.phase, onBreakNow]);

  const choose = (optionId: string) => {
    const r = session.answerChoice([optionId]);
    setBanner({ tone: r.correct ? "good" : "info", text: t(r.explanation, locale), src: voice(pack.id, lineId.after(task!.id), locale) });
    showWholeMap();
    flush();
  };

  const showResult = ({ feedback, hint }: { feedback: ExplanationFeedback; hint: Hint | null }) => {
    if (feedback.outcome === "accepted") setBanner({ tone: "good", text: locale === "sw" ? "Maelezo mazuri!" : "Great explanation!" });
    else if (feedback.outcome === "hint" && hint) setBanner({ tone: "try", text: `💡 ${t(hint.text, locale)}`, src: voice(pack.id, lineId.hint(task!.id, hint.id), locale) });
    else setBanner({ tone: "info", text: tryThis(locale) });
    setAnswer("");
    showWholeMap();
    flush();
  };

  const explain = async () => {
    const isCurrent = () => live.current && isSignInCurrent();
    setBusy(true);
    try {
      // A 401 can end the sign-in before React unmounts the mission and the local fallback can
      // finish in that gap. Check both scopes before showing feedback or saving the result.
      await applyInMissionScope(session.answerExplain(answer, locale, checker), isCurrent, showResult);
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };

  const say = (line: string) => {
    const src = voice(pack.id, line, locale);
    return <Listen key={`${line}.${locale}`} src={src} locale={locale} />;
  };
  // What this mission says, kept on the phone in case the connection goes.
  useEffect(() => {
    const ids = play.kind === "review" ? [] : [lineId.mission(play.missionId), ...session.mission.tasks.flatMap((x) => [lineId.question(x.id), ...(x.type === "explain" ? [lineId.question(x.followUp.id), lineId.after(x.followUp.id), ...x.hints.map((h) => lineId.hint(x.id, h.id))] : [lineId.after(x.id)])])];
    keepSounds(ids.flatMap((id) => voice(pack.id, id, locale) ?? []));
  }, [pack, play, session, locale]);

  const words = countWords(answer);
  const tooLong = words > MAX_ANSWER_WORDS;

  const sentence = task?.type === "explain" ? task.sentence : undefined;
  const tiles = sentence && (placed?.taskId === task!.id ? placed.tiles : sentence.gaps.map(() => null));
  const placeTiles = (next: (string | null)[]) => setPlaced({ taskId: task!.id, tiles: next });
  const checkTiles = () => {
    const chosen = (tiles ?? []).filter((x) => x !== null);
    const result = session.answerSentence(chosen);
    placeTiles(chosen.map((x, i) => (result.right[i] ? x : null))); // what was right stays
    showResult(result);
  };

  if (state.phase === "done") {
    return (
      <section className="panel">
        {play.kind === "review" ? (
          <h2>{locale === "sw" ? "Umemaliza marudio! 👏" : "Review done! 👏"}</h2>
        ) : (
          <h2>{locale === "sw" ? "Kazi imekamilika! 🎉" : "Mission complete! 🎉"}</h2>
        )}
        {banner && <Feedback key={answers.current} banner={banner} locale={locale} />}
        <MasteryMoment pack={pack} skillIds={mastered} locale={locale} />
        {doneNote && <p className="muted">{doneNote}</p>}
        <button className="primary" onClick={onExit}>{locale === "sw" ? "Rudi kwenye misheni" : "Back to missions"}</button>
      </section>
    );
  }

  if (onBreakNow) {
    return (
      <>
        {banner && <Feedback key={answers.current} banner={banner} locale={locale} />}
        <BreakCard locale={locale} onRest={() => onBreak("rest")} onContinue={() => { setOnBreakNow(false); onBreak("continue"); }} />
      </>
    );
  }

  return (
    <section className="panel">
      <header className="mission-head">
        <button className="link" onClick={onExit}>← {locale === "sw" ? "Toka" : "Exit"}</button>
        <span className="progress">{state.index + 1} / {state.total}</span>
      </header>
      <h2>{t(state.mission.title, locale)}</h2>
      {state.index === 0 && !banner && <p className="intro">{t(state.mission.intro, locale)} {play.kind === "mission" && say(lineId.mission(state.mission.id))}</p>}
      {banner && <Feedback key={answers.current} banner={banner} locale={locale} />}

      {task && <p className="prompt">{t(task.prompt, locale)} {say(lineId.question(task.id))}</p>}

      {task?.type === "choice" && (
        <div className="choices">
          {task.options.map((o) => (
            <button key={o.id} onClick={() => choose(o.id)}>{t(o.text, locale)}</button>
          ))}
        </div>
      )}

      {task?.type === "locate" && <p className="hint-text">👆 {locale === "sw" ? "Gusa kwenye ramani" : "Tap it on the map"}</p>}

      {task?.type === "explain" && sentence && tiles && !writing && (
        <div className="explain">
          <SentenceBuilder sentence={sentence} tiles={session.sentenceTiles()} placed={tiles} onPlace={placeTiles} locale={locale} />
          <button className="primary" disabled={tiles.includes(null)} onClick={checkTiles}>{locale === "sw" ? "Angalia sentensi yangu" : "Check my sentence"}</button>
          <button className="link" onClick={() => setWriting(true)}>{locale === "sw" ? "Nitaandika mwenyewe" : "I will write it myself"}</button>
        </div>
      )}

      {task?.type === "explain" && (writing || !sentence) && (
        <div className="explain">
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={500}
            rows={4}
            placeholder={locale === "sw" ? "Andika maelezo yako..." : "Write your explanation..."}
          />
          {task.wordBank && (
            <div className="word-bank">
              {task.wordBank[locale].map((w) => (
                <button key={w} className="chip" onClick={() => setAnswer((a) => `${a}${a && !a.endsWith(" ") ? " " : ""}${w}`)}>{w}</button>
              ))}
            </div>
          )}
          <p className="hint-text" role="status">
            {tooLong && (locale === "sw" ? `Tumia maneno ${MAX_ANSWER_WORDS} au machache. Umeandika ${words}.` : `Use ${MAX_ANSWER_WORDS} words or fewer. You have ${words}.`)}
          </p>
          <button className="primary" disabled={busy || tooLong || answer.trim().length === 0} onClick={explain}>
            {busy ? (locale === "sw" ? "Inaangalia..." : "Checking...") : locale === "sw" ? "Tuma" : "Check my answer"}
          </button>
          {sentence && <button className="link" disabled={busy} onClick={() => setWriting(false)}>{locale === "sw" ? "Nitatumia maneno" : "Use the word tiles"}</button>}
        </div>
      )}
    </section>
  );
}
