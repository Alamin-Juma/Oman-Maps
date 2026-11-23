/**
 * Durable learning, Part B (docs/briefs/durable-learning.md; findings register R5).
 *
 * A parent signs in on another phone: the child's synced progress must come back, so the phone shows
 * the same mastery as the parent's report. The API returns one child's learning events for one pack,
 * to the parent who owns that child only, in pages the size of a sync batch.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect } from "vitest";
import { SYNC_MAX_EVENTS, type AttemptEvent } from "@dunialab/mastery";
import { feature, scenario } from "../support/gherkin.js";
import { consentedParentToken, startApi, type TestApi } from "../support/api.js";

const PACK = "ke.g5.sst.kenya-explorer";
let api: TestApi;
beforeAll(async () => {
  api = await startApi();
}, 60_000);
afterAll(async () => api?.close());

async function familyWithChild() {
  const token = await consentedParentToken(api);
  const created = await api.call<{ id: string }>("POST", "/v1/profiles", { nickname: "Amani", grade: 5, picturePin: ["lion", "mango", "drum"] }, token);
  expect(created.status).toBe(201);
  return { token, profileId: created.body.id };
}

const event = (profileId: string, minute: number): AttemptEvent => ({
  eventId: randomUUID(),
  profileId,
  skillId: "map.elements",
  taskId: "m1-t1-title",
  kind: "choice",
  correct: true,
  occurredAt: new Date(Date.UTC(2027, 0, 11, 6, minute % 60, Math.floor(minute / 60) % 60)).toISOString(),
  context: "mission",
});

async function sync(token: string, profileId: string, events: AttemptEvent[]) {
  for (let i = 0; i < events.length; i += SYNC_MAX_EVENTS) {
    const r = await api.call("POST", "/v1/sync", { profileId, packId: PACK, events: events.slice(i, i + SYNC_MAX_EVENTS) }, token);
    expect(r.status).toBe(200);
  }
}

const eventsUrl = (profileId: string, packId = PACK, after?: string) =>
  `/v1/profiles/${profileId}/events?packId=${encodeURIComponent(packId)}${after ? `&after=${after}` : ""}`;

feature("A new phone gets the child's progress back from the server", () => {
  scenario("the parent's own child: every synced event for the pack, oldest first", async ({ given, when, then }) => {
    let family = { token: "", profileId: "" };
    let sent: AttemptEvent[] = [];
    let body: { events: AttemptEvent[]; next: string | null } = { events: [], next: null };
    await given("a child whose three answers were synced from the first phone", async () => {
      family = await familyWithChild();
      sent = [event(family.profileId, 3), event(family.profileId, 1), event(family.profileId, 2)];
      await sync(family.token, family.profileId, sent);
    });
    await when("the parent signs in on a new phone and asks for the child's progress", async () => {
      const r = await api.call<typeof body>("GET", eventsUrl(family.profileId), undefined, family.token);
      expect(r.status).toBe(200);
      body = r.body;
    });
    await then("all three come back, in time order, with nothing more to fetch", () => {
      expect(body.events.map((e) => e.eventId)).toEqual([sent[1]!, sent[2]!, sent[0]!].map((e) => e.eventId));
      expect(body.events[0]).toMatchObject({ profileId: family.profileId, skillId: "map.elements", kind: "choice", correct: true });
      expect(body.next).toBeNull();
    });
  });

  scenario("another family's child is refused, and nothing is returned", async ({ given, when, then }) => {
    let owner = { token: "", profileId: "" };
    let stranger = "";
    let ownerStatus = 0;
    let strangerRes: { status: number; body: unknown } = { status: 0, body: null };
    await given("a child with synced progress, and a second parent", async () => {
      owner = await familyWithChild();
      await sync(owner.token, owner.profileId, [event(owner.profileId, 5)]);
      stranger = await consentedParentToken(api);
    });
    await when("both ask for that child's progress", async () => {
      ownerStatus = (await api.call("GET", eventsUrl(owner.profileId), undefined, owner.token)).status; // positive control
      strangerRes = await api.call("GET", eventsUrl(owner.profileId), undefined, stranger);
    });
    await then("the owner gets it; the stranger gets 404, without the events", () => {
      expect(ownerStatus).toBe(200);
      expect(strangerRes.status).toBe(404);
      expect(JSON.stringify(strangerRes.body)).not.toContain("map.elements");
    });
  });

  scenario("more answers than one batch arrive in pages", async ({ given, when, then }) => {
    let family = { token: "", profileId: "" };
    let sent: AttemptEvent[] = [];
    const pages: Array<{ events: AttemptEvent[]; next: string | null }> = [];
    await given(`a child with ${SYNC_MAX_EVENTS + 30} synced answers`, async () => {
      family = await familyWithChild();
      sent = Array.from({ length: SYNC_MAX_EVENTS + 30 }, (_, i) => event(family.profileId, i));
      await sync(family.token, family.profileId, sent);
    });
    await when("the new phone fetches page after page", async () => {
      let after: string | undefined;
      do {
        const r = await api.call<{ events: AttemptEvent[]; next: string | null }>("GET", eventsUrl(family.profileId, PACK, after), undefined, family.token);
        expect(r.status).toBe(200);
        pages.push(r.body);
        after = r.body.next ?? undefined;
      } while (after && pages.length < 5);
    });
    await then("two pages hold every answer exactly once, the first a full batch", () => {
      expect(pages.map((p) => p.events.length)).toEqual([SYNC_MAX_EVENTS, 30]);
      const ids = pages.flatMap((p) => p.events.map((e) => e.eventId));
      expect(new Set(ids).size).toBe(sent.length);
      expect(new Set(ids)).toEqual(new Set(sent.map((e) => e.eventId)));
    });
  });

  scenario("progress always names its pack, and the request is strict", async ({ then }) => {
    await then("a missing pack is 400, an unknown pack is 400, an unknown field is 400, a malformed id is 404", async () => {
      const { token, profileId } = await familyWithChild();
      expect((await api.call("GET", `/v1/profiles/${profileId}/events`, undefined, token)).status).toBe(400);
      expect((await api.call("GET", eventsUrl(profileId, "no.such.pack"), undefined, token)).status).toBe(400);
      expect((await api.call("GET", `${eventsUrl(profileId)}&limit=5`, undefined, token)).status).toBe(400);
      expect((await api.call("GET", eventsUrl("not-a-uuid"), undefined, token)).status).toBe(404);
      expect((await api.call("GET", eventsUrl(profileId), undefined, undefined)).status).toBe(401);
    });
  });

  scenario("a cursor that is not one of the child's events is refused", async ({ then }) => {
    await then("400, not an empty page that looks like the end", async () => {
      const { token, profileId } = await familyWithChild();
      expect((await api.call("GET", eventsUrl(profileId, PACK, randomUUID()), undefined, token)).status).toBe(400);
    });
  });
});
