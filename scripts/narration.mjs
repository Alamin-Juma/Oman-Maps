#!/usr/bin/env node
/**
 * The voices of the lessons (docs/briefs/narration.md):   npm run narration
 *
 * Writes the script for the voice artists to review-packs/, and checks the files in recordings/<pack id>/. Fails when a file there
 * cannot be used; lines that are not recorded yet are counted, not an error.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { judgeClips, narrationLines, recordingScriptHtml, validatePack } from "@dunialab/content";

const root = fileURLToPath(new URL("..", import.meta.url));
const packsDir = process.env.DUNIALAB_PACKS_DIR ?? join(root, "packages", "content", "packs");
const recordings = process.env.DUNIALAB_RECORDINGS_DIR ?? join(root, "recordings");
const outDir = process.env.DUNIALAB_REVIEW_DIR ?? join(root, "review-packs");

const filesIn = (dir) => {
  try {
    return readdirSync(dir).filter((f) => !f.startsWith(".")).map((name) => ({ name, bytes: readFileSync(join(dir, name)) }));
  } catch (e) {
    if (e.code === "ENOENT") return []; // nothing recorded yet
    throw e;
  }
};

mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(packsDir).filter((f) => f.endsWith(".json")).sort()) {
  const { ok, pack } = validatePack(JSON.parse(readFileSync(join(packsDir, name), "utf8")));
  if (!ok) {
    console.error(`FAIL ${name}: not a valid pack. Run "npm run validate:content" for the reasons.`);
    process.exit(1);
  }
  const result = judgeClips(pack, filesIn(join(recordings, pack.id)));
  const page = join(outDir, `${pack.id}-${pack.version}-recording-script.html`);
  writeFileSync(page, recordingScriptHtml(pack, result));
  const all = narrationLines(pack).length * 2;
  console.log(`${pack.id}: ${all - result.missing} of ${all} recorded\n  Script for the voice artists: ${page}\n  Recordings go in: ${join(recordings, pack.id)}`);
  for (const problem of result.problems) console.error(`  ${problem}`);
  if (result.problems.length) process.exitCode = 1;
}
