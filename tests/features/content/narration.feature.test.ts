/** Feature: recorded voices read the lessons, and always the words on the screen (docs/briefs/narration.md, finding P3). */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it } from "vitest";
import { clipName, DELIVERY_BUDGET, judgeClips, narrationLines, validatePack, type ContentPack } from "@dunialab/content";
import { wav } from "../support/wav.js";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const pack = validatePack(JSON.parse(readFileSync(join(root, "packages/content/packs/kenya-explorer.json"), "utf8"))).pack!;
const lines = narrationLines(pack);
const line = (id: string) => lines.find((l) => l.id === id)!;
const file = (id: string, locale: "en" | "sw", bytes = wav(0.2), from = lines) => ({ name: clipName(from.find((l) => l.id === id)!, locale, "wav"), bytes });

describe("Feature: what is recorded", () => {
  it("everything a child must read to play: places, introductions, questions, hints and what is said after an answer", () => {
    for (const f of pack.features) for (const fact of f.facts) expect(line(`place.${f.id}`).text.sw).toContain(fact.sw);
    for (const m of pack.missions) {
      expect(line(`mission.${m.id}`).text).toEqual(m.intro);
      for (const t of m.tasks) {
        expect(line(`question.${t.id}`).text).toEqual(t.prompt);
        if (t.type !== "explain") expect(line(`after.${t.id}`).text).toEqual(t.explanation);
        else {
          expect(line(`question.${t.followUp.id}`).text).toEqual(t.followUp.prompt);
          for (const h of t.hints) expect(line(`hint.${t.id}.${h.id}`).text).toEqual(h.text);
        }
      }
    }
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });
});

describe("Feature: a child hears the words on the screen, or nothing", () => {
  it("a recording is used for its own words and language only", () => {
    const { clips, missing } = judgeClips(pack, [file("place.mount-kenya", "sw")]);
    expect(Object.keys(clips)).toEqual(["place.mount-kenya.sw"]);
    expect(missing).toBe(lines.length * 2 - 1);
  });
  it("when a teacher changes one sentence, its old recording is no longer used, and the others still are", () => {
    const files = [file("question.m1-t1-title", "en"), file("question.m1-t2-key", "en")];
    const edited = structuredClone(pack) as ContentPack;
    edited.missions[0]!.tasks[0]!.prompt.en = "Which part of a map says what it is about?";
    const { clips, problems } = judgeClips(edited, files);
    expect(Object.keys(clips)).toEqual(["question.m1-t2-key.en"]);
    expect(problems).toEqual([`${files[0]!.name}: the words have changed since this was recorded. Record it again.`]);
  });
  it("a strange name, a file that is not sound, one that was not downloaded, and one that is too big are not used", () => {
    const big = new Uint8Array(DELIVERY_BUDGET.narrationClipBytes + 1);
    big.set(wav(0.1).slice(0, 44));
    const { clips, problems } = judgeClips(pack, [
      { name: "mount kenya final 2.wav", bytes: wav(0.1) },
      file("place.nairobi", "en", new TextEncoder().encode("hello")),
      file("place.mombasa", "en", new TextEncoder().encode("version https://git-lfs.github.com/spec/v1\n")),
      file("place.kisumu", "en", big),
    ]);
    expect(clips).toEqual({});
    expect(problems.map((p) => p.split(": ")[1])).toEqual([
      "this name is not in the recording script.",
      "this is not a sound file.",
      'this was not downloaded. Run "git lfs pull".',
      "too big for families who pay for data: 150 kB, and the limit is 150 kB. Save it as MP3, mono, 32 kbit/s.",
    ].map((p) => p.split(": ")[0]));
  });
});

describe("Feature: one command for the voice artists", () => {
  const dir = mkdtempSync(join(tmpdir(), "dunialab-voices-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const run = () => {
    const r = spawnSync(process.execPath, [join(root, "scripts", "narration.mjs")], { encoding: "utf8", env: { ...process.env, DUNIALAB_RECORDINGS_DIR: join(dir, "recordings"), DUNIALAB_REVIEW_DIR: join(dir, "out") } });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  it("writes a script with every line and its file name, and counts what is missing", () => {
    const { code, out } = run();
    expect(code, out).toBe(0);
    expect(out).toContain(`0 of ${lines.length * 2} recorded`);
    const page = readFileSync(join(dir, "out", readdirSync(join(dir, "out"))[0]!), "utf8").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    for (const l of lines) for (const locale of ["en", "sw"] as const) {
      expect(page).toContain(l.text[locale]);
      expect(page).toContain(clipName(l, locale, "mp3"));
    }
  });
  it("ticks what is recorded, and fails when a file cannot be used", () => {
    const folder = join(dir, "recordings", pack.id);
    mkdirSync(folder, { recursive: true });
    const good = file("place.mount-kenya", "en");
    writeFileSync(join(folder, good.name), good.bytes);
    expect(run()).toMatchObject({ code: 0, out: expect.stringContaining(`1 of ${lines.length * 2} recorded`) });
    writeFileSync(join(folder, "old.mp3"), "x");
    expect(run()).toMatchObject({ code: 1, out: expect.stringContaining("old.mp3: this name is not in the recording script.") });
  });
});

describe("Feature: the Listen button", () => {
  it("is there only when there is a recording, and says so in the child's language", async () => {
    const path = new URL("../../../apps/web/src/components/Listen.tsx", import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, "");
    const { Listen } = (await import(path)) as { Listen: FunctionComponent<Record<string, unknown>> };
    const html = (props: object) => renderToStaticMarkup(createElement(Listen, { locale: "en", ...props }));
    expect(html({ src: "a.mp3" })).toMatch(/<button[^>]*>.*Listen/);
    expect(html({ src: "a.mp3", locale: "sw" })).toContain("Sikiliza");
    expect(html({ src: undefined })).toBe("");
  });
});
