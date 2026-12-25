/**
 * The family phone is shared, so the end of a parent's sign-in must be a clean boundary.
 *
 * Findings register:
 *   S8 - an expired sign-in showed a raw "401" and the app stayed "signed in";
 *   S7 - an answer that arrived after sign-out could put the previous family's data back on screen.
 *
 * Rules: a 401 from a protected call ends the session (signed out, with a clear message); a 401
 * from the sign-in form is just a wrong password; a 403 is a refusal, not a sign-out; anything
 * still in flight from an ended session is dropped.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect } from "vitest";
import { validatePack } from "@dunialab/content";
import { createMissionSession } from "@dunialab/mission";
import { ApiError, DuniaApi } from "../../../apps/web/src/lib/api.js";
import { EventQueue } from "../../../apps/web/src/lib/queue.js";
import { applyInMissionScope, expiryApplies, SessionScope } from "../../../apps/web/src/lib/session.js";
import { feature, scenario } from "../support/gherkin.js";

const require = createRequire(import.meta.url);

/** A server that answers every request with the given status. */
const answering = (status: number): typeof fetch =>
  (async () => new Response(JSON.stringify({ message: "nope" }), { status, headers: { "content-type": "application/json" } })) as typeof fetch;

function apiAnswering(status: number) {
  let expired = 0;
  const api = new DuniaApi("http://api.test", () => "a-token", answering(status), 6000, () => expired++);
  return { api, expiredCalls: () => expired };
}

feature("Signing out, or an expired sign-in, is a clean boundary on a shared phone", () => {
  scenario("a 401 on a pending explanation keeps saved choices and drops the explanation (CR24)", async ({ given, when, then, and }) => {
    const pack = validatePack(JSON.parse(readFileSync(require.resolve("@dunialab/content/packs/kenya-explorer.json"), "utf8"))).pack!;
    const profileId = "amani";
    const mission = createMissionSession({ pack, profileId, missionId: "m1-broken-map" });
    const signIn = new SessionScope();
    const generation = signIn.current;
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    const queue = new EventQueue(storage);
    let reply!: (value: Response) => void;
    const response = new Promise<Response>((resolve) => { reply = resolve; });
    const api = new DuniaApi("http://api.test", () => "a-token", (url, init) => {
      expect(url).toBe("http://api.test/v1/explanations/check");
      expect(init?.method).toBe("POST");
      return response;
    }, 6000, () => signIn.end());
    let saved = mission.events();
    let showedFeedback = false;

    await given("three choices already saved to the phone", () => {
      for (const choice of ["title", "key", "compass"]) mission.answerChoice([choice]);
      saved = mission.events();
      expect(saved.map((event) => event.kind)).toEqual(["choice", "choice", "choice"]);
      queue.add(pack.id, saved);
    });
    await when("the online explanation check returns 401 while the mission is still mounted", async () => {
      const pending = mission.answerExplain(
        "Without a key you do not know what the symbols mean and without a scale you cannot tell the distance",
        "en",
        api.checkerFor(pack.id),
      );
      const publish = applyInMissionScope(pending, () => signIn.current === generation, () => {
        showedFeedback = true;
        queue.add(pack.id, mission.events().slice(saved.length));
      });
      reply(new Response(null, { status: 401 }));
      await publish;
      // Positive control: the fallback finished and produced an event that could have been saved.
      expect((await pending).feedback).toMatchObject({ outcome: "accepted", checkedBy: "local" });
      expect(mission.events().at(-1)?.kind).toBe("explain");
    });
    await then("the sign-in ends and its explanation is not shown or saved", () => {
      expect(signIn.current).not.toBe(generation);
      expect(showedFeedback).toBe(false);
    });
    await and("a fresh queue still reads all three saved choices", () => {
      expect(new EventQueue(storage).all(pack.id, profileId)).toEqual(saved);
    });
  });

  scenario("when the server says the sign-in has expired, the app is told so", async ({ given, when, then, and }) => {
    const { api, expiredCalls } = apiAnswering(401);
    let error: unknown;
    await given("a parent whose sign-in has expired on the server", () => {});
    await when("the app loads the family's children", async () => {
      error = await api.profiles().catch((e) => e);
    });
    await then("the app's session-expired handler runs, so it can sign out and explain", () => expect(expiredCalls()).toBe(1));
    await and("the request still fails as a 401, so nothing pretends it worked", () => {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(401);
    });
  });

  scenario("a wrong password at sign-in is not an expired session", async ({ when, then }) => {
    const { api, expiredCalls } = apiAnswering(401);
    await when("a parent types the wrong password", async () => {
      await api.login("parent@example.com", "wrong password!").catch(() => {});
      await api.register("parent@example.com", "wrong password!").catch(() => {});
    });
    await then("the session handler does not run; the form shows the error instead", () => expect(expiredCalls()).toBe(0));
  });

  scenario("a refusal (403) does not sign anyone out", async ({ when, then }) => {
    const { api, expiredCalls } = apiAnswering(403);
    await when("the server refuses a request the parent is not allowed to make", async () => {
      await api.consent("2026-11").catch(() => {});
    });
    await then("the parent stays signed in", () => expect(expiredCalls()).toBe(0));
  });

  scenario("an answer that arrives after sign-out is dropped", async ({ given, when, then, and }) => {
    const session = new SessionScope();
    const shown: string[] = [];
    let lateAnswer: (names: string) => void = () => {};
    await given("a request for the family's children made while signed in", () => {
      lateAnswer = session.guard((names: string) => shown.push(names));
    });
    await and("positive control: an answer in the same session is shown", () => {
      session.guard((names: string) => shown.push(names))("Amani");
      expect(shown).toEqual(["Amani"]);
    });
    await when("the parent signs out before the answer arrives", () => session.end());
    await then("the late answer does not reach the screen", () => {
      lateAnswer("Amani, Baraka");
      expect(shown).toEqual(["Amani"]);
    });
  });

  scenario("a 401 that is not JSON still ends the session cleanly (findings register CR11)", async ({ given, when, then, and }) => {
    let expired = 0;
    let error: unknown;
    const plain401 = (async () => new Response("Unauthorized", { status: 401, headers: { "content-type": "text/plain" } })) as typeof fetch;
    const api = new DuniaApi("http://api.test", () => "a-token", plain401, 6000, () => expired++);
    await given("a proxy in front of the API answers an expired sign-in with plain text", () => {});
    await when("the app loads the family's children", async () => {
      error = await api.profiles().catch((e) => e);
    });
    await then("the session-expired handler runs", () => expect(expired).toBe(1));
    await and("the failure is an ApiError with the real status, not a JSON parse error", () => {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(401);
    });
  });

  scenario("401 headers end the sign-in even if reading the response body fails (CR11)", async ({ when, then }) => {
    const signIn = new SessionScope();
    const generation = signIn.current;
    let body!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start: (controller) => { body = controller; } });
    const api = new DuniaApi("http://api.test", () => "a-token", async () => new Response(stream, { status: 401 }), 6000, () => signIn.end());
    let expiredBeforeBody = false;
    let error: unknown;

    await when("the API sends 401 headers but the connection drops while reading the body", async () => {
      const result = api.profiles().catch((reason: unknown) => reason);
      await Promise.resolve(); // the mock has delivered the headers; the body is still pending
      expiredBeforeBody = signIn.current !== generation;
      body.error(new Error("connection lost"));
      error = await result;
    });
    await then("the parent is signed out promptly and the failed request retains its status", () => {
      expect(expiredBeforeBody).toBe(true);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401 });
    });
  });

  scenario("a late 401 for the previous sign-in does not end the new one (findings register CR10)", async ({ given, when, then, and }) => {
    let token = "token-A";
    const expiredFor: Array<string | null> = [];
    let answerA: (r: Response) => void = () => {};
    const fetchImpl = ((_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get("authorization");
      if (auth === "Bearer token-A") return new Promise<Response>((r) => (answerA = r));
      return Promise.resolve(new Response("[]", { status: 200 }));
    }) as typeof fetch;
    const api = new DuniaApi("http://api.test", () => token, fetchImpl, 6000, (failed) => expiredFor.push(failed));
    let pendingA: Promise<unknown> = Promise.resolve();
    await given("a request sent with parent A's sign-in is still waiting", () => {
      pendingA = api.profiles().catch(() => {});
    });
    await when("parent B signs in, and then A's request comes back 401", async () => {
      token = "token-B";
      answerA(new Response(JSON.stringify({ message: "expired" }), { status: 401 }));
      await pendingA;
    });
    await then("the handler is told which sign-in failed: A's, not B's", () => expect(expiredFor).toEqual(["token-A"]));
    await and("a 401 for B's own request names B", async () => {
      token = "token-B";
      const failing = new DuniaApi("http://api.test", () => token, (async () => new Response("", { status: 401 })) as typeof fetch, 6000, (failed) => expiredFor.push(failed));
      await failing.profiles().catch(() => {});
      expect(expiredFor).toEqual(["token-A", "token-B"]);
    });
  });

  scenario("the app ends a session only for the sign-in that actually failed (findings register CR10)", async ({ then }) => {
    await then("an expiry for an older token is ignored, and one for the current token is honoured", () => {
      expect(expiryApplies("token-A", "token-B")).toBe(false);
      expect(expiryApplies("token-B", "token-B")).toBe(true);
      expect(expiryApplies("token-B", null)).toBe(false); // already signed out
    });
  });
});
