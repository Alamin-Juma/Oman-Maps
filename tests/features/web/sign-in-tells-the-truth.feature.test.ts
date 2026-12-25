/**
 * Feature: when a parent cannot sign in, the app says why and what to do, in plain words.
 * Never the browser's own "Failed to fetch", a status number, or a hint about which accounts exist.
 */
import { describe, expect, it } from "vitest";
import { DuniaApi } from "../../../apps/web/src/lib/api.js";
import { credentialsProblem, problemText, type AccountAction } from "../../../apps/web/src/lib/account.js";

const answering = (status: number, body = '{"message":"invalid request"}') => new DuniaApi("", () => null, async () => new Response(body, { status }));
const unreachable = new DuniaApi("", () => null, async () => { throw new TypeError("Failed to fetch"); });
async function said(api: DuniaApi, action: AccountAction, locale: "en" | "sw" = "en"): Promise<string> {
  const request = action === "create" ? api.register("a@b.co", "a long enough password") : api.login("a@b.co", "a long enough password");
  return request.then(() => "signed in", (e: unknown) => problemText(e, action, locale));
}

describe("Feature: sign-in problems in plain words", () => {
  it("Given the server cannot be reached, then the parent is told that, and that playing still works", async () => {
    for (const api of [unreachable, answering(503)]) {
      const text = await said(api, "sign-in");
      expect(text).toMatch(/cannot reach DuniaLab/);
      expect(text).toMatch(/keep playing/);
    }
  });

  it("Given a wrong password, an unknown email or a password too short to exist, then the answer is the same", async () => {
    const wrong = await said(answering(401, '{"message":"Unauthorized"}'), "sign-in");
    expect(wrong).toMatch(/do not match/);
    expect(await said(answering(400), "sign-in")).toBe(wrong);
  });

  it("Given an email that already has an account, then the parent is sent to sign in", async () => {
    expect(await said(answering(409), "create")).toMatch(/already has an account.*Sign in/);
  });

  it("Given too many tries, then the parent is told to wait", async () => {
    expect(await said(answering(429), "sign-in")).toMatch(/Too many tries/);
  });

  it("never shows a raw error, in either language", async () => {
    for (const locale of ["en", "sw"] as const)
      for (const action of ["sign-in", "create"] as const)
        for (const api of [unreachable, ...[400, 401, 409, 429, 500, 503].map((s) => answering(s))])
          expect(await said(api, action, locale)).not.toMatch(/fetch|invalid request|\d{3}/i);
  });

  it("a mistake the form can see is explained before anything is sent", () => {
    expect(credentialsProblem("create", "amina", "a long enough password", "en")).toMatch(/email/);
    expect(credentialsProblem("create", "a@b.co", "123456789", "en")).toMatch(/at least 10/);
    expect(credentialsProblem("create", " a@b.co ", "1234567890", "en")).toBeNull();
    expect(credentialsProblem("sign-in", "a@b.co", "", "en")).toMatch(/password/);
    expect(credentialsProblem("sign-in", "a@b.co", "short", "en")).toBeNull(); // the server decides
  });
});
