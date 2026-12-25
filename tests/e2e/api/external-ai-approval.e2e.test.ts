import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { expect, it } from "vitest";
import { call, databaseReachable, startApi, type RunningApi } from "../support/server.js";

const usesExternalApi = Boolean(process.env.E2E_API_URL);
const reachable = !usesExternalApi && await databaseReachable();

it.skipIf(!reachable)("external AI approval gates real provider requests (CR96; requires a locally spawned API)", async () => {
  const apiKey = "synthetic-e2e-key";
  const requests: Array<{ method?: string; path?: string; authorization?: string }> = [];
  const stub = createServer((req, res) => {
    requests.push({ method: req.method, path: req.url, authorization: req.headers.authorization });
    req.resume();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      type: "message",
      role: "assistant",
      stop_reason: "end_turn",
      content: [{
        type: "text",
        text: JSON.stringify({ verdict: "meets", criteriaMet: ["height", "cooler"], hintId: null, confidence: 0.99, unsafe: false }),
      }],
    }));
  });
  stub.listen(0, "127.0.0.1");
  await once(stub, "listening");
  let api: RunningApi | undefined;

  try {
    const provider = { url: `http://127.0.0.1:${(stub.address() as { port: number }).port}`, apiKey };
    api = await startApi(provider);
    const reg = await call<{ token: string }>(api.url, "POST", "/v1/auth/register", {
      email: `e2e-${randomUUID()}@example.com`,
      password: "a long enough password",
    });
    expect(reg.status).toBe(201);
    const token = reg.body.token;
    const consent = await call(api.url, "POST", "/v1/consents", { policyVersion: "2026-11", accepted: true }, token);
    expect(consent.status).toBe(201);

    const explanation = {
      packId: "ke.g5.sst.kenya-explorer",
      taskId: "m4-t4-explain",
      answer: "Mount Kenya is high up so it is colder than Mombasa at the coast",
      locale: "en",
    };
    const held = await call(api.url, "POST", "/v1/explanations/check", explanation, token);
    expect(held.status).toBe(200);
    expect(held.body).toMatchObject({ outcome: "accepted", checkedBy: "local" });
    expect(requests).toEqual([]);

    await api.stop();
    api = await startApi({ ...provider, approved: true });
    const approved = await call(api.url, "POST", "/v1/explanations/check", explanation, token);
    expect(approved.status).toBe(200);
    expect(approved.body).toMatchObject({ outcome: "accepted", checkedBy: "ai" });
    expect(requests).toEqual([{ method: "POST", path: expect.stringMatching(/^\/v1\/messages(?:\?|$)/), authorization: `Bearer ${apiKey}` }]);
  } finally {
    try {
      await api?.stop();
    } finally {
      await new Promise<void>((resolve, reject) => stub.close((err) => err ? reject(err) : resolve()));
    }
  }
}, 60_000);
