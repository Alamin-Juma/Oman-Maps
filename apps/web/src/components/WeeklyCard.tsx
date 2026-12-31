import { useState } from "react";
import type { Locale } from "@dunialab/content";
import type { Report } from "../lib/api.js";
import { cardGroups, cardText, cardWords, weekText } from "../lib/weekly-card.js";

/** The week in the parent's words, with one thing to do together (docs/briefs/weekly-card.md). */
export function WeeklyCard({ report, locale, waiting }: { report: Report; locale: Locale; waiting: number }) {
  const sw = locale === "sw";
  const w = cardWords(locale);
  const [shared, setShared] = useState<"copied" | "by-hand" | null>(null);
  const text = cardText(report, locale);
  const share = async () => {
    setShared(null);
    try {
      if (navigator.share) return await navigator.share({ text });
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // the parent changed their mind
    }
    try {
      await navigator.clipboard.writeText(text);
      setShared("copied");
    } catch {
      setShared("by-hand");
    }
  };
  return (
    <section className="report" aria-label={sw ? "Ripoti ya wiki" : "Weekly report"}>
      <h4>{report.profile.nickname}: {weekText(report, locale)}</h4>
      {waiting > 0 && (
        <p className="banner try" role="status">
          {sw ? `Majibu ${waiting} kwenye simu hii bado hayajahesabiwa. Bonyeza Sawazisha, kisha Ripoti ya wiki.` : `${waiting} answer${waiting === 1 ? "" : "s"} on this phone ${waiting === 1 ? "is" : "are"} not counted yet. Press Sync now, then Weekly report.`}
        </p>
      )}
      {report.activeDays === 0 ? <p>{w.nothing}</p> : (
        <p className="muted">{sw ? "Siku za kujifunza" : "Active days"}: {report.activeDays}</p>
      )}
      {cardGroups(report, locale).map((g) => (
        <div key={g.title}>
          <h5>{g.title}</h5>
          <ul>{g.skills.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      ))}
      {report.activity && (
        <div className="together">
          <h5>{w.together}</h5>
          <p>{report.activity.text}</p>
        </div>
      )}
      <p className="muted">{w.practice}</p>
      <button onClick={() => void share()}>{sw ? "Shiriki" : "Share"}</button>
      {shared === "copied" && <p className="banner info" role="status">{sw ? "Maandishi yamenakiliwa. Yabandike kwenye WhatsApp au SMS." : "The text is copied. Paste it into WhatsApp or an SMS."}</p>}
      {shared === "by-hand" && (
        <label className="field"><span>{sw ? "Nakili maandishi haya:" : "Copy this text:"}</span><textarea readOnly rows={8} value={text} /></label>
      )}
    </section>
  );
}
