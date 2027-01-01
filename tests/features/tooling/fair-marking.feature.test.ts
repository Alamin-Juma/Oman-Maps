/** Feature: one command says whether a checker marks as fairly as two teachers do (docs/briefs/fair-marking.md, finding P5). */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "dunialab-marking-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, [join(root, "scripts", "check-marking.mjs"), ...args], { encoding: "utf8", env: { ...process.env, DUNIALAB_MARKING_DIR: dir } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const file = (name: string, text: string) => {
  writeFileSync(join(dir, name), text);
  return join(dir, name);
};
const HEAD = "question,language,answer,teacher1,teacher2,agreed";
/** n answers; the recorded checker and the teachers say what they are told to. */
const rows = (n: number, language: string, marks: string) => Array.from({ length: n }, (_, i) => `m4-t4-explain,${language},answer ${i},${marks}`);

describe("Feature: the fair-marking check", () => {
  it("Given enough answers, a fair checker gets 'go' at each gate that can be tested", () => {
    const marks = file("fair.csv", [`${HEAD},checker`, ...rows(30, "en", "yes,yes,,yes"), ...rows(30, "en", "no,no,,no"), ...rows(20, "sw", "yes,yes,,yes"), ...rows(20, "sw", "no,no,,no")].join("\n"));
    const { code, out } = run(marks);
    expect(code, out).toBe(0);
    expect(out).toMatch(/Agreement with the teachers.*GO/);
    expect(out).toMatch(/Says "understood" when the teachers say not.*0\.0%.*GO/);
    expect(out).toMatch(/Language gap.*GO/);
    expect(out).toMatch(/Unsure.*GO/);
    expect(out).toMatch(/Names the same mix-up.*NOT TESTED/);
    expect(out).toContain("Measured: the results recorded in the file");
  });

  it("a checker that tells children they understood when they did not is stopped, and the answers are listed for the teacher", () => {
    const marks = file("unfair.csv", [`${HEAD},checker`, ...rows(60, "en", "yes,yes,,yes"), ...rows(25, "en", "no,no,,no"), ...rows(5, "en", "no,no,,yes")].join("\n"));
    const { code, out } = run(marks);
    expect(code).toBe(0); // the check ran; the answer is "stop"
    expect(out).toMatch(/Says "understood" when the teachers say not.*16\.7%.*STOP/);
    expect(out).toMatch(/Language gap.*NOT ENOUGH YET/);
    const page = readFileSync(join(dir, "marking-report.html"), "utf8");
    expect(page).toContain("STOP");
    expect(page.match(/The teachers said no/g)).toHaveLength(5);
  });

  it("without recorded results it measures the phone's own checker, and says that this is not evidence about an AI", () => {
    const { out } = run(file("phone.csv", [HEAD, "m4-t4-explain,en,it is very high so it is colder,yes,yes,", "m4-t4-explain,en,<b>I like it</b> a lot,no,no,"].join("\n")));
    expect(out).toContain("Measured: the phone's own checker. This says nothing about an AI.");
    expect(out).toContain("2 answers");
    expect(out).toMatch(/Agreement with the teachers.*NOT ENOUGH YET/);
    expect(out).not.toMatch(/\bGO\b/);
  });

  it("a file with mistakes is not measured: every wrong row is named", () => {
    const { code, out } = run(file("wrong.csv", [HEAD, "m4-t4-explain,en,a,yes,no,", "m9-t9,en,b,yes,yes,", "m4-t4-explain,fr,c,yes,yes,", "m4-t4-explain,en,d,maybe,yes,", "m1-t1-title,en,e,yes,yes,"].join("\n")));
    expect(code).toBe(1);
    for (const line of ["Row 2: the teachers differ", "Row 3: there is no explanation question \"m9-t9\"", "Row 4: the language", "Row 5: teacher1", "Row 6: there is no explanation question"]) expect(out).toContain(line);
    expect(out).not.toContain("Agreement");
  });

  it("a column for names is refused, and a missing file is one plain sentence", () => {
    const named = run(file("named.csv", `name,${HEAD}\nAmani,m4-t4-explain,en,a,yes,yes,`));
    expect(named.code).toBe(1);
    expect(named.out).toContain('Column "name" is not allowed');
    const missing = run(join(dir, "nothing.csv"));
    expect(missing.code).toBe(1);
    expect(missing.out).toContain("There is no file at");
    expect(missing.out).not.toContain("at Object.");
  });

  it("answers are shown as text in the report, never run", () => {
    run(file("phone2.csv", [HEAD, "m4-t4-explain,en,<img src=x> it is high and cooler,no,no,"].join("\n")));
    expect(readFileSync(join(dir, "marking-report.html"), "utf8")).not.toContain("<img");
  });

  it("the made-up example in the guide works, and has the numbers the guide promises", () => {
    const { code, out } = run(join(root, "docs", "manual-tests", "files", "made-up-marks.csv"));
    expect(code, out).toBe(0);
    expect(out).toContain("60 answers");
    expect(out.match(/: GO$/gm)).toHaveLength(4);
    expect(readFileSync(join(dir, "marking-report.html"), "utf8").match(/The teachers said/g)).toHaveLength(5);
  });

  it("the folder for real answers can never be committed", () => {
    expect(spawnSync("git", ["check-ignore", "-q", "marking/answers.csv"], { cwd: root }).status).toBe(0);
  });
});
