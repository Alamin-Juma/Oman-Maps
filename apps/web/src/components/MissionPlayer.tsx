import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ContentPack, Feature, Locale, Task } from "@dunialab/content";
import { createMissionSession, createReviewSession, type ExplanationChecker, type MissionSession } from "@dunialab/mission";
import type { AttemptEvent } from "@dunialab/mastery";
import { t } from "../lib/packs.js";
import { applyInMissionScope } from "../lib/session.js";
import { glidesTo, type MapMoment } from "../lib/map-camera.js";
import { MasteryMoment } from "./MasteryMoment.js";

/** What to play: one of the pack's missions, or a quick review of chosen questions. */
export type Play = { kind: "mission"; missionId: string } | { kind: "review"; tasks: readonly Task[] };

interface Props {
  pack: ContentPack;
  /** Must stay the same object while it is played: a new one starts a new session. */
  play: Play;
  profileId: string;
  locale: Locale;
  checker?: ExplanationChecker;
  isSignInCurrent: () => boolean;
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

interface Banner {
  tone: "good" | "info" | "try";
  text: string;
}

/** Feedback arrives softly; the tick draws itself. The words carry the meaning. */
function Feedback({ banner }: { banner: Banner }) {
  return (
    <p className={`banner ${banner.tone}`}>
      {banner.tone === "good" && <svg className="tick" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M4 13l5 5L20 6" /></svg>}
      <span>{banner.text}</span>
    </p>
  );
}

export function MissionPlayer({ pack, play, profileId, locale, checker, isSignInCurrent, onEvents, onExit, registerTapHandler, showOnMap, showWholeMap, mastered, doneNote }: Props) {
  const session = useMemo<MissionSession>(
    () => (play.kind === "review" ? createReviewSession({ tasks: play.tasks, profileId }) : createMissionSession({ pack, missionId: play.missionId, profileId })),
    [pack, play, profileId],
  );
  const [, setTick] = useState(0);
  const [banner, setBannerState] = useState<Banner | null>(null);
  const answers = useRef(0);
  const setBanner = (b: Banner) => {
    answers.current += 1;
    setBannerState(b);
  };
  const [answer, setAnswer] = useState("");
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
    if (all.length > emitted.current) {
      onEvents(all.slice(emitted.current));
      emitted.current = all.length;
    }
    setTick((n) => n + 1);
  };

  // Map taps go to locate tasks only.
  useEffect(() => {
    if (task?.type === "locate" && state.phase === "task") {
      registerTapHandler((f) => {
        const r = session.answerLocate(f.id);
        setBanner({ tone: r.correct ? "good" : "info", text: t(r.explanation, locale) });
        const asked = pack.features.find((place) => place.id === task.featureId);
        showOnMap({ tappedId: f.id, revealId: task.featureId, correct: r.correct, glide: asked !== undefined && glidesTo(session.state().task, asked), n: answers.current });
        flush();
      });
    } else {
      registerTapHandler(null);
    }
    return () => registerTapHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, state.phase]);

  const choose = (optionId: string) => {
    const r = session.answerChoice([optionId]);
    setBanner({ tone: r.correct ? "good" : "info", text: t(r.explanation, locale) });
    showWholeMap();
    flush();
  };

  const explain = async () => {
    const isCurrent = () => live.current && isSignInCurrent();
    setBusy(true);
    try {
      // A 401 can end the sign-in before React unmounts the mission and the local fallback can
      // finish in that gap. Check both scopes before showing feedback or saving the result.
      await applyInMissionScope(session.answerExplain(answer, locale, checker), isCurrent, ({ feedback, hint }) => {
        if (feedback.outcome === "accepted") setBanner({ tone: "good", text: locale === "sw" ? "Maelezo mazuri!" : "Great explanation!" });
        else if (feedback.outcome === "hint" && hint) setBanner({ tone: "try", text: `💡 ${t(hint.text, locale)}` });
        else setBanner({ tone: "info", text: locale === "sw" ? "Tujaribu swali hili." : "Let's try this question instead." });
        setAnswer("");
        showWholeMap();
        flush();
      });
    } finally {
      if (isCurrent()) setBusy(false);
    }
  };

  if (state.phase === "done") {
    return (
      <section className="panel">
        {play.kind === "review" ? (
          <h2>{locale === "sw" ? "Umemaliza marudio! 👏" : "Review done! 👏"}</h2>
        ) : (
          <h2>{locale === "sw" ? "Kazi imekamilika! 🎉" : "Mission complete! 🎉"}</h2>
        )}
        {banner && <Feedback key={answers.current} banner={banner} />}
        <MasteryMoment pack={pack} skillIds={mastered} locale={locale} />
        {doneNote && <p className="muted">{doneNote}</p>}
        <button className="primary" onClick={onExit}>{locale === "sw" ? "Rudi kwenye misheni" : "Back to missions"}</button>
      </section>
    );
  }

  return (
    <section className="panel">
      <header className="mission-head">
        <button className="link" onClick={onExit}>← {locale === "sw" ? "Toka" : "Exit"}</button>
        <span className="progress">{state.index + 1} / {state.total}</span>
      </header>
      <h2>{t(state.mission.title, locale)}</h2>
      {state.index === 0 && !banner && <p className="intro">{t(state.mission.intro, locale)}</p>}
      {banner && <Feedback key={answers.current} banner={banner} />}

      {task && <p className="prompt">{t(task.prompt, locale)}</p>}

      {task?.type === "choice" && (
        <div className="choices">
          {task.options.map((o) => (
            <button key={o.id} onClick={() => choose(o.id)}>{t(o.text, locale)}</button>
          ))}
        </div>
      )}

      {task?.type === "locate" && <p className="hint-text">👆 {locale === "sw" ? "Gusa kwenye ramani" : "Tap it on the map"}</p>}

      {task?.type === "explain" && (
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
          <button className="primary" disabled={busy || answer.trim().length === 0} onClick={explain}>
            {busy ? "…" : locale === "sw" ? "Tuma" : "Check my answer"}
          </button>
        </div>
      )}
    </section>
  );
}
