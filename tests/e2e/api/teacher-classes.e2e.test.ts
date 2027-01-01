/** E2E (real Postgres): a class under pressure, and every way a child's place in it ends (docs/briefs/teacher-classes.md). */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, DATABASE_URL, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const PACK = "ke.g5.sst.kenya-explorer";
const PASSWORD = "a long enough password";

describe.skipIf(!(await databaseReachable()))("E2E: teacher classes", () => {
  let api: RunningApi;
  let db: pg.Pool;
  beforeAll(async () => {
    api = await startApi();
    db = new pg.Pool({ connectionString: DATABASE_URL, max: 2 });
  });
  afterAll(async () => {
    await db?.end();
    await api?.stop();
  });

  const register = async () => (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-class-${randomUUID()}@example.com`, password: PASSWORD })).body.token;
  const post = (path: string, body: unknown, token: string) => call(api.url, "POST", path, body, token);
  const addChild = async (token: string, nickname: string) => (await post("/v1/profiles", { nickname, grade: 5, picturePin: ["lion", "mango", "drum"] }, token)).body.id as string;
  const table = (id: string, token: string) => call(api.url, "GET", `/v1/classes/${id}/table?packId=${PACK}`, undefined, token);
  const newClass = (token: string) => post("/v1/classes", { schoolName: "Mwangaza Primary", className: "5 Blue", grade: 5 }, token);

  it("answers reach the teacher's table; removing, deleting and closing end it, and progress stays", async () => {
    const [teacher, parent] = [await register(), await register()];
    await post("/v1/consents", { policyVersion: "2026-11", accepted: true }, parent);
    const [amani, zuri, baraka] = [await addChild(parent, "Amani"), await addChild(parent, "Zuri"), await addChild(parent, "Baraka")];
    const cls = (await newClass(teacher)).body;
    const event = { eventId: randomUUID(), profileId: amani, skillId: "map.elements", taskId: "m1-t1-title", kind: "choice", correct: true, occurredAt: "2026-12-30T05:00:00.000Z", context: "mission" };
    await post("/v1/sync", { profileId: amani, packId: PACK, events: [event] }, parent);
    for (const profileId of [amani, amani, zuri, baraka]) expect((await post("/v1/class-codes/join", { code: cls.code, profileId, password: PASSWORD }, parent)).status).toBe(200);
    const seen = (await table(cls.id, teacher)).body;
    expect(seen.children.map((c: any) => [c.nickname, c.latestAnswerOn, c.skills["map.elements"]])).toEqual([["Amani", "2026-12-30", "practising"], ["Baraka", null, "not-started"], ["Zuri", null, "not-started"]]);
    expect(seen.class.children).toBe(3);
    expect((await call(api.url, "GET", "/v1/classes", undefined, teacher)).body.classes[0].children).toBe(3);

    expect((await table(cls.id, parent)).status).toBe(404);
    expect((await post(`/v1/classes/${cls.id}/members/${seen.children[0].memberId}/remove`, {}, parent)).status).toBe(404);
    expect((await post(`/v1/classes/${cls.id}/members/${seen.children[1].memberId}/remove`, {}, teacher)).status).toBe(200);
    await post(`/v1/profiles/${zuri}/delete`, { password: PASSWORD }, parent);
    expect((await table(cls.id, teacher)).body.children.map((c: any) => c.nickname)).toEqual(["Amani"]);

    const [place] = (await call(api.url, "GET", "/v1/class-memberships", undefined, parent)).body.memberships;
    expect((await post(`/v1/class-memberships/${place.id}/leave`, {}, teacher)).status).toBe(404);
    expect((await post(`/v1/class-memberships/${place.id}/leave`, {}, parent)).status).toBe(200);
    expect((await table(cls.id, teacher)).body.children).toEqual([]);
    await post("/v1/class-codes/join", { code: cls.code, profileId: amani, password: PASSWORD }, parent);
    await post("/v1/auth/delete-account", { password: PASSWORD }, teacher);
    expect((await call(api.url, "GET", "/v1/class-memberships", undefined, parent)).body.memberships).toEqual([]);
    expect((await call(api.url, "GET", `/v1/profiles/${amani}/events?packId=${PACK}`, undefined, parent)).body.events).toHaveLength(1);
  });

  it("limits hold when requests arrive together, and an ended class is gone from the database", async () => {
    const [teacher, parent] = [await register(), await register()];
    await post("/v1/consents", { policyVersion: "2026-11", accepted: true }, parent);
    const made = await Promise.all(Array.from({ length: 13 }, () => newClass(teacher)));
    expect(made.filter((r) => r.status === 201)).toHaveLength(10);
    const cls = made.find((r) => r.status === 201)!.body;

    const children = await Promise.all(["A", "B", "C", "D"].map((n) => addChild(parent, n)));
    // 118 more children, straight into the database: through the API that would only test hashing.
    await db.query(
      `WITH mine AS (INSERT INTO child_profiles (parent_id, nickname, grade, pin_hash) SELECT parent_id, 'C' || n, 5, '-' FROM child_profiles, generate_series(1, 118) n WHERE id = $1 RETURNING id)
       INSERT INTO class_members (class_id, profile_id, joined_at) SELECT $2, id, now() FROM mine`,
      [children[0], cls.id],
    );
    const joined = await Promise.all(children.map((profileId) => post("/v1/class-codes/join", { code: cls.code, profileId, password: PASSWORD }, parent)));
    expect(joined.map((r) => r.status).sort()).toEqual([200, 200, 409, 409]);
    expect((await table(cls.id, teacher)).body.children).toHaveLength(120);

    await db.query("UPDATE classes SET ends_at = now() - interval '1 second' WHERE id = $1", [cls.id]);
    expect((await table(cls.id, teacher)).status).toBe(404);
    expect((await db.query("SELECT 1 FROM class_members WHERE class_id = $1", [cls.id])).rowCount).toBe(0);
    expect((await call(api.url, "GET", "/v1/profiles", undefined, parent)).body).toHaveLength(122); // the children are all still there
  });
});
