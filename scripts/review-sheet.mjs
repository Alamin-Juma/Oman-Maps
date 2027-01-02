#!/usr/bin/env node
/**
 * Make the paper review pack for a teacher: node scripts/review-sheet.mjs [pack.json | atlas.json ...]   (npm run review:sheet)
 * Writes review-packs/<id>-<version>.html and, where a browser is installed, the same as a PDF.
 * The files are generated and not committed: run it again after changing a pack.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { atlasReviewHtml, contentFingerprint, reviewSheetHtml, validateAtlas, validatePack } from "@dunialab/content";

const root = fileURLToPath(new URL("..", import.meta.url));
const contentDirs = ["packs", "atlases"].map((d) => join(root, "packages", "content", d));
const outDir = process.env.DUNIALAB_REVIEW_DIR ?? join(root, "review-packs");
const args = process.argv.slice(2);
const files = args.length ? args : contentDirs.flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => join(dir, f)));

/** What the teacher reads, or null when the file is not valid. */
function sheet(file) {
  const json = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(json.regions)) {
    const { ok, pack } = validatePack(json);
    return ok ? { name: `${pack.id}-${pack.version}`, html: reviewSheetHtml(pack), code: contentFingerprint(pack) } : null;
  }
  const { ok, atlas } = validateAtlas(json, JSON.parse(readFileSync(join(dirname(file), "shapes", basename(file)), "utf8")));
  return ok ? { name: `${atlas.id}-${atlas.version}`, html: atlasReviewHtml(atlas), code: contentFingerprint(atlas) } : null;
}

mkdirSync(outDir, { recursive: true });
const pages = [];
for (const file of files) {
  const made = sheet(file);
  if (!made) {
    console.error(`FAIL ${file}: not a valid pack. Run "npm run validate:content" for the reasons.`);
    process.exit(1);
  }
  const page = join(outDir, `${made.name}.html`);
  writeFileSync(page, made.html);
  console.log(`ok   ${page}  (content code ${made.code})`);
  pages.push(page);
}

let browser;
try {
  const { chromium } = await import("playwright");
  browser = await chromium.launch();
} catch {
  console.log("     No PDF: no browser is installed here. Open the page and print it to PDF instead.");
}
if (browser) {
  try {
    for (const page of pages) {
      const tab = await browser.newPage();
      await tab.goto(pathToFileURL(page).href);
      const pdf = page.replace(/\.html$/, ".pdf");
      await tab.pdf({ path: pdf, format: "A4", preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="font-size:8px;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>' });
      console.log(`ok   ${pdf}`);
    }
  } finally {
    await browser.close();
  }
}
