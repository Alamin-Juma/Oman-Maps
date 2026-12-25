/**
 * E2E: parent sign-ins and password reset on the real server and Postgres (docs/briefs/parent-accounts.md; S4, D4).
 * Covers what the in-memory store cannot show: restarts, dropped connections and requests at the same moment.
 */
import { createHmac, randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, databaseReachable, DATABASE_URL, E2E_JWT_SECRET, startApi, type RunningApi } from "../support/server.js";

const reachable = await databaseReachable();
const OLD = "the first long password";
const NEW = "the second long password";

describe.skipIf(!reachable || !!process.env.E2E_API_URL)("E2E: parent account security", () => {
  let api: RunningApi;
  const appName = `dunialab-e2e-${randomUUID()}`;
  beforeAll(async () => {
    process.env.PGAPPNAME = appName; // so this file can find its own API's connections, also after a restart
    api = await startApi();
  }, 120_000);
  afterAll(async () => {
    delete process.env.PGAPPNAME;
    await api?.stop();
  });

  const auth = (path: string, body?: unknown, token?: string) => call(api.url, "POST", `/v1/auth/${path}`, body, token);
  const status = async (token: string) => (await call(api.url, "GET", "/v1/profiles", undefined, token)).status;
  const parent = async () => {
    const email = `e2e-account-${randomUUID()}@example.com`;
    const token: string = (await auth("register", { email, password: OLD })).body.token;
    return { email, token };
  };
  const resetToken = async (email: string) => {
    const from = api.output!().length;
    expect((await auth("password-reset", { email })).status).toBe(202);
    await expect.poll(() => /#reset=([\w-]+)/.exec(api.output!().slice(from))?.[1], { timeout: 10_000 }).toBeTruthy();
    return /#reset=([\w-]+)/.exec(api.output!().slice(from))![1]!;
  };

  it("sign-ins survive a server restart; signing out everywhere ends them all", async () => {
    const { email, token } = await parent();
    const second: string = (await auth("login", { email, password: OLD })).body.token;
    await api.restart!();
    expect([await status(token), await status(second)]).toEqual([200, 200]);
    expect((await auth("logout-all", undefined, token)).body).toEqual({ ended: 2 });
    expect([await status(token), await status(second)]).toEqual([401, 401]);
  }, 60_000);

  it("a sign-in from before sign-ins had records is asked to sign in again (401), not shown an error", async () => {
    const { token } = await parent();
    const encode = (x: unknown) => Buffer.from(JSON.stringify(x)).toString("base64url");
    const signed = (payload: unknown) => {
      const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
      return `${body}.${createHmac("sha256", E2E_JWT_SECRET).update(body).digest("base64url")}`;
    };
    const payload = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString()) as { sub: string; typ: string; sid?: string };
    expect(await status(signed(payload))).toBe(200); // positive control: tokens signed here are accepted
    delete payload.sid;
    expect(await status(signed(payload))).toBe(401);
  });

  it("a reset link works once, even when it is used twice at the same moment", async () => {
    const { email, token } = await parent();
    const link = await resetToken(email);
    const both = await Promise.all([1, 2].map(() => auth("password-reset/confirm", { token: link, newPassword: NEW })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 410]);
    expect(await status(token)).toBe(401);
    expect((await auth("login", { email, password: NEW })).status).toBe(200);
  }, 60_000);

  it("only a hash of the link is in the database", async () => {
    const { email } = await parent();
    const link = await resetToken(email);
    const db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    const { rows } = await db.query("select r.token_hash from password_resets r join parents p on p.id = r.parent_id where p.email = $1", [email]);
    await db.end();
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toContain(link);
  });

  it("no sign-in with the old password outlives a password change made at the same moment", async () => {
    const { email, token } = await parent();
    const [changed, ...logins] = await Promise.all([
      auth("change-password", { currentPassword: OLD, newPassword: NEW }, token),
      ...Array.from({ length: 8 }, () => auth("login", { email, password: OLD })),
    ]);
    expect(changed!.status).toBe(200);
    for (const l of logins) if (l.status === 200) expect(await status(l.body.token)).toBe(401);
    expect(await status(token)).toBe(200);
  }, 60_000);

  it("a dropped database connection does not stop the server", async () => {
    const { token } = await parent();
    const db = new pg.Client({ connectionString: DATABASE_URL, application_name: "dunialab-e2e-control" });
    await db.connect();
    const { rowCount } = await db.query("select pg_terminate_backend(pid) from pg_stat_activity where application_name = $1", [appName]);
    await db.end();
    expect(rowCount).toBeGreaterThan(0); // positive control: there was a connection to drop
    await new Promise((r) => setTimeout(r, 500));
    expect(await status(token)).toBe(200);
  });
});
