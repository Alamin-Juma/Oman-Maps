/** Feature: a child never waits more than about 3 seconds for an explanation to be checked (decision D9). */
import { expect, it, describe } from "vitest";
import type { ExplainTask } from "@dunialab/content";
import { CONFIG_DEFAULTS } from "@dunialab/api";
import { CHECK_WAIT_MS, DuniaApi } from "../../../apps/web/src/lib/api.js";

describe("Feature: checking an explanation online", () => {
  it("Given a connection that is on but never answers, Then the phone stops waiting after 3 seconds and checks by itself", async () => {
    const never: typeof fetch = (_url, init) => new Promise((_, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("stopped"))));
    const check = new DuniaApi("", () => "t", never).checkerFor("pack");
    const started = Date.now();
    await expect(check({ id: "t" } as ExplainTask, "an answer", "en", 1)).rejects.toThrow("stopped");
    expect(Date.now() - started).toBeLessThan(3_600);
    expect(CHECK_WAIT_MS).toBe(3_000);
  });

  it("Then the server gives up before the phone does, so no answer is paid for that nobody waits for", () => {
    expect(CONFIG_DEFAULTS.aiTimeoutMs).toBeLessThan(CHECK_WAIT_MS);
  });
});
