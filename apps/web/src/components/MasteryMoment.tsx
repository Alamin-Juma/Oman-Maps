import type { ContentPack, Locale } from "@dunialab/content";
import { t } from "../lib/packs.js";
import { SkillBadge } from "./SkillBadge.js";

/** The biggest moment in the app: skills this child has just mastered, on the finished screen. */
export function MasteryMoment({ pack, skillIds, locale }: { pack: ContentPack; skillIds: readonly string[]; locale: Locale }) {
  const skills = pack.skills.filter((s) => skillIds.includes(s.id));
  if (skills.length === 0) return null;
  const title = locale === "sw" ? "Umebobea!" : "Mastered!";
  return (
    <section className="mastery" aria-label={title}>
      <h3>{title}</h3>
      {skills.map((s) => (
        <p key={s.id}><SkillBadge status="mastered" earned /> <strong>{t(s.parentLabel, locale)}</strong></p>
      ))}
    </section>
  );
}
