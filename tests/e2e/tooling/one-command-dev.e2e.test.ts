/** E2E: `npm run dev` alone gives an app whose page can create an account (findings register A1). */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { utimesSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { databaseReachable } from "../support/server.js";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const reachable = await databaseReachable();
const freePort = () => new Promise<number>((resolve) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as { port: number }; s.close(() => resolve(port)); }); });

describe.skipIf(!reachable)("E2E: one command starts the whole app", () => {
  let dev: ChildProcess | undefined;
  afterAll(() => {
    if (!dev?.pid) return;
    // Everything this test started, and nothing else.
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(dev.pid), "/T", "/F"]);
    else process.kill(-dev.pid);
  });

  it("the page's own address accepts a new account, and accounts are kept", async () => {
    const { NODE_ENV: _test, DATABASE_URL: _db, ...env } = process.env;
    dev = spawn(process.execPath, ["scripts/dev.mjs"], { cwd: ROOT, env: { ...env, PORT: String(await freePort()), NO_COLOR: "1" }, detached: process.platform !== "win32" });
    let output = "";
    dev.stdout!.on("data", (d: Buffer) => { output += d.toString(); });
    dev.stderr!.on("data", (d: Buffer) => { output += d.toString(); });

    const register = async () => {
      const page = /Local:\s+(http:\/\/localhost:\d+)/.exec(output)?.[1];
      if (!page) return 0;
      const body = JSON.stringify({ email: `e2e-dev-${randomUUID()}@example.com`, password: "a long enough password" });
      return fetch(`${page}/v1/auth/register`, { method: "POST", headers: { "content-type": "application/json" }, body }).then((r) => r.status, () => 0);
    };
    await expect.poll(register, { timeout: 90_000, interval: 1_000, message: "sign-up through the page" }).toBe(201);
    expect(output).toMatch(/kept in the local database/);

    // Someone is testing by hand: the server must not restart under them, not even when a file is touched.
    const now = new Date();
    utimesSync(join(ROOT, "apps/api/dist/main.js"), now, now);
    await new Promise((r) => setTimeout(r, 5_000));
    expect(output).not.toMatch(/Restarting/);
    expect(output.match(/DuniaLab API on/g)).toHaveLength(1);
    expect(await register()).toBe(201);
  }, 120_000);
});
