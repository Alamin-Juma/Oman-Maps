import { useState } from "react";
import type { Locale } from "@dunialab/content";
import type { ClassTable } from "../lib/api.js";
import { TeachAgain } from "./TeachAgain.js";

/** After this many days the last answer is old: more likely a phone that was not online than a child who stopped. */
const OLD_AFTER_DAYS = 14;

/** "4 January". Plain calendar days, so formatted in UTC. */
export const dayText = (day: string, locale: Locale) => new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale === "sw" ? "sw-KE" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** All a teacher sees: words, never a mark, listed by nickname (docs/briefs/teacher-classes.md). */
export function ClassTableView({ table, locale, today, onRemove }: { table: ClassTable; locale: Locale; today: string; onRemove: (memberId: string) => void }) {
  const sw = locale === "sw";
  /** The child whose removal is being confirmed. */
  const [removing, setRemoving] = useState<string | null>(null);
  const { children, skills } = table;
  if (children.length === 0) return <p className="muted">{sw ? "Bado hakuna watoto. Wape wazazi msimbo wa darasa." : "No children yet. Give the class code to the parents."}</p>;
  const words = sw ? { "not-started": "Bado", practising: "Anafanya mazoezi", mastered: "Ameelewa" } : { "not-started": "Not started", practising: "Practising", mastered: "Mastered" };
  const old = (day: string) => Date.parse(today) - Date.parse(day) > OLD_AFTER_DAYS * 24 * 60 * 60_000;
  const shared = (name: string) => children.filter((c) => c.nickname.toLowerCase() === name.toLowerCase()).length > 1;
  return (
    <>
      <TeachAgain table={table} locale={locale} />
      <div className="table-wrap" tabIndex={0} role="region" aria-label={sw ? "Jedwali la darasa" : "Class table"}>
        <table className="class-table">
          <thead>
            <tr>
              <th scope="col">{sw ? "Mtoto" : "Child"}</th>
              {skills.map((s) => <th key={s.id} scope="col">{s.label}</th>)}
              <th scope="col">{sw ? "Jibu la mwisho" : "Last answer"}</th>
              <th scope="col"><span className="sr-only">{sw ? "Ondoa" : "Remove"}</span></th>
            </tr>
          </thead>
          <tbody>
            {children.map((c) => (
              <tr key={c.memberId}>
                <th scope="row">
                  {c.nickname}
                  {shared(c.nickname) && <small className="muted"> {sw ? "alijiunga" : "joined"} {dayText(c.joinedOn, locale)}</small>}
                </th>
                {skills.map((s) => {
                  const status = c.skills[s.id] ?? "not-started";
                  return <td key={s.id}><span className={`status ${status}`}>{words[status]}</span></td>;
                })}
                <td>
                  {c.latestAnswerOn === null ? (sw ? "Bado hakuna kilichofika" : "Nothing received yet") : dayText(c.latestAnswerOn, locale)}
                  {c.latestAnswerOn !== null && old(c.latestAnswerOn) && <small className="muted">{sw ? " Huenda simu haijapata mtandao." : " The phone may not have been online."}</small>}
                </td>
                <td>
                  {removing === c.memberId ? (
                    <span className="row">
                      <button className="danger" onClick={() => onRemove(c.memberId)}>{sw ? `Ndiyo, ondoa ${c.nickname}` : `Yes, remove ${c.nickname}`}</button>
                      <button onClick={() => setRemoving(null)}>{sw ? "Hapana" : "No"}</button>
                    </span>
                  ) : (
                    <button className="link" onClick={() => setRemoving(c.memberId)}>{sw ? "Ondoa" : "Remove"}<span className="sr-only"> {c.nickname}</span></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{sw ? "Walioelewa" : "Mastered by"}</th>
              {skills.map((s) => <td key={s.id}>{sw ? `${s.mastered} kati ya ${children.length}` : `${s.mastered} of ${children.length}`}</td>)}
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted">{sw ? "Haya ni mazoezi ndani ya programu, si mtihani wa shule." : "This is practice in the app, not a school assessment."}</p>
    </>
  );
}
