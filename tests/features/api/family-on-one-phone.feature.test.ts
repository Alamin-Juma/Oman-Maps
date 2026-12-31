/**
 * Feature: several children on one phone, each behind their own pictures; and a parent can delete a child or the account
 * (docs/briefs/shared-phone.md, docs/briefs/delete-my-data.md; decisions D5 and D1).
 */
import { randomUUID } from "node:crypto";
import { afterEach, expect } from "vitest";
import { DEFAULT_RATE_LIMITS } from "@dunialab/api";
import { consentedParentToken, parentToken, startApi, TEST_RATE_LIMITS, type TestApi } from "../support/api.js";
import { feature, scenario } from "../support/gherkin.js";

const PACK = "ke.g5.sst.kenya-explorer";
const PASSWORD = "correct horse battery"; // the support helper's
const PICTURES = ["lion", "mango", "drum"];
let api: TestApi;
afterEach(async () => api?.close());

async function family(limits = TEST_RATE_LIMITS) {
  let now = Date.UTC(2027, 0, 11, 6);
  api = await startApi({ rateLimits: limits, now: () => now });
  const token = await consentedParentToken(api);
  const add = async (nickname: string, picturePin = PICTURES) => (await api.call("POST", "/v1/profiles", { nickname, grade: 5, picturePin }, token)).body as { id: string; picturesTag: string };
  const list = async (t = token) => (await api.call<{ id: string; nickname: string; picturesTag: string }[]>("GET", "/v1/profiles", undefined, t)).body;
  const check = (id: string, picturePin: string[], t = token) => api.call("POST", `/v1/profiles/${id}/pictures/check`, { picturePin }, t);
  const event = (profileId: string) => ({ eventId: randomUUID(), profileId, skillId: "map.elements", taskId: "m1-t1-title", kind: "choice", correct: true, occurredAt: "2027-01-11T05:00:00.000Z", context: "mission" });
  const sync = (id: string) => api.call("POST", "/v1/sync", { profileId: id, packId: PACK, events: [event(id)] }, token);
  return { token, add, list, check, sync, wait: (ms: number) => (now += ms) };
}

feature("A child is opened with their own pictures", () => {
  scenario("the right three pictures open the child in any order; others do not", async ({ then, and }) => {
    const f = await family();
    const amani = await f.add("Amani");
    await then("the same pictures in another order are right", async () => {
      expect((await f.check(amani.id, PICTURES)).body).toEqual({ right: true });
      expect((await f.check(amani.id, ["drum", "lion", "mango"])).body).toEqual({ right: true });
    });
    await and("different pictures are wrong, and that is an answer, not an error", async () => {
      const r = await f.check(amani.id, ["lion", "mango", "sun"]);
      expect([r.status, r.body]).toEqual([200, { right: false }]);
    });
    await and("the same picture three times is not a choice", async () => expect((await f.check(amani.id, ["lion", "lion", "lion"])).status).toBe(400));
  });

  scenario("nobody can try all the pictures, and another family learns nothing", async ({ when, then, and }) => {
    const f = await family({ ...TEST_RATE_LIMITS, pictureChecksPerChild: DEFAULT_RATE_LIMITS.pictureChecksPerChild });
    const amani = await f.add("Amani");
    await when("ten wrong tries are made", async () => { for (let i = 0; i < 10; i++) await f.check(amani.id, ["sun", "moon", "fish"]); });
    await then("even the right pictures must wait", async () => expect((await f.check(amani.id, PICTURES)).status).toBe(429));
    await and("they work again later", async () => { f.wait(16 * 60_000); expect((await f.check(amani.id, PICTURES)).body).toEqual({ right: true }); });
    await and("another parent gets 'not found'", async () => expect((await f.check(amani.id, PICTURES, await parentToken(api))).status).toBe(404));
  });

  scenario("a parent replaces forgotten pictures with their password", async ({ when, then, and }) => {
    const f = await family();
    const amani = await f.add("Amani");
    const set = (password: string) => api.call("POST", `/v1/profiles/${amani.id}/pictures`, { password, picturePin: ["sun", "moon", "fish"] }, f.token);
    await when("the password is wrong, nothing changes", async () => {
      expect((await set("not the password")).status).toBe(403);
      expect((await f.check(amani.id, PICTURES)).body.right).toBe(true);
    });
    await then("with the right one, only the new pictures work", async () => {
      expect((await set(PASSWORD)).status).toBe(200);
      expect((await f.check(amani.id, PICTURES)).body.right).toBe(false);
      expect((await f.check(amani.id, ["fish", "moon", "sun"])).body.right).toBe(true);
    });
    await and("other phones can tell that the pictures changed, without learning them", async () => {
      const [now] = await f.list();
      expect(now!.picturesTag).not.toBe(amani.picturesTag);
      expect(JSON.stringify(now)).not.toMatch(/scrypt|sun|moon/);
    });
  });
});

feature("A parent can delete data", () => {
  scenario("deleting one child removes that child everywhere and nobody else", async ({ given, when, then, and }) => {
    const f = await family();
    const [amani, baraka] = [await f.add("Amani"), await f.add("Baraka")];
    await given("both have synced answers", async () => expect([(await f.sync(amani.id)).status, (await f.sync(baraka.id)).status]).toEqual([200, 200]));
    const remove = (password: string, t = f.token) => api.call("POST", `/v1/profiles/${amani.id}/delete`, { password }, t);
    await when("a wrong password or another family tries, nothing is deleted", async () => {
      expect((await remove("not the password")).status).toBe(403);
      expect((await remove(PASSWORD, await parentToken(api))).status).toBe(404);
      expect(await f.list()).toHaveLength(2);
    });
    await and("the parent deletes Amani", async () => expect((await remove(PASSWORD)).body).toEqual({ deleted: true }));
    await then("only Baraka is left, with his answers", async () => {
      expect((await f.list()).map((p) => p.nickname)).toEqual(["Baraka"]);
      expect((await api.call("GET", `/v1/profiles/${baraka.id}/events?packId=${PACK}`, undefined, f.token)).body.events).toHaveLength(1);
    });
    await and("a phone that was offline cannot bring Amani back", async () => expect((await f.sync(amani.id)).status).toBe(404));
  });

  scenario("deleting the account ends every sign-in and frees the email", async ({ when, then, and }) => {
    api = await startApi();
    const email = "amina@example.com";
    const first = await parentToken(api, email);
    const second = (await api.call("POST", "/v1/auth/login", { email, password: PASSWORD })).body.token;
    const remove = (password: string) => api.call("POST", "/v1/auth/delete-account", { password }, first);
    await when("the wrong password is typed, the account stays", async () => {
      expect((await remove("not the password")).status).toBe(403);
      expect((await api.call("GET", "/v1/profiles", undefined, second)).status).toBe(200);
    });
    await and("the right one is typed", async () => expect((await remove(PASSWORD)).body).toEqual({ deleted: true }));
    await then("both phones are out and the old sign-in no longer exists", async () => {
      for (const t of [first, second]) expect((await api.call("GET", "/v1/profiles", undefined, t)).status).toBe(401);
      expect((await api.call("POST", "/v1/auth/login", { email, password: PASSWORD })).status).toBe(401);
    });
    await and("the email can start again, empty", async () => expect((await api.call("GET", "/v1/profiles", undefined, await parentToken(api, email))).body).toEqual([]));
  });

  scenario("guessing the password on a phone left open is stopped", async ({ when, then }) => {
    const f = await family({ ...TEST_RATE_LIMITS, loginFailuresPerAccount: DEFAULT_RATE_LIMITS.loginFailuresPerAccount });
    const amani = await f.add("Amani");
    await when("five wrong passwords are tried, across different actions", async () => {
      for (let i = 0; i < 3; i++) await api.call("POST", `/v1/profiles/${amani.id}/delete`, { password: `wrong ${i}` }, f.token);
      for (let i = 0; i < 2; i++) await api.call("POST", "/v1/auth/delete-account", { password: `wrong ${i}` }, f.token);
    });
    await then("the next is refused even when right", async () => expect((await api.call("POST", "/v1/auth/delete-account", { password: PASSWORD }, f.token)).status).toBe(429));
  });
});

feature("A parent can see what they agreed to", () => {
  scenario("the app can tell whether the current policy was agreed to, and when", async ({ then, and }) => {
    api = await startApi();
    const token = await parentToken(api);
    await then("not yet", async () => expect((await api.call("GET", "/v1/consents/current", undefined, token)).body).toEqual({ policyVersion: "2026-11", givenAt: null }));
    await and("after agreeing, with the date", async () => {
      await api.call("POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
      const { body } = await api.call("GET", "/v1/consents/current", undefined, token);
      expect(Date.parse(body.givenAt)).toBeGreaterThan(0);
    });
  });
});
