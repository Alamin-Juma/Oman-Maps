#!/usr/bin/env node
/**
 * Does a checker mark as fairly as two teachers do? (docs/briefs/fair-marking.md)
 *
 *   npm run marking:check -- marking/answers.csv
 *
 * Measures the results in the file's `checker` column, or, without one, the phone's own checker. Calls no AI and sends
 * nothing. Writes marking/marking-report.html; that folder is never committed, because it holds children's words.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkExplanationLocally, markingGates, markingReportHtml, readMarks, validatePack, VERDICT_TEXT } from "@dunialab/content";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = process.env.DUNIALAB_MARKING_DIR ?? join(root, "marking");
const stop = (...lines) => {
  console.error(lines.join("\n"));
  process.exit(1);
};

if (!process.argv[2]) stop("Say which file: npm run marking:check -- marking/answers.csv");
const file = resolve(process.argv[2]);
if (!existsSync(file)) stop(`There is no file at ${file}`);

const packsDir = join(root, "packages", "content", "packs");
const questions = new Map();
for (const name of readdirSync(packsDir).filter((f) => f.endsWith(".json"))) {
  const { pack } = validatePack(JSON.parse(readFileSync(join(packsDir, name), "utf8")));
  for (const mission of pack?.missions ?? []) for (const task of mission.tasks) if (task.type === "explain") questions.set(task.id, task);
}

const { marks, problems } = readMarks(readFileSync(file, "utf8"), new Set(questions.keys()));
if (problems.length) stop("Nothing was measured. Please correct the file first:", ...problems.map((p) => `  ${p}`));

const recorded = marks.every((m) => m.checker !== undefined);
const ask = (m) => {
  const { outcome } = checkExplanationLocally(questions.get(m.question), m.answer, m.language === "sw" ? "sw" : "en");
  return outcome === "accepted" ? true : outcome === "hint" ? false : "unsure";
};
const checked = recorded ? marks : marks.map((m) => ({ ...m, checker: ask(m) }));
const measured = recorded ? "Measured: the results recorded in the file." : "Measured: the phone's own checker. This says nothing about an AI.";

console.log(`\n${measured}\n${marks.length} answers\n`);
for (const g of markingGates(checked)) console.log(`  ${g.label}: ${g.detail}: ${VERDICT_TEXT[g.verdict]}`);
mkdirSync(outDir, { recursive: true });
const report = join(outDir, "marking-report.html");
writeFileSync(report, markingReportHtml([...new Set(marks.map((m) => m.question))].join(", "), measured, checked));
console.log(`\nEvery answer marked differently from the teachers: ${report}\n`);
