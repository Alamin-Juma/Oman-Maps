import { sentenceParts, type Locale, type SentenceTask } from "@dunialab/content";
import { t } from "../lib/packs.js";

interface Props {
  sentence: SentenceTask;
  /** In the order to show them. */
  tiles: SentenceTask["tiles"];
  /** The tile in each blank; null while it is empty. */
  placed: readonly (string | null)[];
  onPlace: (placed: (string | null)[]) => void;
  locale: Locale;
}

/** Word tiles for the blanks of a sentence: tap one to use it, tap it in the sentence to take it back. */
export function SentenceBuilder({ sentence, tiles, placed, onPlace, locale }: Props) {
  const sw = locale === "sw";
  const put = (gap: number, tile: string | null) => onPlace(placed.map((p, i) => (i === gap ? tile : p)));
  const next = placed.indexOf(null);
  return (
    <div className="sentence-builder">
      <p className="sentence">
        {sentenceParts(sentence.frame[locale]).map((part, i) => {
          if ("text" in part) return <span key={i}>{part.text}</span>;
          const tile = sentence.tiles.find((x) => x.id === placed[part.gap]);
          return tile ? (
            <button key={i} type="button" className="blank filled" aria-label={sw ? `Ondoa: ${t(tile.text, locale)}` : `Take back: ${t(tile.text, locale)}`} onClick={() => put(part.gap, null)}>{t(tile.text, locale)}</button>
          ) : (
            <span key={i} className={part.gap === next ? "blank next" : "blank"} role="img" aria-label={sw ? "nafasi tupu" : "empty space"} />
          );
        })}
      </p>
      <div className="word-bank tiles">
        {tiles.map((tile) => (
          <button key={tile.id} type="button" className="tile" disabled={next < 0 || placed.includes(tile.id)} onClick={() => put(next, tile.id)}>{t(tile.text, locale)}</button>
        ))}
      </div>
    </div>
  );
}
