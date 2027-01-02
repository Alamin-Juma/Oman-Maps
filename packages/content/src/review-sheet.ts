/**
 * The paper review pack for a teacher: every word of a content pack that a child or parent reads, or the
 * answer checker looks for, in English and Kiswahili, with room to mark corrections. Pure: returns a printable HTML page.
 * `scripts/review-sheet.mjs` writes it to a file.
 */
import { cluesOf, type RegionAtlas } from "./atlas.js";
import { fingerprint } from "./fingerprint.js";
import type { ChoiceTask, ContentPack, ExplainTask, Feature, LocalizedText, SentenceTask, Task } from "./schema.js";

/**
 * Identifies exactly what a teacher checked. Any change to the lessons changes it; recording the approval does
 * not. It detects accidental edits; it is not a security signature.
 */
export function contentFingerprint(pack: ContentPack | RegionAtlas): string {
  const { review: _review, ...content } = pack;
  return fingerprint(content);
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const row = (label: string, text: LocalizedText, cls = "") =>
  `<tr${cls ? ` class="${cls}"` : ""}><th>${label}</th><td>${esc(text.en)}</td><td lang="sw">${esc(text.sw)}</td></tr>`;
const table = (rows: string) => `<table><thead><tr><th></th><th>English</th><th>Kiswahili</th></tr></thead><tbody>${rows}</tbody></table>`;
const verdict = `<p class="verdict">☐ Good &nbsp; ☐ Change: <span class="line"></span></p>`;

function choiceRows(task: ChoiceTask): string {
  const options = task.options.map((o, i) => {
    const right = task.correctOptionIds.includes(o.id);
    const letter = String.fromCharCode(65 + i);
    return row(right ? `${letter} ✔ right` : letter, o.text, right ? "option right" : "option");
  });
  return row("Question", task.prompt) + options.join("") + row("Shown after", task.explanation);
}

/** The sentence, then every tile and where it is right. */
function sentenceTable({ frame, tiles, gaps }: SentenceTask): string {
  const rows = tiles.map((tile) => {
    const fits = gaps.flatMap((g, i) => (g.correctTileIds.includes(tile.id) ? [i + 1] : []));
    return row(fits.length > 0 ? `✔ right in {${fits.join("} or {")}}` : "wrong", tile.text, fits.length > 0 ? "right" : "");
  });
  return `<p>A child who does not want to type completes this sentence with word tiles. {1} and {2} are the blanks:</p>
${table(row("Sentence", frame) + rows.join(""))}`;
}

function explainBlocks(task: ExplainTask): string {
  const words = (list: readonly string[]) => list.map(esc).join(" · ");
  const lists = task.rubric.criteria.map((c, i) =>
    `<tr><th>Idea ${i + 1}: words we look for</th><td>${words(c.evidence.en)}</td><td lang="sw">${words(c.evidence.sw)}</td></tr>`).join("");
  const bank = task.wordBank ? `<tr><th>Words offered to help</th><td>${words(task.wordBank.en)}</td><td lang="sw">${words(task.wordBank.sw)}</td></tr>` : "";
  const hints = task.hints.map((h) => row(`Hint for idea ${task.rubric.criteria.findIndex((c) => c.id === h.criterionId) + 1}`, h.text)).join("");
  return `${table(row("Question", task.prompt) + bank + row("A good answer", task.exemplar))}
${task.sentence ? sentenceTable(task.sentence) : ""}
<p>An answer is accepted when it has at least <strong>${task.rubric.minCriteria}</strong> of these ideas:</p>
<ol>${task.rubric.criteria.map((c) => `<li>${esc(c.description)}</li>`).join("")}</ol>
${table(lists + hints)}
<p>If the child is still stuck, the app asks this instead:</p>
${table(choiceRows(task.followUp))}
<p class="ask">Please write two answers a real Grade 5 child might give, one good and one not good enough:</p>
<p class="blank"></p><p class="blank"></p>`;
}

function taskBlock(task: Task, number: string, features: ReadonlyMap<string, Feature>): string {
  const kind = { choice: "Choose an answer", locate: "Tap the place on the map", explain: "Explain in your own words" }[task.type];
  let body: string;
  if (task.type === "explain") body = explainBlocks(task);
  else if (task.type === "choice") body = table(choiceRows(task));
  else {
    const place = features.get(task.featureId);
    body = table(row("Question", task.prompt) + (place ? row("Right place", place.name) : "") + row("Shown after", task.explanation));
  }
  return `<section class="task"><h3>Question ${number} <small>${kind}</small></h3>${body}${verdict}</section>`;
}

/** @returns a complete HTML page, ready to print on A4. */
const STYLE = `@page{size:A4;margin:14mm}
body{font:11pt/1.45 "Segoe UI",system-ui,sans-serif;color:#1a1a1a;max-width:190mm;margin:0 auto;padding:8px}
h1{font-size:20pt;margin:0 0 4px}h2{font-size:15pt;margin:28px 0 8px;border-bottom:2px solid #1f7a4d;padding-bottom:4px}h3{font-size:12pt;margin:12px 0 6px}
h2,h3{break-after:avoid}h2.mission{break-before:page}small{font-weight:400;color:#555}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:4px 0 8px}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
thead th{background:#eef4ef}th:first-child{width:22%;font-weight:600;font-size:9.5pt}tr{break-inside:avoid}
.right th,.right td{background:#e2f4e8;font-weight:600}
.task{margin:0 0 14px}.verdict{margin:6px 0 0;display:flex;align-items:flex-end;gap:4px;break-before:avoid}.line{flex:1;border-bottom:1px solid #444;height:1.5em}
.blank{border-bottom:1px solid #444;height:1.9em;margin:0}.ask{font-weight:600;margin-bottom:0}
.note{background:#fff4d6;border:1px solid #d9b95b;padding:8px 12px}.sign{break-inside:avoid}.sign td{height:2.6em}
`;

const decision = (code: string) => `<h2 class="mission">Your decision</h2>
<p>☐ Approved as it is &nbsp; ☐ Approved once my changes are made &nbsp; ☐ Not ready: please talk to me first</p>
<p class="ask">Anything missing, or anything else we should know?</p><p class="blank"></p><p class="blank"></p><p class="blank"></p>
<table class="sign"><tbody><tr><th>Name</th><td></td></tr><tr><th>Subject and grades taught</th><td></td></tr><tr><th>Date</th><td></td></tr><tr><th>Signature</th><td></td></tr></tbody></table>
<p>This decision is for content code <strong>${code}</strong> only. If the lessons change, the code changes and the changed parts are checked again.</p>`;

export function reviewSheetHtml(pack: ContentPack): string {
  const features = new Map(pack.features.map((f) => [f.id, f]));
  const approved = pack.review.status === "approved";
  const code = contentFingerprint(pack);
  const strands = pack.subStrands.map((s) => `<h3>${esc(s.code)} ${esc(s.title.en)} <small lang="sw">${esc(s.title.sw)}</small></h3>
${pack.skills.filter((k) => k.subStrandId === s.id).map((k) => `<section class="task"><p><strong>Learning outcome:</strong> ${esc(k.outcome)}</p>${table(row("What parents read", k.parentLabel) + (k.homeActivity ? row("To do together at home", k.homeActivity) : ""))}${verdict}</section>`).join("")}`).join("");
  const places = pack.features.map((f) => `<section class="task"><h3>${esc(f.name.en)}</h3>${table(row("Name", f.name) + f.facts.map((x, i) => row(`Fact ${i + 1}`, x)).join("")
+ (f.stops ?? []).map((s, n) => row(`Question on the way ${n + 1}`, s.question) + s.options.map((o, i) => row(i === s.correct ? "✔ right" : "", o, i === s.correct ? "option right" : "option")).join("") + row("Shown after", s.answer)).join(""))}${verdict}</section>`).join("");
  const missions = pack.missions.map((m, i) => `<h2 class="mission">Mission ${i + 1}: ${esc(m.title.en)}</h2>
<section class="task">${table(row("Title", m.title) + row("Introduction", m.intro))}<p>About ${m.minutes} minutes.</p>${verdict}</section>
${m.tasks.map((task, j) => taskBlock(task, `${i + 1}.${j + 1}`, features)).join("")}`).join("");

  const challenges = (pack.challenges ?? []).map((c) => `<section class="task"><h3>${esc(c.title.en)}</h3>
${table(row("Title", c.title) + c.need.map((x) => row("You need", x)).join("") + row("Take care", c.care) + c.steps.map((x, i) => row(`Step ${i + 1}`, x)).join(""))}
<p>About ${c.minutes} minutes. Is it safe and possible in every home? When the child says "I did it!", the app asks:</p>${table(choiceRows(c.question))}${verdict}</section>`).join("");

  const numbers = new Map(pack.missions.flatMap((m, i) => m.tasks.map((task, j) => [task.id, `${i + 1}.${j + 1}`] as const)));
  const warmUps = (pack.warmUps ?? []).map((w) => `<section class="task"><p>Shown to a teacher when several children miss question ${w.taskIds.map((id) => numbers.get(id)).join(", ")}. About ${w.minutes} minutes.</p>
${table(row("Likely mix-up", w.mixUp) + w.steps.map((x, i) => row(`Step ${i + 1}`, x)).join("") + row("Listen for", w.listenFor))}${verdict}</section>`).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Teacher review: ${esc(pack.title.en)}</title>
<style>
${STYLE}</style></head><body>
<h1>${esc(pack.title.en)}: teacher review</h1>
<p>Grade ${pack.grade} · ${esc(pack.subject)} · Strand ${esc(pack.strand.code)}: ${esc(pack.strand.title.en)} (<span lang="sw">${esc(pack.strand.title.sw)}</span>; <span lang="sw">${esc(pack.title.sw)}</span>)</p>
<p>Version ${esc(pack.version)} · Content code <strong>${code}</strong></p>
${approved ? "" : `<p class="note"><strong>These lessons are not yet approved for children.</strong> Nothing here is used with children until a teacher has checked and signed it.</p>`}
<h2>What we are asking you</h2>
<p>This is every word of the lessons: what children and parents read, and what the answer checker looks for. The app shows the answers to each question in a different order every time. Please read it as you would a pupil's textbook, and write on it freely. For each part, tick <strong>Good</strong>, or tick <strong>Change</strong> and write what it should say. Please look for:</p>
<ol><li><strong>Facts:</strong> is anything wrong, out of date or misleading?</li>
<li><strong>Curriculum:</strong> does it match the Grade ${pack.grade} curriculum design and what you teach?</li>
<li><strong>Level:</strong> would your pupils understand the words? Is any question too easy, too hard or unfair?</li>
<li><strong>Kiswahili:</strong> is it natural, and what a child would say in class?</li>
<li><strong>Care:</strong> could anything hurt, exclude or worry a child?</li></ol>
<h2>What children should learn</h2>${strands}
<h2>Places on the map</h2>${places}
${missions}
${challenges ? `<h2 class="mission">To do at home</h2>${challenges}` : ""}
${warmUps ? `<h2 class="mission">Warm-ups for teachers</h2><p>Is this the mistake your pupils really make? Would you do this in class?</p>${warmUps}` : ""}
${decision(code)}
</body></html>
`;
}

/** The same for a map of a country's regions: every word a child reads when a region is tapped. */
export function atlasReviewHtml(atlas: RegionAtlas): string {
  const { review } = atlas;
  const code = contentFingerprint(atlas);
  const regions = [...atlas.regions].sort((a, b) => a.number - b.number).map((r) => { const clues = new Set(cluesOf(atlas, r.id)); return `<section class="task"><h3>${r.number}. ${esc(r.name.en)}</h3>
${table(row("Name", r.name) + row(esc(atlas.townLabel.en), r.town.name) + r.about.map((x) => row("About", x)).join("")
+ (atlas.topics ?? []).flatMap((topic) => (r.topics?.[topic.id] ?? []).map((x) => row(esc(topic.title.en) + (topic.clue && clues.has(x) ? " (clue)" : ""), x))).join("")
+ (atlas.figures ?? []).map((f) => { const n = r.figures?.[f.id]; const value = n === undefined ? "" : n.toLocaleString("en"); return row(esc(f.label.en), { en: `${value} ${f.unit.en}`.trim(), sw: `${value} ${f.unit.sw}`.trim() }); }).join(""))}${verdict}</section>`; }).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Teacher review: ${esc(atlas.title.en)}</title>
<style>
${STYLE}</style></head><body>
<h1>${esc(atlas.title.en)}: teacher review</h1>
<p>${atlas.regions.length} places to tap on the map · Version ${esc(atlas.version)} · Content code <strong>${code}</strong></p>
${review.status === "approved" ? "" : `<p class="note"><strong>These words are not yet approved for children.</strong></p>`}
${review.notes ? `<p><strong>Please look closely at:</strong> ${esc(review.notes)}</p>` : ""}
<p>For each place, tick <strong>Good</strong>, or tick <strong>Change</strong> and write what it should say. Is each fact true today? Would your pupils understand it? Is the Kiswahili natural?</p>
${(atlas.figures ?? []).map((f) => `<p>${esc(f.label.en)}: ${esc(f.source.name)}, ${esc(f.source.url)}</p>`).join("")}
<h2>${esc(atlas.title.en)} <small lang="sw">${esc(atlas.title.sw)}</small></h2>${regions}
${decision(code)}
</body></html>
`;
}
