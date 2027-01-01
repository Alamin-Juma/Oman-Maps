/**
 * Does a checker mark as fairly as two teachers do? (docs/briefs/fair-marking.md, findings register P5)
 * Pure: reads the teachers' spreadsheet and measures the gates of the product definition.
 * `scripts/check-marking.mjs` does the reading and writing of files.
 */
export type MarkLanguage = "en" | "sw" | "mixed";
export interface Mark {
  /** As the spreadsheet counts: the headings are row 1. */
  row: number;
  question: string;
  language: MarkLanguage;
  answer: string;
  /** Did the child understand? */
  teacher1: boolean;
  teacher2: boolean;
  agreed: boolean;
  /** What the checker said; undefined until it has been asked. */
  checker: boolean | "unsure" | undefined;
}

const REQUIRED = ["question", "language", "answer", "teacher1", "teacher2", "agreed"];
const OPTIONAL = ["checker"];
const YES = new Set(["yes", "y", "ndiyo", "1"]);
const NO = new Set(["no", "n", "hapana", "0"]);
const LANGUAGES = new Set(["en", "sw", "mixed"]);

/** Comma, semicolon or tab, whichever the heading row uses; quotes may hold all of them and new lines. */
function cells(text: string): string[][] {
  const separator = [",", ";", "\t"].map((s) => ({ s, n: text.split(/\r?\n/, 1)[0]!.split(s).length })).sort((a, b) => b.n - a.n)[0]!.s;
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const row = rows.at(-1)!;
    const add = (s: string) => (row[row.length - 1] += s);
    if (quoted) {
      if (c !== '"') add(c);
      else if (text[i + 1] === '"') add(text[++i]!);
      else quoted = false;
    } else if (c === '"' && row.at(-1) === "") quoted = true;
    else if (c === separator) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") add(c);
  }
  return rows;
}

/** Nothing may be measured while there are problems. Each one names the row to look at. */
export function readMarks(csv: string, questions: ReadonlySet<string>): { marks: Mark[]; problems: string[] } {
  const [head = [], ...rows] = cells(csv.replace(/^\uFEFF/, ""));
  const names = head.map((h) => h.trim().toLowerCase());
  const problems = [
    ...REQUIRED.filter((c) => !names.includes(c)).map((c) => `Column "${c}" is missing.`),
    ...names.filter((n) => !REQUIRED.includes(n) && !OPTIONAL.includes(n)).map((n) => `Column "${n}" is not allowed. This file has no place for names or anything else about a child.`),
  ];
  if (problems.length > 0) return { marks: [], problems: head.join("").trim() ? problems : ["The file is empty."] };

  const marks: Mark[] = [];
  rows.forEach((row, i) => {
    if (row.every((c) => !c.trim())) return;
    const at = (name: string) => (row[names.indexOf(name)] ?? "").trim();
    const wrong = (what: string) => void problems.push(`Row ${i + 2}: ${what}`);
    const before = problems.length;
    const yesNo = (name: string) => {
      const word = at(name).toLowerCase();
      if (!YES.has(word) && !NO.has(word)) wrong(`${name} must be yes or no, not "${at(name)}".`);
      return YES.has(word);
    };
    if (row.length > names.length) wrong("there are more cells than headings. Put answers with commas inside quotes.");
    if (!questions.has(at("question"))) wrong(`there is no explanation question "${at("question")}".`);
    const language = at("language").toLowerCase();
    if (!LANGUAGES.has(language)) wrong(`the language must be en, sw or mixed, not "${at("language")}".`);
    if (!at("answer")) wrong("the answer is empty.");
    const [teacher1, teacher2] = [yesNo("teacher1"), yesNo("teacher2")];
    let agreed = teacher1;
    if (at("agreed")) agreed = yesNo("agreed");
    else if (teacher1 !== teacher2 && problems.length === before) wrong('the teachers differ. Talk about it and write yes or no under "agreed".');
    const checker = !at("checker") ? undefined : at("checker").toLowerCase() === "unsure" ? "unsure" : yesNo("checker");
    if (problems.length === before) marks.push({ row: i + 2, question: at("question"), language: language as MarkLanguage, answer: at("answer"), teacher1, teacher2, agreed, checker });
  });
  const answered = marks.filter((m) => m.checker !== undefined).length;
  if (answered > 0 && answered < marks.length) problems.push('Some rows have a result under "checker" and some do not. Fill in all of them or none.');
  if (marks.length === 0 && problems.length === 0) problems.push("There are no answers in the file.");
  return { marks, problems };
}

/** Agreement beyond luck (Cohen). Null when it cannot be measured: everybody always said the same. */
export function kappa(pairs: readonly (readonly [boolean, boolean])[]): number | null {
  const n = pairs.length;
  const share = (is: (p: readonly [boolean, boolean]) => boolean) => pairs.filter(is).length / n;
  const [a, b] = [share((p) => p[0]), share((p) => p[1])];
  const luck = a * b + (1 - a) * (1 - b);
  return n === 0 || luck === 1 ? null : (share((p) => p[0] === p[1]) - luck) / (1 - luck);
}

export type Verdict = "go" | "fix" | "stop" | "not-enough" | "not-measurable" | "not-tested";
export interface Gate {
  id: "agreement" | "false-understood" | "language-gap" | "mix-up" | "unsure";
  label: string;
  verdict: Verdict;
  /** 0 to 1, when it was measured. */
  value: number | null;
  detail: string;
}

/** Fewer than these say nothing (product definition: at least 50 for each question). */
export const ENOUGH = { answers: 50, notUnderstood: 20, perLanguage: 20 } as const;
/** So that 5 of 100 is 5%, not 5.000000001%. It never turns a real miss into a pass. */
const EPSILON = 1e-9;
const atLeast = (value: number, go: number, fix: number): Verdict => (value >= go - EPSILON ? "go" : value >= fix - EPSILON ? "fix" : "stop");
const atMost = (value: number, go: number, fix: number): Verdict => (value <= go + EPSILON ? "go" : value <= fix + EPSILON ? "fix" : "stop");
export const percent = (x: number) => `${(x * 100).toFixed(1)}%`;

/** The five gates of the product definition, in its order. Every mark must have a checker result. */
export function markingGates(marks: readonly Mark[]): Gate[] {
  const sure = marks.filter((m): m is Mark & { checker: boolean } => typeof m.checker === "boolean");
  const gate = (id: Gate["id"], label: string, missing: string | null, measure: () => Pick<Gate, "verdict" | "value" | "detail">): Gate => ({
    id,
    label,
    ...(missing ? { verdict: "not-enough", value: null, detail: missing } : measure()),
  });
  const need = (have: number, enough: number, what: string) => (have < enough ? `${have} of at least ${enough} ${what}` : null);

  const not = sure.filter((m) => !m.agreed);
  const english = sure.filter((m) => m.language === "en");
  const other = sure.filter((m) => m.language !== "en");
  const right = (list: readonly (Mark & { checker: boolean })[]) => list.filter((m) => m.checker === m.agreed).length / list.length;

  return [
    gate("agreement", "Agreement with the teachers", need(sure.length, ENOUGH.answers, "answers"), () => {
      const teachers = kappa(marks.map((m) => [m.teacher1, m.teacher2]));
      const checker = kappa(sure.map((m) => [m.checker, m.agreed]));
      if (teachers === null || teachers <= EPSILON || checker === null) return { verdict: "not-measurable", value: null, detail: "the marks are all the same, or the teachers agree no more than by luck" };
      const share = checker / teachers;
      return { verdict: atLeast(share, 0.9, 0.75), value: share, detail: `${percent(share)} of the teachers' own agreement (checker ${checker.toFixed(2)}, teachers ${teachers.toFixed(2)})` };
    }),
    gate("false-understood", 'Says "understood" when the teachers say not', need(not.length, ENOUGH.notUnderstood, "answers the teachers marked no"), () => {
      const share = not.filter((m) => m.checker).length / not.length;
      return { verdict: atMost(share, 0.05, 0.1), value: share, detail: `${percent(share)} of ${not.length} answers` };
    }),
    gate("language-gap", "Language gap", need(Math.min(english.length, other.length), ENOUGH.perLanguage, "answers in English and as many in Kiswahili or mixed"), () => {
      const gap = Math.abs(right(english) - right(other));
      return { verdict: atMost(gap, 0.05, 0.1), value: gap, detail: `right on ${percent(right(english))} in English and ${percent(right(other))} in Kiswahili or mixed` };
    }),
    { id: "mix-up", label: "Names the same mix-up", verdict: "not-tested", value: null, detail: "the checker does not name mix-ups yet" },
    gate("unsure", "Unsure", need(marks.length, ENOUGH.answers, "answers"), () => {
      const share = (marks.length - sure.length) / marks.length;
      return { verdict: atMost(share, 0.2, 0.35), value: share, detail: `${percent(share)} of ${marks.length} answers` };
    }),
  ];
}

export const VERDICT_TEXT: Record<Verdict, string> = { go: "GO", fix: "FIX AND RETEST", stop: "STOP", "not-enough": "NOT ENOUGH YET", "not-measurable": "CANNOT BE MEASURED", "not-tested": "NOT TESTED" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The report a founder and a teacher read: the gates, each question, and every answer marked differently. */
export function markingReportHtml(title: string, measured: string, marks: readonly Mark[]): string {
  const gates = (list: readonly Mark[]) => `<table><thead><tr><th>Gate</th><th>Result</th><th></th></tr></thead><tbody>${markingGates(list).map((g) => `<tr class="${g.verdict}"><th>${esc(g.label)}</th><td>${VERDICT_TEXT[g.verdict]}</td><td>${esc(g.detail)}</td></tr>`).join("")}</tbody></table>`;
  const questions = [...new Set(marks.map((m) => m.question))];
  const wrong = (list: readonly Mark[]) => {
    const rows = list.filter((m) => m.checker !== "unsure" && m.checker !== m.agreed);
    if (rows.length === 0) return "<p>Every answer it decided was marked as the teachers did.</p>";
    return `<table><thead><tr><th>Row</th><th>Answer</th><th></th></tr></thead><tbody>${rows.map((m) => `<tr><td>${m.row}</td><td>${esc(m.answer)}</td><td>${m.agreed ? "The teachers said yes, the checker said no" : "The teachers said no, the checker said yes"}</td></tr>`).join("")}</tbody></table>`;
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Fair marking: ${esc(title)}</title>
<style>body{font:16px/1.5 "Segoe UI",system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}table{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem}th,td{border:1px solid #bbb;padding:.4rem .6rem;text-align:left;vertical-align:top}
.go td:nth-child(2){background:#e2f4e8}.fix td:nth-child(2){background:#fff4d6}.stop td:nth-child(2){background:#fde2e0}</style></head><body>
<h1>Fair marking: ${esc(title)}</h1><p><strong>${esc(measured)}</strong></p><p>${marks.length} answers. The limits were agreed before the pilot (product definition). "Not enough yet" is not a pass.</p>
<h2>All questions together</h2>${gates(marks)}
${questions.map((q) => { const list = marks.filter((m) => m.question === q); return `<h2>${esc(q)} <small>${list.length} answers</small></h2>${questions.length > 1 ? gates(list) : ""}<h3>Marked differently from the teachers</h3>${wrong(list)}`; }).join("")}
</body></html>
`;
}
