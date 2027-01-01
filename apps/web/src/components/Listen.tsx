import { useEffect, useRef, useState } from "react";
import type { Locale } from "@dunialab/content";
import { playSound, type Sound } from "../lib/narration.js";

/** Reads the words beside it aloud. No recording, no button (docs/briefs/narration.md). Give it `key={src}`: new words start fresh. */
export function Listen({ src, locale }: { src: string | undefined; locale: Locale }) {
  const sw = locale === "sw";
  const [now, setNow] = useState<Sound>("off");
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  if (!src) return null;
  const on = now === "loading" || now === "playing";
  return (
    <span className="listen">
      <button type="button" className="chip" onClick={() => (on ? stop.current?.() : (stop.current = playSound(src, setNow)))}>
        {now === "loading" ? (sw ? "Inapakia..." : "Loading...") : on ? (sw ? "⏹ Simamisha" : "⏹ Stop") : sw ? "🔊 Sikiliza" : "🔊 Listen"}
      </button>
      {now === "failed" && <small role="status"> {sw ? "Hakuna sauti kwa sasa. Unaweza kusoma." : "No sound just now. You can read it."}</small>}
    </span>
  );
}
