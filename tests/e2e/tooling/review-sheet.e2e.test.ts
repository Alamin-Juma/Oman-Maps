/** E2E: `npm run review:sheet` gives the teacher a real, printable PDF of the lessons, and refuses a broken pack. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { contentFingerprint, validatePack } from "@dunialab/content";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PACK = join(ROOT, "packages", "content", "packs", "kenya-explorer.json");
const out = mkdtempSync(join(tmpdir(), "dunialab-review-sheet-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));
const run = (file: string, dir: string) =>
  spawnSync(process.execPath, [join(ROOT, "scripts", "review-sheet.mjs"), file], { cwd: ROOT, encoding: "utf8", env: { ...process.env, DUNIALAB_REVIEW_DIR: dir } });

describe("E2E: the teacher's review pack", () => {
  it("writes the page and a PDF of many pages, and prints the content code on both", () => {
    const result = run(PACK, out);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const pack = validatePack(JSON.parse(readFileSync(PACK, "utf8"))).pack!;
    const name = `${pack.id}-${pack.version}`;
    expect(readdirSync(out).sort()).toEqual([`${name}.html`, `${name}.pdf`]);
    expect(readFileSync(join(out, `${name}.html`), "utf8")).toContain(contentFingerprint(pack));
    expect(result.stdout).toContain(contentFingerprint(pack));
    const pdf = readFileSync(join(out, `${name}.pdf`)).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page\b/g)!.length).toBeGreaterThan(5);
  }, 60_000);

  it("refuses a pack that is not valid, and writes nothing", () => {
    const dir = join(out, "refused");
    const broken = join(out, "broken.json");
    writeFileSync(broken, JSON.stringify({ id: "broken" }));
    const result = run(broken, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("not a valid pack");
    expect(readdirSync(dir)).toEqual([]);
  });
});
