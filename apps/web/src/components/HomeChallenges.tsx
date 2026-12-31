import { useState } from "react";
import type { ContentPack, HomeChallenge, Locale } from "@dunialab/content";
import { t } from "../lib/packs.js";

/** Things to do away from the phone (docs/briefs/explorer-challenges.md). "Done" is the child's own word for it. */
export function HomeChallenges({ pack, locale, done, onDone }: { pack: ContentPack; locale: Locale; done: readonly string[]; onDone: (challengeId: string) => void }) {
  const sw = locale === "sw";
  const [openId, setOpenId] = useState<string | null>(null);
  const challenges = pack.challenges ?? [];
  if (challenges.length === 0) return null;
  const open = challenges.find((c) => c.id === openId);
  const title = sw ? "Changamoto za mvumbuzi" : "Explorer challenges";
  return (
    <section className="panel" aria-label={title}>
      {open ? (
        <Challenge key={open.id} challenge={open} locale={locale} onDone={() => onDone(open.id)} onClose={() => setOpenId(null)} />
      ) : (
        <>
          <h2>{title}</h2>
          <p className="muted">{sw ? "Za kufanya nyumbani, mbali na simu." : "To do at home, away from the phone."}</p>
          {challenges.map((c) => (
            <button key={c.id} className="mission" onClick={() => setOpenId(c.id)}>
              <span>{t(c.title, locale)}</span>
              {done.includes(c.id) ? <span className="carry-on">✓ {sw ? "Umefanya" : "Done"}</span> : <span className="muted">{c.minutes} min</span>}
            </button>
          ))}
        </>
      )}
    </section>
  );
}

function Challenge({ challenge: c, locale, onDone, onClose }: { challenge: HomeChallenge; locale: Locale; onDone: () => void; onClose: () => void }) {
  const sw = locale === "sw";
  const [step, setStep] = useState<"do" | "ask" | "answered">("do");
  const [right, setRight] = useState(false);
  return (
    <div className="stack">
      <button className="link" onClick={onClose}>← {sw ? "Rudi" : "Back"}</button>
      <h2>{t(c.title, locale)}</h2>
      {step === "do" && (
        <>
          <h3>{sw ? "Unahitaji" : "You need"}</h3>
          <ul>{c.need.map((n) => <li key={n.en}>{t(n, locale)}</li>)}</ul>
          <p className="banner try"><strong>{sw ? "Kuwa mwangalifu:" : "Take care:"}</strong> <span>{t(c.care, locale)}</span></p>
          <ol className="steps">{c.steps.map((s) => <li key={s.en}>{t(s, locale)}</li>)}</ol>
          <button className="primary" onClick={() => setStep("ask")}>{sw ? "Nimefanya!" : "I did it!"}</button>
        </>
      )}
      {step === "ask" && (
        <>
          <p className="prompt">{t(c.question.prompt, locale)}</p>
          <div className="choices">
            {c.question.options.map((o) => (
              <button key={o.id} onClick={() => { setRight(c.question.correctOptionIds.includes(o.id)); setStep("answered"); onDone(); }}>{t(o.text, locale)}</button>
            ))}
          </div>
        </>
      )}
      {step === "answered" && (
        <>
          <p className={`banner ${right ? "good" : "info"}`} role="status">{t(c.question.explanation, locale)}</p>
          <p>{sw ? "Hongera kwa kufanya! Mwonyeshe mtu wa nyumbani." : "Well done for doing it! Show someone at home."}</p>
        </>
      )}
    </div>
  );
}
