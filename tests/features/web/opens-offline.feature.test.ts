/**
 * Durable learning, Part C (docs/briefs/durable-learning.md, ADR-0011; findings register P2).
 *
 * After one online visit, the web app opens with no connection. The service worker precaches the app
 * shell (with the approved packs inside it), caches each 3D file when it is first viewed, and never
 * caches API calls: progress lives in the event queue. These are the rules it is built from.
 */
import { expect } from "vitest";
import { routeOf, shellFiles, shellVersion } from "../../../apps/web/src/lib/offline-shell.js";
import { feature, scenario } from "../support/gherkin.js";

const ORIGIN = "https://app.dunialab.example";
const BASE = "/";

feature("The web app opens offline after one visit", () => {
  scenario("the app shell is cached up front: page, scripts, styles; never source maps or 3D files", async ({ when, then }) => {
    let files: string[] = [];
    await when("the build lists what it produced", () => {
      files = shellFiles(["index.html", "assets/index-abc.js", "assets/index-abc.js.map", "assets/Viewer3D-def.js", "assets/index-ghi.css", "sw.js", "content-assets/ke.pack/3d/manifest.json"], BASE);
    });
    await then("the shell holds the page and its code, including the lazy 3D viewer code", () => {
      expect(files.sort()).toEqual(["/", "/assets/Viewer3D-def.js", "/assets/index-abc.js", "/assets/index-ghi.css", "/index.html"].sort());
    });
  });

  scenario("each build has its own cache, so an update replaces the old shell", async ({ then }) => {
    await then("the version follows the files' contents", () => {
      const v1 = shellVersion([{ path: "/assets/a.js", content: "one" }]);
      expect(shellVersion([{ path: "/assets/a.js", content: "one" }])).toBe(v1);
      expect(shellVersion([{ path: "/assets/a.js", content: "two" }])).not.toBe(v1);
    });
  });

  scenario("requests are routed: pages and shell files offline, 3D files cached on first view, the API never", async ({ then }) => {
    await then("each request goes the right way", () => {
      expect(routeOf(`${ORIGIN}/`, ORIGIN, BASE, "navigate")).toBe("page");
      expect(routeOf(`${ORIGIN}/?check=camera`, ORIGIN, BASE, "navigate")).toBe("page");
      expect(routeOf(`${ORIGIN}/assets/index-abc.js`, ORIGIN, BASE, "script")).toBe("shell");
      expect(routeOf(`${ORIGIN}/content-assets/ke.pack/3d/tiles/6/38/32/h.webp`, ORIGIN, BASE, "image")).toBe("3d");
      expect(routeOf("https://api.dunialab.example/v1/sync", ORIGIN, BASE, "")).toBe("network");
      expect(routeOf(`${ORIGIN}/v1/profiles`, ORIGIN, BASE, "")).toBe("network");
    });
  });
});
