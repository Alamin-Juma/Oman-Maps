import narration from "virtual:dunialab-narration";
import type { Locale } from "@dunialab/content";

/** Where the recording of a line is, or undefined when nobody has recorded these words (docs/briefs/narration.md). */
export function voice(packId: string, line: string, locale: Locale): string | undefined {
  const file = narration[packId]?.[`${line}.${locale}`];
  return file && `${import.meta.env.BASE_URL}content-assets/${packId}/audio/${encodeURIComponent(file)}`;
}
