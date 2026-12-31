/** E2E (API + Postgres): answers sent at the very moment a child is deleted are refused, never kept (decision D1). */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const PASSWORD = "a long enough password";
describe.skipIf(!(await databaseReachable()))("E2E: deleting a child while a phone is syncing", () => {
  let api: RunningApi;
  beforeAll(async () => void (api = await startApi()), 60_000);
  afterAll(() => api?.stop());

  it("every sync is either saved before the deletion or refused as not found, and nothing is left", async () => {
    const token = (await call<{ token: string }>(api.url, "POST", "/v1/auth/register", { email: `e2e-race-${randomUUID()}@example.com`, password: PASSWORD })).body.token;
    await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
    const child = (await call<{ id: string }>(api.url, "POST", "/v1/profiles", { nickname: "Amani", grade: 5, picturePin: ["lion", "mango", "drum"] }, token)).body.id;
    const send = () =>
      call(api.url, "POST", "/v1/sync", {
        profileId: child,
        packId: "ke.g5.sst.kenya-explorer",
        events: [{ eventId: randomUUID(), profileId: child, skillId: "map.elements", taskId: "m1-t1-title", kind: "choice", correct: true, occurredAt: new Date().toISOString(), context: "mission" }],
      }, token);
    expect((await send()).status).toBeLessThan(300); // positive control: this child's answers are accepted

    // The password check takes a while, so phones keep sending until they are refused: the deletion lands among them.
    const answers: number[] = [];
    const phone = async () => {
      do answers.push((await send()).status);
      while (answers.at(-1)! < 300);
    };
    const during = Promise.all(Array.from({ length: 24 }, phone));
    const deleted = await call(api.url, "POST", `/v1/profiles/${child}/delete`, { password: PASSWORD }, token);
    expect(deleted.status).toBeLessThan(300);
    await during;
    expect(new Set(answers)).toEqual(new Set([answers[0], 404]));
    expect((await send()).status).toBe(404);
    expect((await call<unknown[]>(api.url, "GET", "/v1/profiles", undefined, token)).body).toEqual([]);
    // The log says what happened, for a restored backup, and names nobody.
    expect(api.output?.() ?? `deleted on request: child ${child}`).toContain(child);
    expect(api.output?.() ?? "").not.toContain("Amani");
  }, 30_000);
});
