/** Feature: a child can tap a place's name on the map, not only its symbol (findings register A9). */
import { readFileSync } from "node:fs";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { validatePack } from "@dunialab/content";

// The build supplies the list of packs; this feature is given its pack directly.
vi.mock("virtual:dunialab-packs", () => ({ default: [], packs: [], waiting: 0 }));
vi.mock("virtual:dunialab-river-lines", () => ({ default: {} }));

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const pack = validatePack(JSON.parse(read("packages/content/packs/kenya-explorer.json"))).pack!;

// Loaded by path: the web app's own type check covers the component; the root one cannot read its JSON and virtual files.
const component = new URL("../../../apps/web/src/components/KenyaMap.tsx", import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, "");
const { KenyaMap } = (await import(component)) as { KenyaMap: FunctionComponent<Record<string, unknown>> };

describe("Feature: tap a place by its name", () => {
  const svg = renderToStaticMarkup(createElement(KenyaMap, { pack, locale: "en", moment: null, selectedId: null, onFeatureTap: () => {} }));
  const names = [...svg.matchAll(/class="label"/g)].map((m) => m.index);
  const symbols = [...svg.matchAll(/class="hit"/g)].map((m) => m.index);

  it("Given the map, then every place has a name that accepts touches", () => {
    expect(names).toHaveLength(pack.features.length);
    const rule = /^\.label \{[^}]*\}/m.exec(read("apps/web/src/styles.css"))![0];
    expect(rule).not.toMatch(/pointer-events:\s*none/);
  });

  it("Given places close together, then no neighbour's unseen touch circle lies over a name", () => {
    expect(symbols).toHaveLength(pack.features.length);
    expect(Math.min(...names)).toBeGreaterThan(Math.max(...symbols));
  });
});
