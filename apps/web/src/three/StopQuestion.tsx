/** A question on the way down a river (docs/briefs/map-games.md). Practice: the answer is kept nowhere. Give it `key={stop.id}`. */
import { useEffect, useRef, useState } from "react";
import type { JourneyStop, Locale } from "@dunialab/content";

export function StopQuestion({ stop, count, locale, onGo }: { stop: JourneyStop; count: string; locale: Locale; onGo(): void }) {
  const sw = locale === "sw";
  const [picked, setPicked] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // On a phone the child is looking at the water, above this.
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest" }); }, [picked]);
  return (
    <div className="viewer3d-question" ref={box}>
      <p className="muted">{count}</p>
      <p><strong>{stop.question[locale]}</strong></p>
      <div className="viewer3d-options">{stop.options.map((o, i) => (
        <button key={i} disabled={picked !== null} className={picked !== null && i === stop.correct ? "right" : picked === i ? "picked" : undefined} onClick={() => setPicked(i)}>
          {picked !== null && i === stop.correct ? "✓ " : ""}{o[locale]}</button>
      ))}</div>
      <div role="status">{picked !== null && <div className={picked === stop.correct ? "banner good" : "banner try"}><div>
        <strong>{picked === stop.correct ? (sw ? "Ndiyo!" : "Yes!") : (sw ? "Sivyo." : "Not quite.")}</strong> {stop.answer[locale]}</div></div>}</div>
      {picked !== null && <button className="primary" onClick={onGo}>{sw ? "Endelea" : "Go on"}</button>}
    </div>
  );
}
