/** What the parent's weekly card says (docs/briefs/weekly-card.md). Pure. */
import type { Locale } from "@dunialab/content";
import type { Report } from "./api.js";

/** "4 to 10 January", or "29 January to 4 February". Plain calendar dates, so formatted in UTC. */
export function weekText(report: Pick<Report, "fromDay" | "toDay">, locale: Locale): string {
  const [from, to] = [report.fromDay, report.toDay].map((d) => new Date(`${d}T00:00:00Z`)) as [Date, Date];
  const month = (d: Date) => d.toLocaleDateString(locale === "sw" ? "sw-KE" : "en-GB", { month: "long", timeZone: "UTC" });
  const start = from.getUTCMonth() === to.getUTCMonth() ? `${from.getUTCDate()}` : `${from.getUTCDate()} ${month(from)}`;
  return `${start} ${locale === "sw" ? "hadi" : "to"} ${to.getUTCDate()} ${month(to)}`;
}

export const cardWords = (locale: Locale) =>
  locale === "sw"
    ? { mastered: "Ameelewa wiki hii", help: "Msaada wako utafaa hapa", practising: "Bado anafanya mazoezi", nothing: "Hakuna misheni wiki hii. Wiki mpya ni mwanzo mpya.", together: "Fanyeni hili pamoja (dakika 3)", practice: "Haya ni mazoezi ndani ya programu, si mtihani wa shule." }
    : { mastered: "Mastered this week", help: "Could use your help", practising: "Still practising", nothing: "No missions this week. A new week is a new start.", together: "Do this together (3 minutes)", practice: "This is practice in the app, not a school assessment." };

/** The week's skills under the heading each belongs to; empty groups are left out. */
export function cardGroups(report: Report, locale: Locale): { title: string; skills: string[] }[] {
  const w = cardWords(locale);
  const names = (wanted: (l: Report["lines"][number]) => boolean) => report.lines.filter(wanted).map((l) => l.label);
  return [
    { title: w.mastered, skills: names((l) => l.masteredThisWeek) },
    { title: w.help, skills: names((l) => l.needsSupport) },
    { title: w.practising, skills: names((l) => l.status === "practising" && l.attemptsThisWeek > 0 && !l.needsSupport) },
  ].filter((g) => g.skills.length > 0);
}

/** For WhatsApp or SMS. No child's name: a message can be forwarded. */
export function cardText(report: Report, locale: Locale): string {
  const w = cardWords(locale);
  return [
    `DuniaLab, ${weekText(report, locale)}`,
    ...(report.activeDays === 0 ? [w.nothing] : cardGroups(report, locale).map((g) => `${g.title}: ${g.skills.join("; ")}`)),
    ...(report.activity ? [`${w.together}: ${report.activity.text}`] : []),
    w.practice,
  ].join("\n\n");
}
