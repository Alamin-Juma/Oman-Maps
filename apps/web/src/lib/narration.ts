/** Plays one recording at a time (docs/briefs/narration.md). Fetched whole, so the offline copy of it works like the real file. */
export type Sound = "loading" | "playing" | "off" | "failed";

let stopCurrent: (() => void) | null = null;

/** Starts a recording and stops any other. Returns what stops this one. */
export function playSound(src: string, tell: (now: Sound) => void): () => void {
  stopCurrent?.();
  const asked = new AbortController();
  const audio = new Audio();
  let url = "";
  const end = (now: Sound) => {
    if (asked.signal.aborted) return;
    asked.abort();
    audio.pause();
    if (url) URL.revokeObjectURL(url);
    if (stopCurrent === stop) stopCurrent = null;
    tell(now);
  };
  const stop = () => end("off");
  stopCurrent = stop;
  audio.onended = stop;
  audio.onerror = () => end("failed");
  tell("loading");
  void (async () => {
    try {
      const response = await fetch(src, { signal: asked.signal });
      if (!response.ok) throw new Error(`${response.status}`);
      const sound = await response.blob();
      if (asked.signal.aborted) return;
      audio.src = url = URL.createObjectURL(sound);
      await audio.play();
      if (!asked.signal.aborted) tell("playing");
    } catch {
      end("failed"); // nothing to do when it was stopped meanwhile
    }
  })();
  return stop;
}

/** Keeps a mission's recordings on the phone for later without a connection, unless the phone is saving data. */
export function keepSounds(sources: readonly string[]): void {
  const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saving || !navigator.serviceWorker?.controller) return;
  for (const src of sources) void fetch(src).catch(() => {}); // the service worker stores it; without a connection there is nothing to do
}
