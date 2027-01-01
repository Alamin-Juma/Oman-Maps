/** Feature: a teacher sees one thing to teach again, about the class and never about a child (docs/briefs/teach-again.md). */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { reviewSheetHtml, validatePack, type ContentPack } from "@dunialab/content";
import { consentedParentToken, parentToken, startApi, type TestApi } from "../support/api.js";
import { feature, scenario } from "../support/gherkin.js";

const raw = readFileSync(new URL("../../../packages/content/packs/kenya-explorer.json", import.meta.url), "utf8");
const fresh = () => JSON.parse(raw) as ContentPack;
const pack = validatePack(fresh()).pack!;
const PASSWORD = "correct horse battery";
let api: TestApi;
afterEach(async () => api?.close());

/** A class whose children have already joined. */
async function classOf(names: string[]) {
  api = await startApi({ now: () => Date.UTC(2027, 0, 11, 6) });
  const [teacher, parent] = [await parentToken(api, "teacher@example.com"), await consentedParentToken(api)];
  const cls = (await api.call("POST", "/v1/classes", { schoolName: "Mwangaza Primary", className: "5 Blue", grade: 5 }, teacher)).body;
  const ids: string[] = [];
  for (const nickname of names) {
    const id = (await api.call("POST", "/v1/profiles", { nickname, grade: 5, picturePin: ["lion", "mango", "drum"] }, parent)).body.id;
    expect((await api.call("POST", "/v1/class-codes/join", { code: cls.code, profileId: id, password: PASSWORD }, parent)).status).toBe(200);
    ids.push(id);
  }
  const answer = async (child: number, taskId: string, correct: boolean, day = "2027-01-09") => {
    const task = pack.missions.flatMap((m) => m.tasks).find((t) => t.id === taskId)!;
    const event = { eventId: randomUUID(), profileId: ids[child], skillId: task.skillId, taskId, kind: task.type, correct, occurredAt: `${day}T05:00:00.000Z`, context: "mission" };
    expect((await api.call("POST", "/v1/sync", { profileId: ids[child], packId: pack.id, events: [event] }, parent)).status).toBe(200);
  };
  const look = async (locale = "en") => (await api.call("GET", `/v1/classes/${cls.id}/table?packId=${pack.id}&locale=${locale}`, undefined, teacher)).body;
  return { answer, look };
}
const warmUpFor = (taskId: string) => pack.warmUps!.find((w) => w.taskIds.includes(taskId))!;

feature("A teacher sees what to teach again", () => {
  scenario("the mix-up most of the class shares comes with a warm-up, without numbers or names", async ({ given, then, and }) => {
    const c = await classOf(["Amani", "Baraka", "Zuri", "Juma"]);
    await given("three of four cannot explain why it is cold on the mountain, and two of four miss a compass question", async () => {
      for (const child of [0, 1, 2, 3]) {
        await c.answer(child, "m4-t4-explain", child === 3);
        await c.answer(child, "m2-t1-mt-kenya", child > 1);
      }
    });
    const warmUp = warmUpFor("m4-t4-explain");
    await then("the mountain is the one to teach again", async () => {
      const { teachAgain } = await c.look();
      expect(teachAgain).toEqual({
        kind: "warm-up", share: "half-or-more", minutes: warmUp.minutes, mixUp: warmUp.mixUp.en, listenFor: warmUp.listenFor.en,
        skill: pack.skills.find((s) => s.id === warmUp.skillId)!.parentLabel.en, steps: warmUp.steps.map((s) => s.en),
      });
      expect(JSON.stringify(teachAgain)).not.toMatch(/Amani|Baraka|Zuri|Juma|taskId/);
    });
    await and("it is in Kiswahili for a teacher who reads Kiswahili", async () => expect((await c.look("sw")).teachAgain.mixUp).toBe(warmUp.mixUp.sw));
  });

  scenario("nothing is said about two children, and one child alone is never pointed at", async ({ given, then, and, when }) => {
    const c = await classOf(["Amani", "Baraka", "Zuri"]);
    await given("two children who are both wrong", async () => { for (const child of [0, 1]) await c.answer(child, "m4-t4-explain", false); });
    await then("there are not enough answers", async () => expect((await c.look()).teachAgain).toEqual({ kind: "too-few", needed: 3 }));
    await when("the third child is right and one of the two practises again", async () => {
      await c.answer(2, "m4-t4-explain", true);
      expect((await c.look()).teachAgain.kind).toBe("warm-up"); // two of three: the check below can fail
      await c.answer(0, "m4-t4-explain", true, "2027-01-10");
    });
    await then("one child in three is left, so nothing is suggested", async () => expect((await c.look()).teachAgain).toEqual({ kind: "nothing" }));
    await and("an older wrong answer that arrives late changes nothing", async () => {
      await c.answer(0, "m4-t4-explain", false, "2027-01-08");
      expect((await c.look()).teachAgain).toEqual({ kind: "nothing" });
    });
  });

  scenario("what is going well is said too", async ({ given, then }) => {
    const c = await classOf(["Amani", "Baraka", "Zuri"]);
    await given("two of three have mastered the parts of a map", async () => {
      expect((await c.look()).goingWell).toBeNull();
      for (const child of [0, 1]) {
        await c.answer(child, "m1-t4-explain", true, "2027-01-08");
        await c.answer(child, "m1-t1-title", true, "2027-01-09");
      }
    });
    await then("the teacher reads it", async () => expect((await c.look()).goingWell).toBe(pack.skills.find((s) => s.id === "map.elements")!.parentLabel.en));
  });
});

describe("Feature: warm-ups are written in the content pack", () => {
  const all = pack.missions.flatMap((m) => m.tasks);
  it("every question has one, short enough for the start of a lesson, and the teacher checks each word", () => {
    for (const task of all) expect(pack.warmUps!.filter((w) => w.taskIds.includes(task.id)), task.id).toHaveLength(1);
    for (const w of pack.warmUps!) expect(w.minutes).toBeLessThanOrEqual(10);
    const sheet = reviewSheetHtml(pack).replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    for (const w of pack.warmUps!) for (const text of [w.mixUp, w.listenFor, ...w.steps]) { expect(sheet).toContain(text.en); expect(sheet).toContain(text.sw); }
  });
  it.each<[string, (w: NonNullable<ContentPack["warmUps"]>) => void, RegExp]>([
    ["an unknown skill", (w) => (w[0]!.skillId = "map.nothing"), /unknown skill "map.nothing"/],
    ["an unknown question", (w) => w[0]!.taskIds.push("m9-t9"), /unknown question "m9-t9"/],
    ["a question about another skill", (w) => w[0]!.taskIds.push("m4-t4-explain"), /"m4-t4-explain" is about another skill/],
    ["one question with two warm-ups", (w) => w[1]!.taskIds.push(w[0]!.taskIds[0]!), /duplicate id/],
  ])("refuses %s", (_, change, message) => {
    const p = fresh();
    change(p.warmUps!);
    expect(validatePack(p).issues.map((i) => i.message).join("; ")).toMatch(message);
  });
  it("a pack may have none", () => {
    const p = fresh();
    delete p.warmUps;
    expect(validatePack(p).ok).toBe(true);
  });
});
