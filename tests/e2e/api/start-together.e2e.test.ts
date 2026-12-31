/** E2E: several API processes may start at the same moment on a database that still needs its tables (finding A6). */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runMigrations } from "@dunialab/api";
import { DATABASE_URL, databaseReachable } from "../support/server.js";

const reachable = await databaseReachable();

describe.skipIf(!reachable || !!process.env.E2E_API_URL)("E2E: processes starting together", () => {
  const name = `start_together_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(DATABASE_URL);
  url.pathname = `/${name}`;
  const admin = new pg.Client({ connectionString: DATABASE_URL });
  beforeAll(async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
  });
  afterAll(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });

  it("all of them finish, and the tables are there once", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => runMigrations(url.href)));
    expect(results.filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason?.cause ?? (r as PromiseRejectedResult).reason))).toEqual([]);
    const db = new pg.Client({ connectionString: url.href });
    await db.connect();
    expect((await db.query("SELECT to_regclass('public.parents') AS t")).rows[0].t).toBe("parents");
    await db.end();
  }, 60_000);
});
