/**
 * What a child's written answer looks like when it has to leave the phone, or our server
 * (docs/briefs/private-answers.md). Less data, not anonymity: a friend's name can still be typed.
 */

/** Put where something was taken out. */
export const REDACTED = "[removed]";
/** An explanation is a few sentences. A longer answer never leaves the phone. */
export const MAX_ANSWER_WORDS = 40;

const WORD = /[\p{L}\p{M}\p{N}]+/gu;
/** Anything with an @ (emails, handles), and web addresses with or without "www". */
const AT = /\S*@\S*/g;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|org|net|ke|edu|info)\b(?:\/\S*)?/giu;
/** Any word with a digit in it, with the signs and spaces that join one number to the next. */
const NUMBERS = /[+(]*[\p{L}\p{N}]*\p{Nd}(?:[\p{L}\p{N}]|[\s().,:/-]+(?=[+(]*\p{Nd}))*/gu;

const fold = (word: string) => word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** Takes out every word of the given names: whole words only, whatever the capitals or accents. */
export function removeNames(text: string, names: readonly string[]): string {
  const parts = new Set<string>();
  for (const name of names) {
    const words = name.match(WORD) ?? [];
    // A lone letter inside a longer name ("Mary A") is an ordinary word far more often than a name.
    for (const word of words) if (words.length === 1 || word.length > 1) parts.add(fold(word));
  }
  return text
    .split(REDACTED) // what is already taken out is not a word of the child's
    .map((piece) => piece.replace(WORD, (word) => (parts.has(fold(word)) ? REDACTED : word)))
    .join(REDACTED)
    .replaceAll(`${REDACTED}-${REDACTED}`, REDACTED);
}

/** The copy of an answer that may leave the phone. Empty when nothing worth reading is left. */
export function privateAnswer(text: string, names: readonly string[]): string {
  const cleaned = removeNames(text.replace(AT, REDACTED).replace(LINK, REDACTED).replace(NUMBERS, REDACTED), names)
    .replace(/\s+/g, " ")
    .trim();
  return hasWords(cleaned) ? cleaned : "";
}

/** Is there anything left to check once the removed parts are set aside? */
export const hasWords = (cleaned: string): boolean => /\p{L}/u.test(cleaned.replaceAll(REDACTED, ""));

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;
