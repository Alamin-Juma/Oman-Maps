/** Feature: `npm run dev` starts an app a parent can sign in to, and says whether accounts will be kept. */
import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script without types
import { apiEnvironment, LOCAL_DATABASE } from "../../../scripts/dev-plan.mjs";
import { loadConfig } from "../../../apps/api/src/config.js";

describe("Feature: one command starts the whole app", () => {
  it("Given the local database, then accounts are kept and the API accepts the settings", () => {
    const plan = apiEnvironment({ databaseReady: true, hasEnvFile: false, env: {} });
    expect(plan.note).toMatch(/kept in the local database/);
    expect(loadConfig(plan.env).databaseUrl).toBe(LOCAL_DATABASE);
  });
  it("Given no database, then the app still starts and says that accounts will be lost", () => {
    const plan = apiEnvironment({ databaseReady: false, hasEnvFile: false, env: {} });
    expect(plan.note).toMatch(/IN MEMORY and lost/);
    expect(loadConfig(plan.env).databaseUrl).toBeUndefined();
  });
  it("Given a developer's own settings, then they are left alone", () => {
    expect(apiEnvironment({ databaseReady: false, hasEnvFile: true, env: {} }).env).toEqual({});
    expect(apiEnvironment({ databaseReady: false, hasEnvFile: false, env: { DATABASE_URL: "postgres://mine" } }).env).toEqual({});
  });
});
