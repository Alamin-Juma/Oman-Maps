import { describe, expect, it } from "vitest";
import { routeOf, serviceWorkerSource, shellFiles } from "../src/lib/offline-shell.js";

describe("offline shell (ADR-0011)", () => {
  it("routes under a base path, and treats other paths and origins as network", () => {
    const o = "https://x.example";
    expect(routeOf(`${o}/app/`, o, "/app/", "navigate")).toBe("page");
    expect(routeOf(`${o}/app/assets/a.js`, o, "/app/", "script")).toBe("shell");
    expect(routeOf(`${o}/other/assets/a.js`, o, "/app/", "script")).toBe("network");
    expect(routeOf("not a url", o, "/", "")).toBe("network");
  });

  it("lists shell files under the base path", () => {
    expect(shellFiles(["index.html", "assets/a.js"], "/app/").sort()).toEqual(["/app/", "/app/assets/a.js", "/app/index.html"]);
  });

  it("generates a worker that runs, precaches the files on install and serves pages offline", async () => {
    const src = serviceWorkerSource({ version: "v1", files: ["/", "/index.html", "/assets/a.js"], base: "/" });
    const handlers = new Map<string, (event: unknown) => void>();
    const store = new Map<string, Map<string, string>>();
    const cacheOf = (name: string) => {
      if (!store.has(name)) store.set(name, new Map());
      const m = store.get(name)!;
      const key = (r: unknown) => (typeof r === "string" ? r : (r as { url: string }).url).replace("https://x.example", "").split("?")[0]!;
      return {
        addAll: async (files: string[]) => files.forEach((f) => m.set(f, `cached:${f}`)),
        match: async (r: unknown) => m.get(key(r)),
        put: async (r: unknown, v: string) => void m.set(key(r), v),
      };
    };
    const caches = { open: async (n: string) => cacheOf(n), keys: async () => [...store.keys()], delete: async (n: string) => store.delete(n) };
    const self = {
      location: { origin: "https://x.example" },
      addEventListener: (type: string, fn: (event: unknown) => void) => handlers.set(type, fn),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };
    const offlineFetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    new Function("self", "caches", "fetch", src)(self, caches, offlineFetch);

    let installed: Promise<unknown> = Promise.resolve();
    handlers.get("install")!({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    await installed;
    expect([...store.get("dunialab-shell-v1")!.keys()].sort()).toEqual(["/", "/assets/a.js", "/index.html"]);

    let answer: Promise<unknown> = Promise.resolve();
    handlers.get("fetch")!({
      request: { method: "GET", url: "https://x.example/?check=camera", mode: "navigate", destination: "document" },
      respondWith: (p: Promise<unknown>) => (answer = p),
    });
    expect(await answer).toBe("cached:/");
  });
});
