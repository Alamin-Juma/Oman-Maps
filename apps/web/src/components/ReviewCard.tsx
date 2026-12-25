import type { Locale } from "@dunialab/content";

/**
 * Offers the quick review (docs/briefs/spaced-review.md). Shown only when something is due, above the
 * missions, which stay available: a review is offered, never forced. No scores and no "you are late".
 */
export function ReviewCard({ due, locale, onStart }: { due: number; locale: Locale; onStart: () => void }) {
  if (due === 0) return null;
  const sw = locale === "sw";
  const title = sw ? "Marudio ya haraka" : "Quick review";
  return (
    <section className="panel review-card" aria-label={title}>
      <h2>{title}</h2>
      <p>{sw ? (due === 1 ? "Jambo 1 la kukumbuka leo" : `Mambo ${due} ya kukumbuka leo`) : `${due} thing${due === 1 ? "" : "s"} to remember today`}</p>
      <button className="primary" onClick={onStart}>{sw ? "Anza marudio" : "Start review"}</button>
    </section>
  );
}
