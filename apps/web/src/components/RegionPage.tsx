/** Everything there is to read about one region, and how its numbers compare with another's (docs/briefs/region-atlas.md, map-games.md). */
import { useState, type Ref } from "react";
import { allFigures, figureValue, rankOf, type AtlasRegion, type Locale, type LocalizedText, type RegionAtlas } from "@dunialab/content";

/** A figure as a child reads it: no more digits than it deserves. */
export function figureText(atlas: RegionAtlas, figureId: string, value: number): string {
  const worked = atlas.ratios?.some((r) => r.id === figureId) && value >= 10;
  return value.toLocaleString("en", { maximumFractionDigits: worked ? 0 : 1 });
}

interface Props {
  atlas: RegionAtlas;
  region: AtlasRegion;
  /** All regions, by name. */
  byName: readonly AtlasRegion[];
  neighbours: readonly string[];
  locale: Locale;
  heading: Ref<HTMLHeadingElement>;
  onSelect(id: string): void;
}

export function RegionPage({ atlas, region, byName, neighbours, locale, heading, onSelect }: Props) {
  const sw = locale === "sw";
  const t = (text: LocalizedText) => text[locale];
  const [otherId, setOtherId] = useState("");
  const other = byName.find((r) => r.id === otherId && r.id !== region.id);
  const figures = allFigures(atlas);
  return (
    <article className="atlas-card" aria-label={t(region.name)}>
      <h2 ref={heading}>{t(region.name)}</h2>
      <p className="muted">{t(atlas.unit).replace(/^./, (c) => c.toUpperCase())} {sw ? "namba" : "number"} {region.number} · {t(atlas.townLabel)}: {t(region.town.name)}</p>
      {region.about.map((a, i) => <p key={i} className="atlas-lead">{t(a)}</p>)}
      {figures.length > 0 && <>
        <dl className="atlas-figures">{figures.map((f) => {
          const most = Math.max(...atlas.regions.map((r) => figureValue(atlas, f.id, r.id)));
          return <div key={f.id}>
            <dt>{t(f.label)}</dt>
            {[region, ...(other ? [other] : [])].map((r) => {
              const value = figureValue(atlas, f.id, r.id);
              const place = rankOf(atlas, f.id, r.id);
              return <dd key={r.id} className={r === other ? "other" : undefined}>
                {other && <span>{t(r.name)}: </span>}<strong>{figureText(atlas, f.id, value)} {f.unit[locale]}</strong>
                <span className="atlas-bar" aria-hidden="true"><span style={{ width: `${(value / most) * 100}%` }} /></span>
                <small>{sw ? `Nafasi ya ${place} kati ya ${atlas.regions.length}, kuanzia zaidi` : `Place ${place} of ${atlas.regions.length}, from the most`}</small>
              </dd>;
            })}
          </div>;
        })}</dl>
        <label className="field">{sw ? "Linganisha na" : "Compare with"}
          <select value={other?.id ?? ""} onChange={(e) => setOtherId(e.target.value)}>
            <option value="">{sw ? "Hakuna" : "Nothing"}</option>
            {byName.filter((r) => r.id !== region.id).map((r) => <option key={r.id} value={r.id}>{t(r.name)}</option>)}
          </select>
        </label>
      </>}
      {atlas.topics?.map((topic) => <section key={topic.id} className="atlas-topic">
        <h3>{topic.icon && <span aria-hidden="true">{topic.icon} </span>}{t(topic.title)}</h3>
        {region.topics![topic.id]!.map((words, i) => <p key={i}>{t(words)}</p>)}
      </section>)}
      <p className="muted">{sw ? "Majirani zake:" : "Its neighbours:"}</p>
      <div className="row">{neighbours.map((n) => <button key={n} className="chip" onClick={() => onSelect(n)}>{t(byName.find((r) => r.id === n)!.name)}</button>)}</div>
    </article>
  );
}
