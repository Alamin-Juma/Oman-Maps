import { useEffect, useRef } from "react";
import type { Locale } from "@dunialab/content";

/** Suggests a rest between questions. Never a lock, a countdown or a reproach (docs/briefs/break-and-resume.md). */
export function BreakCard({ locale, onRest, onContinue }: { locale: Locale; onRest: () => void; onContinue: () => void }) {
  const sw = locale === "sw";
  const title = sw ? "Wakati wa kupumzika!" : "Time for a rest!";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []); // so a screen reader or keyboard is where the news is
  return (
    <section className="panel break-card" aria-label={title}>
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      <p>{sw ? "Umefanya kazi nzuri. Nyoosha mwili, pumzisha macho na unywe maji." : "You have worked hard. Stretch, rest your eyes and drink some water."}</p>
      <div className="row">
        <button className="primary" onClick={onRest}>{sw ? "Pumzika" : "Take a break"}</button>
        <button onClick={onContinue}>{sw ? "Endelea kucheza" : "Keep playing"}</button>
      </div>
    </section>
  );
}
