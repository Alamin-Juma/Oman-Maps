/**
 * Feature: a parent can end sign-ins on other phones, and get back in after forgetting the password
 * (docs/briefs/parent-accounts.md; findings register S4, D4, A2, A3).
 */
import { afterEach, expect } from "vitest";
import { DEFAULT_RATE_LIMITS, InMemoryStore, type Mailer, type RateLimits } from "@dunialab/api";
import { startApi, type TestApi } from "../support/api.js";
import { feature, scenario } from "../support/gherkin.js";

const OLD = "the first long password";
const NEW = "the second long password";
const DAY = 24 * 60 * 60_000;
let api: TestApi | undefined;
afterEach(async () => api?.close());

async function setup(opts: { rateLimits?: RateLimits; mailer?: Mailer | null; store?: InMemoryStore } = {}) {
  let now = Date.UTC(2027, 0, 11, 6, 0, 0);
  const mails: { to: string; text: string }[] = [];
  const mailer: Mailer | null = opts.mailer === undefined ? { send: async (m) => void mails.push(m) } : opts.mailer;
  api = await startApi({ now: () => now, mailer, ...(opts.rateLimits ? { rateLimits: opts.rateLimits } : {}), ...(opts.store ? { store: opts.store } : {}) });
  const a = api;
  const post = (path: string, body?: unknown, token?: string) => a.call("POST", `/v1/auth/${path}`, body, token);
  const signIn = async (password = OLD) => post("login", { email: "amina@example.com", password });
  const token = async (password = OLD): Promise<string> => (await signIn(password)).body.token;
  const status = async (t: string) => (await a.call("GET", "/v1/profiles", undefined, t)).status;
  await post("register", { email: "amina@example.com", password: OLD });
  const askReset = async (email = "amina@example.com") => {
    const answer = await post("password-reset", { email });
    await new Promise((r) => setTimeout(r, 50)); // the email is sent after the answer
    return answer;
  };
  const lastLink = () => /#reset=([\w-]+)/.exec(mails.at(-1)!.text)![1]!;
  return { post, signIn, token, status, mails, askReset, lastLink, advance: (ms: number) => (now += ms) };
}

feature("Sign-ins can be ended", () => {
  scenario("signing out ends that sign-in for good, and only that one", async ({ given, when, then }) => {
    const s = await setup();
    const [a, b] = [await s.token(), await s.token()];
    await given("two phones signed in", async () => expect([await s.status(a), await s.status(b)]).toEqual([200, 200]));
    await when("one signs out", async () => expect((await s.post("logout", undefined, a)).status).toBe(200));
    await then("a copy of its token no longer works, and the other phone is unaffected", async () => expect([await s.status(a), await s.status(b)]).toEqual([401, 200]));
  });

  scenario("signing out everywhere ends every sign-in of this parent and nobody else's", async ({ when, then }) => {
    const s = await setup();
    const [a, b] = [await s.token(), await s.token()];
    const other = (await s.post("register", { email: "other@example.com", password: OLD })).body.token;
    await when("the parent signs out on all phones", async () => expect((await s.post("logout-all", undefined, a)).status).toBe(200));
    await then("both phones are out, another family is not", async () => expect([await s.status(a), await s.status(b), await s.status(other)]).toEqual([401, 401, 200]));
  });

  scenario("a sign-in lasts while it is used, and ends after 30 days without use", async ({ given, then, and }) => {
    const s = await setup();
    const used = await s.token();
    const forgotten = await s.token();
    await given("one phone used every 20 days", async () => {
      for (let i = 0; i < 3; i++) { s.advance(20 * DAY); expect(await s.status(used)).toBe(200); }
    });
    await then("it is still signed in", async () => expect(await s.status(used)).toBe(200));
    await and("the unused one is not", async () => expect(await s.status(forgotten)).toBe(401));
  });

  scenario("when a sign-in cannot be checked, the answer is 'try later', never 'signed out'", async ({ when, then }) => {
    const store = new InMemoryStore();
    const s = await setup({ store });
    const t = await s.token();
    await when("the database is unavailable", () => { store.useSession = async () => { throw new Error("connection refused"); }; });
    await then("the request fails with 503", async () => expect(await s.status(t)).toBe(503));
  });
});

feature("Changing the password", () => {
  scenario("ends every other sign-in and keeps this one", async ({ when, then, and }) => {
    const s = await setup();
    const [a, b] = [await s.token(), await s.token()];
    await when("the parent changes it on phone A", async () => expect((await s.post("change-password", { currentPassword: OLD, newPassword: NEW }, a)).status).toBe(200));
    await then("phone B is signed out and phone A is not", async () => expect([await s.status(a), await s.status(b)]).toEqual([200, 401]));
    await and("only the new password works", async () => expect([(await s.signIn(OLD)).status, (await s.signIn(NEW)).status]).toEqual([401, 200]));
  });

  scenario("needs the current password, and guessing it is limited", async ({ when, then, and }) => {
    const s = await setup({ rateLimits: DEFAULT_RATE_LIMITS });
    const t = await s.token();
    const guess = (currentPassword: string) => s.post("change-password", { currentPassword, newPassword: NEW }, t);
    await when("someone holding the phone guesses", async () => {
      for (let i = 0; i < DEFAULT_RATE_LIMITS.loginFailuresPerAccount.max; i++) expect((await guess(`wrong ${i}`)).status).toBe(403);
    });
    await then("they are stopped, even with the right one", async () => expect((await guess(OLD)).status).toBe(429));
    await and("the parent is still signed in", async () => expect(await s.status(t)).toBe(200));
  });
});

feature("A forgotten password", () => {
  scenario("a link sent by email sets a new password, once, and ends every sign-in", async ({ when, then, and }) => {
    const s = await setup();
    const t = await s.token();
    await when("the parent asks for a link and uses it", async () => {
      expect((await s.askReset()).status).toBe(202);
      expect(s.mails.at(-1)!.to).toBe("amina@example.com");
      expect((await s.post("password-reset/confirm", { token: s.lastLink(), newPassword: NEW })).status).toBe(200);
    });
    await then("the new password works, the old one does not, and old sign-ins have ended", async () => {
      expect([(await s.signIn(NEW)).status, (await s.signIn(OLD)).status, await s.status(t)]).toEqual([200, 401, 401]);
    });
    await and("the link cannot be used again", async () => {
      expect((await s.post("password-reset/confirm", { token: s.lastLink(), newPassword: OLD })).status).toBe(410);
    });
  });

  scenario("a link stops working after 30 minutes, and when a newer one is sent", async ({ when, then }) => {
    const s = await setup();
    const confirm = (token: string) => s.post("password-reset/confirm", { token, newPassword: NEW });
    await s.askReset();
    const first = s.lastLink();
    await s.askReset();
    const second = s.lastLink();
    await when("the older link is used", async () => expect((await confirm(first)).status).toBe(410));
    s.advance(31 * 60_000);
    await then("so is the newer one, too late", async () => expect((await confirm(second)).status).toBe(410));
    await s.askReset();
    s.advance(29 * 60_000);
    expect((await confirm(s.lastLink())).status).toBe(200); // positive control
  });

  scenario("asking does not reveal who has an account, and cannot flood an inbox", async ({ when, then, and }) => {
    const s = await setup({ rateLimits: DEFAULT_RATE_LIMITS });
    let known: unknown;
    await when("a known email asks", async () => { known = await s.askReset(); });
    await then("an unknown one gets the same answer, and no email", async () => {
      expect(await s.askReset("nobody@example.com")).toEqual(known);
      expect(s.mails).toHaveLength(1);
    });
    await and("asking many times gives the same answer but only a few emails", async () => {
      for (let i = 0; i < 6; i++) expect(await s.askReset()).toEqual(known);
      expect(s.mails).toHaveLength(DEFAULT_RATE_LIMITS.resetEmailsPerAccount.max);
    });
  });

  scenario("a parent locked out by wrong guesses can sign in after a reset", async ({ given, then }) => {
    const s = await setup({ rateLimits: DEFAULT_RATE_LIMITS });
    await given("a locked account", async () => {
      for (let i = 0; i < DEFAULT_RATE_LIMITS.loginFailuresPerAccount.max; i++) await s.signIn(`wrong password ${i}`);
      expect((await s.signIn(OLD)).status).toBe(429);
    });
    await s.askReset();
    await s.post("password-reset/confirm", { token: s.lastLink(), newPassword: NEW });
    await then("the new password works at once", async () => expect((await s.signIn(NEW)).status).toBe(200));
  });

  scenario("without an email service, the app is told so for every email alike", async ({ then }) => {
    const s = await setup({ mailer: null });
    await then("the answer is 501", async () => {
      expect((await s.askReset()).status).toBe(501);
      expect((await s.askReset("nobody@example.com")).status).toBe(501);
    });
  });
});
