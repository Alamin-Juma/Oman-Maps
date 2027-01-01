/**
 * Recorded voices for the lessons (docs/briefs/narration.md). Pure: what is read aloud, which file says which words, and the script
 * for the voice artists. The web build and `scripts/narration.mjs` read the files.
 */
import { DELIVERY_BUDGET } from "./delivery-budget.js";
import { fingerprint } from "./fingerprint.js";
import type { ContentPack, Locale, LocalizedText, Task } from "./schema.js";

const LOCALES: readonly Locale[] = ["en", "sw"];

export interface NarrationLine {
  id: string;
  text: LocalizedText;
  /** The mission it is heard in; null for a place on the map. */
  missionId: string | null;
}

/** The ids of what is read aloud, so that a screen never spells one itself. */
export const lineId = {
  place: (featureId: string) => `place.${featureId}`,
  mission: (missionId: string) => `mission.${missionId}`,
  question: (taskId: string) => `question.${taskId}`,
  after: (taskId: string) => `after.${taskId}`,
  hint: (taskId: string, hintId: string) => `hint.${taskId}.${hintId}`,
};

/** Everything a child has to read to play, in the order of the lessons. */
export function narrationLines(pack: ContentPack): NarrationLine[] {
  const both = (make: (locale: Locale) => string): LocalizedText => ({ en: make("en"), sw: make("sw") });
  const ofTask = (t: Task): Omit<NarrationLine, "missionId">[] => [
    { id: lineId.question(t.id), text: t.prompt },
    ...(t.type === "explain"
      ? [...t.hints.map((h) => ({ id: lineId.hint(t.id, h.id), text: h.text })), ...ofTask(t.followUp)]
      : [{ id: lineId.after(t.id), text: t.explanation }]),
  ];
  return [
    ...pack.features.map((f) => ({ id: lineId.place(f.id), text: both((l) => [`${f.name[l]}.`, ...f.facts.map((x) => x[l])].join(" ")), missionId: null })),
    ...pack.missions.flatMap((m) => [{ id: lineId.mission(m.id), text: m.intro }, ...m.tasks.flatMap(ofTask)].map((l) => ({ ...l, missionId: m.id }))),
  ];
}

export const SOUND_TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" } as const;
export type SoundExtension = keyof typeof SOUND_TYPES;

/** The file name holds a code of the words, so a recording of other words can never be taken for this line. */
export const clipName = (line: NarrationLine, locale: Locale, extension: SoundExtension) => `${line.id}.${locale}.${fingerprint(line.text[locale]).slice(0, 8)}.${extension}`;

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
/** By what is in the file, not by its name. */
const isSound = (b: Uint8Array) =>
  text(b, 0, 3) === "ID3" || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0) || text(b, 4, 8) === "ftyp" || text(b, 0, 4) === "OggS" || (text(b, 0, 4) === "RIFF" && text(b, 8, 12) === "WAVE");
const kB = (bytes: number) => `${Math.round(bytes / 1000)} kB`;

export interface Clips {
  /** `<line id>.<locale>` -> file name. Only what may be played. */
  clips: Record<string, string>;
  /** Lines without a usable recording, in both languages together. */
  missing: number;
  /** One plain sentence for each file that cannot be used, or is too heavy. */
  problems: string[];
}

export function judgeClips(pack: ContentPack, files: readonly { name: string; bytes: Uint8Array }[]): Clips {
  const lines = narrationLines(pack);
  const wanted = new Map(lines.flatMap((l) => LOCALES.map((locale) => [clipName(l, locale, "mp3").replace(/\.mp3$/, ""), { key: `${l.id}.${locale}`, mission: l.missionId && `mission ${l.missionId} (${locale})` }] as const)));
  const known = new Set(lines.flatMap((l) => LOCALES.map((locale) => `${l.id}.${locale}`)));
  const clips: Record<string, string> = {};
  const weight = new Map<string, number>();
  const problems: string[] = [];
  for (const { name, bytes } of files) {
    const refuse = (why: string) => void problems.push(`${name}: ${why}`);
    const dot = name.lastIndexOf(".");
    const line = name.slice(dot + 1) in SOUND_TYPES ? wanted.get(name.slice(0, dot)) : undefined;
    if (!line) refuse(known.has(name.split(".").slice(0, -2).join(".")) ? "the words have changed since this was recorded. Record it again." : "this name is not in the recording script.");
    else if (text(bytes, 0, 12) === "version http") refuse('this was not downloaded. Run "git lfs pull".');
    else if (!isSound(bytes)) refuse("this is not a sound file.");
    else if (bytes.length > DELIVERY_BUDGET.narrationClipBytes) refuse(`too big for families who pay for data: ${kB(bytes.length)}, and the limit is ${kB(DELIVERY_BUDGET.narrationClipBytes)}. Save it as MP3, mono, 32 kbit/s.`);
    else if (clips[line.key]) refuse(`there is already a recording of these words: ${clips[line.key]}.`);
    else {
      clips[line.key] = name;
      if (line.mission) weight.set(line.mission, (weight.get(line.mission) ?? 0) + bytes.length);
    }
  }
  for (const [mission, bytes] of weight) if (bytes > DELIVERY_BUDGET.missionNarrationBytes) problems.push(`${mission}: its recordings are ${kB(bytes)} together, and the limit is ${kB(DELIVERY_BUDGET.missionNarrationBytes)}.`);
  return { clips, missing: wanted.size - Object.keys(clips).length, problems };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The page a voice artist reads from: each line in one language, and the name to save it under. */
export function recordingScriptHtml(pack: ContentPack, { clips }: Clips): string {
  const part = (locale: Locale, title: string) => `<h1 lang="${locale}">${title}</h1><table><thead><tr><th></th><th>Read this</th><th>Save it as</th></tr></thead><tbody>${narrationLines(pack)
    .map((l) => `<tr><td>${clips[`${l.id}.${locale}`] ? "✔" : "☐"}</td><td lang="${locale}">${esc(l.text[locale])}</td><td><code>${esc(clipName(l, locale, "mp3"))}</code></td></tr>`)
    .join("")}</tbody></table>`;
  const approved = pack.review.status === "approved";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Recording script: ${esc(pack.title.en)}</title>
<style>@page{size:A4;margin:14mm}body{font:12pt/1.5 "Segoe UI",system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem;color:#1a1a1a}h1{break-before:page;font-size:18pt}table{width:100%;border-collapse:collapse}
th,td{border:1px solid #bbb;padding:.4rem .6rem;text-align:left;vertical-align:top}tr{break-inside:avoid}code{font-size:8pt;overflow-wrap:anywhere}td:last-child{width:34%}.note{background:#fff4d6;border:1px solid #d9b95b;padding:8px 12px}</style></head><body>
<h2>Recording script: ${esc(pack.title.en)} ${esc(pack.version)}</h2>
${approved ? "" : `<p class="note"><strong>Wait before you record.</strong> A teacher has not approved these words yet. When a sentence changes, its recording must be made again.</p>`}
<ul><li>Read as you would to one ten-year-old child: warm, clear and not too fast.</li><li>A quiet room. Half a second of silence before and after.</li><li>One file for each line, MP3, mono, 32 kbit/s, and at most ${kB(DELIVERY_BUDGET.narrationClipBytes)} (about 35 seconds).</li><li>Copy the file name exactly. It tells the app which words were read.</li></ul>
${part("en", "English")}${part("sw", "Kiswahili")}
</body></html>
`;
}
