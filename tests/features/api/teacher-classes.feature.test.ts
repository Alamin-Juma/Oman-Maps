/** Feature: a teacher's class, joined only by a parent's decision (docs/briefs/teacher-classes.md; decision D7). */
import { randomUUID } from "node:crypto";
import { afterEach, expect } from "vitest";
import { createApp, DEFAULT_RATE_LIMITS, InMemoryStore, loadConfig } from "@dunialab/api";
import { consentedParentToken, parentToken, startApi, TEST_RATE_LIMITS, type TestApi } from "../support/api.js";
import { feature, scenario } from "../support/gherkin.js";

const PACK = "ke.g5.sst.kenya-explorer";
const PASSWORD = "correct horse battery";
const DAY = 24 * 60 * 60_000;
let api: TestApi;
afterEach(async () => api?.close());

type Class = { id: string; schoolName: string; className: string; grade: number; code: string | null; codeExpiresAt: string | null; children: number };
type Table = { class: Class; skills: { id: string; label: string; mastered: number }[]; children: { memberId: string; nickname: string; joinedOn: string; latestAnswerOn: string | null; skills: Record<string, string> }[] };

async function school(limits = TEST_RATE_LIMITS) {
  let now = Date.UTC(2027, 0, 11, 6);
  const store = new InMemoryStore();
  api = await startApi({ rateLimits: limits, now: () => now, store });
  const who = { teacher: await parentToken(api, "teacher@example.com"), parent: await parentToken(api, "parent@example.com") };
  await api.call("POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, who.parent);
  /** Sign-ins end after 30 days unused, so a scenario that waits for months signs in again. */
  const signInAgain = async () => {
    for (const name of ["teacher", "parent"] as const) who[name] = (await api.call("POST", "/v1/auth/login", { email: `${name}@example.com`, password: PASSWORD })).body.token;
  };
  const post = (path: string, body: unknown, token: string) => api.call("POST", path, body, token);
  const makeClass = async (className = "Grade 5 Blue") => (await post("/v1/classes", { schoolName: "Mwangaza Primary", className, grade: 5 }, who.teacher)).body as Class;
  const addChild = async (nickname: string, token = who.parent) => (await post("/v1/profiles", { nickname, grade: 5, picturePin: ["lion", "mango", "drum"] }, token)).body.id as string;
  const join = (code: string, profileId: string, token = who.parent, password = PASSWORD) => post("/v1/class-codes/join", { code, profileId, password }, token);
  const look = (code: string, token = who.parent) => post("/v1/class-codes/look", { code }, token);
  const table = (id: string, token = who.teacher) => api.call<Table>("GET", `/v1/classes/${id}/table?packId=${PACK}`, undefined, token);
  const mine = async (token = who.parent) => (await api.call("GET", "/v1/class-memberships", undefined, token)).body.memberships as { id: string; profileId: string; schoolName: string; className: string; joinedOn: string }[];
  const learn = (profileId: string, days: string[], skillId = "map.elements", taskIds = ["m1-t1-title", "m1-t2-key"]) =>
    post("/v1/sync", { profileId, packId: PACK, events: days.map((d, i) => ({ eventId: randomUUID(), profileId, skillId, taskId: taskIds[i % taskIds.length], kind: "choice", correct: true, occurredAt: `${d}T05:00:00.000Z`, context: "mission" })) }, who.parent);
  return {
    get teacher() { return who.teacher; },
    get parent() { return who.parent; },
    store, signInAgain, post, makeClass, addChild, join, look, table, mine, learn, wait: (ms: number) => (now += ms),
  };
}

feature("A parent decides whether a child joins a class", () => {
  scenario("the parent sees the school and class first, and then the teacher sees the nickname and skills only", async ({ given, when, then, and }) => {
    const s = await school();
    const cls = await s.makeClass();
    const amani = await s.addChild("Amani");
    await given("the parent types the code as people do", async () => {
      expect(cls.code).toMatch(/^[2-9BCDFGHJKMNPQRSTVWXZ]{4}-[2-9BCDFGHJKMNPQRSTVWXZ]{4}$/);
      const seen = await s.look(` ${cls.code!.toLowerCase().replace("-", " ")} `);
      expect([seen.status, seen.body]).toEqual([200, { schoolName: "Mwangaza Primary", className: "Grade 5 Blue", grade: 5 }]);
      expect((await s.table(cls.id)).body.children).toEqual([]); // looking is not joining
    });
    await when("the parent joins with their password, twice", async () => {
      expect((await s.join(cls.code!, amani)).status).toBe(200);
      expect((await s.join(cls.code!, amani)).status).toBe(200);
      await s.learn(amani, ["2027-01-09", "2027-01-10"]);
    });
    await then("the teacher has one row: a nickname, a status for each skill, and two days", async () => {
      const { body } = await s.table(cls.id);
      expect(body.children).toHaveLength(1);
      const [row] = body.children;
      expect(Object.keys(row!).sort()).toEqual(["joinedOn", "latestAnswerOn", "memberId", "nickname", "skills"]);
      expect(row).toMatchObject({ nickname: "Amani", joinedOn: "2027-01-11", latestAnswerOn: "2027-01-10" });
      expect(Object.keys(row!.skills)).toEqual(body.skills.map((k) => k.id));
      expect(new Set(Object.values(row!.skills))).toEqual(new Set([row!.skills["map.elements"], "not-started"]));
      expect(row!.skills["map.elements"]).not.toBe("not-started");
      expect(JSON.stringify(body)).not.toMatch(new RegExp(`${amani}|example\\.com|taskId|correct`));
    });
    await and("the parent sees where the child is shown", async () => {
      expect(await s.mine()).toEqual([{ id: expect.any(String), profileId: amani, schoolName: "Mwangaza Primary", className: "Grade 5 Blue", joinedOn: "2027-01-11" }]);
    });
  });

  scenario("joining needs the password, the parent's own child, and agreement to the data promise", async ({ then, and }) => {
    const s = await school();
    const { code, id } = await s.makeClass();
    const amani = await s.addChild("Amani");
    const stranger = await consentedParentToken(api);
    await then("a wrong password joins nothing", async () => expect((await s.join(code!, amani, s.parent, "not the password")).status).toBe(403));
    await and("another parent cannot add this child", async () => expect((await s.join(code!, amani, stranger)).status).toBe(404));
    await and("a parent who has not agreed to the current promise is asked for that first, and not told their password is wrong", async () => {
      const token = await parentToken(api, "not-agreed@example.com");
      const owner = (await s.store.findParentByEmail("not-agreed@example.com"))!.id;
      const child = await s.store.createProfile(owner, { nickname: "Zuri", grade: 5, pinHash: "-" });
      expect((await s.join(code!, child.id, token)).status).toBe(412);
    });
    await and("nobody is in the class", async () => expect((await s.table(id)).body.children).toEqual([]));
  });

  scenario("a new, stopped or old code: every bad code gets the same answer, and children stay", async ({ then, and }) => {
    const s = await school();
    const cls = await s.makeClass();
    const amani = await s.addChild("Amani");
    await s.join(cls.code!, amani);
    const nonsense = await s.look("ZZZZ-ZZZZ");
    expect(nonsense.status).toBe(404);
    const refused = async (code: string) => expect(await s.look(code)).toEqual(nonsense);
    const second = (await s.post(`/v1/classes/${cls.id}/code`, {}, s.teacher)).body as Class;
    await then("a new code replaces the old one", async () => {
      expect(second.code).not.toBe(cls.code);
      await refused(cls.code!);
      expect((await s.look(second.code!)).status).toBe(200);
    });
    await and("it stops working after 14 days, and the teacher is told there is no code", async () => {
      s.wait(14 * DAY + 1);
      await refused(second.code!);
      expect((await s.join(second.code!, amani)).status).toBe(404);
      const [listed] = (await api.call("GET", "/v1/classes", undefined, s.teacher)).body.classes as Class[];
      expect(listed).toMatchObject({ code: null, codeExpiresAt: null, children: 1 });
    });
    await and("the teacher can stop a code at once", async () => {
      const third = (await s.post(`/v1/classes/${cls.id}/code`, {}, s.teacher)).body as Class;
      expect((await s.look(third.code!)).status).toBe(200);
      expect((await s.post(`/v1/classes/${cls.id}/code/stop`, {}, s.teacher)).body.code).toBeNull();
      await refused(third.code!);
      expect((await s.table(cls.id)).body.children).toHaveLength(1);
    });
  });

  scenario("codes cannot be guessed", async ({ when, then, and }) => {
    const s = await school({ ...TEST_RATE_LIMITS, classCodeTriesPerParent: DEFAULT_RATE_LIMITS.classCodeTriesPerParent });
    const { code } = await s.makeClass();
    await when("a parent sends twenty wrong codes at the same moment", async () => {
      const all = await Promise.all(Array.from({ length: 20 }, () => s.look("ZZZZ-ZZZZ")));
      expect(all.every((r) => r.status === 404)).toBe(true);
    });
    await then("even the right one must wait", async () => expect((await s.look(code!)).status).toBe(429));
    await and("it works again later", async () => { s.wait(16 * 60_000); expect((await s.look(code!)).status).toBe(200); });
  });
});

feature("Sharing with a class can always be stopped", () => {
  scenario("the parent takes the child out, or deletes the child", async ({ then, and }) => {
    const s = await school();
    const cls = await s.makeClass();
    const amani = await s.addChild("Amani");
    const zuri = await s.addChild("Zuri");
    await s.join(cls.code!, amani);
    await s.join(cls.code!, zuri);
    const [first] = (await s.mine()).filter((m) => m.profileId === amani);
    await then("a stranger cannot do it", async () => {
      expect((await s.post(`/v1/class-memberships/${first!.id}/leave`, {}, await parentToken(api))).status).toBe(404);
      expect((await s.table(cls.id)).body.children).toHaveLength(2);
    });
    await and("the parent can, with one press and no password", async () => {
      expect((await s.post(`/v1/class-memberships/${first!.id}/leave`, {}, s.parent)).status).toBe(200);
      expect((await s.table(cls.id)).body.children.map((c) => c.nickname)).toEqual(["Zuri"]);
      expect((await api.call("GET", "/v1/profiles", undefined, s.parent)).body).toHaveLength(2); // the child is not deleted
    });
    await and("deleting a child removes them from the class", async () => {
      await s.post(`/v1/profiles/${zuri}/delete`, { password: PASSWORD }, s.parent);
      expect((await s.table(cls.id)).body.children).toEqual([]);
    });
  });

  scenario("only the class's teacher can see or change it", async ({ then, and }) => {
    const s = await school();
    const cls = await s.makeClass();
    await s.join(cls.code!, await s.addChild("Amani"));
    const [row] = (await s.table(cls.id)).body.children;
    const other = await parentToken(api);
    await then("another teacher, and the child's own parent, get 'not found' everywhere", async () => {
      for (const token of [other, s.parent]) {
        expect((await s.table(cls.id, token)).status).toBe(404);
        for (const path of ["code", "code/stop", `members/${row!.memberId}/remove`]) expect((await s.post(`/v1/classes/${cls.id}/${path}`, {}, token)).status, path).toBe(404);
        expect((await s.post(`/v1/classes/${cls.id}/close`, { password: PASSWORD }, token)).status).toBe(404);
        expect((await api.call("GET", "/v1/classes", undefined, token)).body.classes).toEqual([]);
      }
      expect((await s.table("not-an-id")).status).toBe(404);
      expect((await s.table(cls.id)).body.children).toHaveLength(1);
    });
    await and("a teacher cannot remove a child through another of their classes", async () => {
      const second = await s.makeClass("Grade 5 Red");
      expect((await s.post(`/v1/classes/${second.id}/members/${row!.memberId}/remove`, {}, s.teacher)).status).toBe(404);
    });
    await and("the teacher can remove a child", async () => {
      expect((await s.post(`/v1/classes/${cls.id}/members/${row!.memberId}/remove`, {}, s.teacher)).status).toBe(200);
      expect((await s.table(cls.id)).body.children).toEqual([]);
    });
  });

  scenario("a class ends when it is closed, when the teacher leaves, and at the end of the year", async ({ then, and }) => {
    const s = await school();
    const amani = await s.addChild("Amani");
    await s.learn(amani, ["2027-01-10"]);
    await then("closing needs the password", async () => {
      const cls = await s.makeClass();
      await s.join(cls.code!, amani);
      expect((await s.post(`/v1/classes/${cls.id}/close`, { password: "not the password" }, s.teacher)).status).toBe(403);
      expect(await s.mine()).toHaveLength(1);
      expect((await s.post(`/v1/classes/${cls.id}/close`, { password: PASSWORD }, s.teacher)).status).toBe(200);
      expect([(await s.table(cls.id)).status, await s.mine(), (await s.look(cls.code!)).status]).toEqual([404, [], 404]);
    });
    await and("it ends by itself on 31 December", async () => {
      const cls = await s.makeClass();
      await s.join(cls.code!, amani);
      s.wait(Date.UTC(2027, 11, 31, 20, 59) - Date.UTC(2027, 0, 11, 6)); // 23:59 in Nairobi
      await s.signInAgain();
      expect((await s.table(cls.id)).status).toBe(200);
      s.wait(60_000);
      expect([(await s.table(cls.id)).status, await s.mine()]).toEqual([404, []]);
    });
    await and("when the teacher deletes their account, the parent no longer sees the class and the child keeps everything", async () => {
      const cls = await s.makeClass();
      await s.join(cls.code!, amani);
      expect(await s.mine()).toHaveLength(1);
      await s.post("/v1/auth/delete-account", { password: PASSWORD }, s.teacher);
      expect(await s.mine()).toEqual([]);
      expect((await api.call("GET", `/v1/profiles/${amani}/events?packId=${PACK}`, undefined, s.parent)).body.events).toHaveLength(1);
    });
  });
});

feature("A class stays within bounds", () => {
  scenario("input is strict, and the number of classes is limited", async ({ then, and }) => {
    const s = await school();
    const make = (body: object) => s.post("/v1/classes", { schoolName: "Mwangaza Primary", className: "Blue", grade: 5, ...body }, s.teacher);
    await then("a class cannot be blank, huge, or carry extra details", async () => {
      for (const bad of [{ schoolName: "  " }, { className: "x".repeat(41) }, { grade: 0 }, { county: "Nakuru" }]) expect((await make(bad)).status, JSON.stringify(bad)).toBe(400);
    });
    await and("one account has at most 10 classes", async () => {
      for (let i = 0; i < 10; i++) expect((await make({ className: `Class ${i}` })).status).toBe(201);
      expect((await make({})).status).toBe(409);
    });
  });

  scenario("a full class refuses the next child, and same nicknames are two rows", async ({ then, and }) => {
    const s = await school();
    const cls = await s.makeClass();
    const [a, b] = [await s.addChild("Amani"), await s.addChild("Amani")];
    await s.join(cls.code!, a);
    s.wait(DAY);
    await s.join(cls.code!, b);
    await then("both are listed, with the day each joined", async () => {
      expect((await s.table(cls.id)).body.children.map((c) => [c.nickname, c.joinedOn, c.latestAnswerOn])).toEqual([["Amani", "2027-01-11", null], ["Amani", "2027-01-12", null]]);
    });
    await and("the class holds 120", async () => {
      // Straight into the store: making 118 children through the API would only test hashing.
      const owner = (await s.store.findParentByEmail("parent@example.com"))!.id;
      for (let i = 0; i < 118; i++) await s.store.joinClass(cls.id, (await s.store.createProfile(owner, { nickname: `C${i}`, grade: 5, pinHash: "-" })).id, new Date(Date.UTC(2027, 0, 12)), 120);
      const next = await s.addChild("Zuri");
      expect((await s.join(cls.code!, next)).status).toBe(409);
      expect((await s.join(cls.code!, a)).status).toBe(200); // already in: still fine
    });
  });

  scenario("on a deployment for real children, classes are off until the legal question is answered", async ({ then, and }) => {
    const env = { NODE_ENV: "production", DATABASE_URL: "postgres://x/y", JWT_SECRET: "s".repeat(40), SERVING_CHILDREN: "true", APP_URL: "https://dunialab.example" };
    await then("the setting decides", () => {
      expect(loadConfig(env).classesEnabled).toBe(false);
      expect(loadConfig({ ...env, SCHOOL_CLASSES_APPROVED: "true" }).classesEnabled).toBe(true);
      expect(loadConfig({}).classesEnabled).toBe(true); // development and tests
    });
    await and("when off, the app is told so and everything else is refused", async () => {
      const app = await createApp({ config: { jwtSecret: "test-secret-test-secret-test-secret", rateLimits: TEST_RATE_LIMITS, classesEnabled: false }, store: new InMemoryStore(), aiGrader: null, logger: false });
      await app.listen(0, "127.0.0.1");
      const url = await app.getUrl();
      const send = (method: string, path: string, body?: object, token = "") => fetch(url + path, { method, headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
      try {
        const { token } = (await (await send("POST", "/v1/auth/register", { email: "t@example.com", password: PASSWORD })).json()) as { token: string };
        expect(await (await send("GET", "/v1/classes", undefined, token)).json()).toEqual({ available: false, classes: [] });
        expect((await send("POST", "/v1/classes", { schoolName: "A", className: "B", grade: 5 }, token)).status).toBe(403);
        expect((await send("POST", "/v1/class-codes/look", { code: "ZZZZ-ZZZZ" }, token)).status).toBe(403);
      } finally {
        await app.close();
      }
    });
  });
});
