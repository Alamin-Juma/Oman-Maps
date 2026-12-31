import type { Locale } from "@dunialab/content";
import { PICTURES, PICTURES_TO_CHOOSE } from "../lib/pictures.js";

/** The twelve pictures; the third choice completes the set, and tapping a chosen one takes it back. */
export function PicturePad({ chosen, onChange, locale, disabled = false }: { chosen: readonly string[]; onChange: (pictures: string[]) => void; locale: Locale; disabled?: boolean }) {
  return (
    <div className="picture-pad">
      {PICTURES.map((p) => {
        const on = chosen.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            className={on ? "picture on" : "picture"}
            aria-label={locale === "sw" ? p.sw : p.id}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => {
              if (on) onChange(chosen.filter((c) => c !== p.id));
              else if (chosen.length < PICTURES_TO_CHOOSE) onChange([...chosen, p.id]);
            }}
          >
            {p.emoji}
          </button>
        );
      })}
    </div>
  );
}
