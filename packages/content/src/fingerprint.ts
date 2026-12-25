/**
 * A short code for a piece of content: the same content always gives the same code, whatever the order of its
 * keys. It detects changes; it is not a security signature. Pure.
 */

/** JSON with keys in a fixed order, so the same content always gives the same text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    entries.sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function fnv1a(text: string, seed: number): string {
  let hash = seed;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, "0");
}

export function fingerprint(value: unknown): string {
  const text = canonical(value);
  return `${fnv1a(text, 0x811c9dc5)}-${fnv1a(text, 0x01234567)}`;
}
