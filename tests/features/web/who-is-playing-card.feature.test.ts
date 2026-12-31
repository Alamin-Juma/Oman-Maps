/** Feature: the "Who is playing?" card (docs/briefs/shared-phone.md): what a child, or a screen reader, finds on it. */
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Family } from "../../../apps/web/src/lib/family.js";

const component = new URL("../../../apps/web/src/components/WhoIsPlaying.tsx", import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, "");
const { WhoIsPlaying } = (await import(component)) as { WhoIsPlaying: FunctionComponent<Record<string, unknown>> };

const saved = new Map<string, string>();
const family = new Family({ getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v), removeItem: (k) => void saved.delete(k) });
family.update([{ id: "a", nickname: "Amani", grade: 5, picturesTag: "1" }, { id: "b", nickname: "Baraka", grade: 4, picturesTag: "2" }]);
const card = (over: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(WhoIsPlaying, { family, locale: "en", asking: null, api: {}, onAsk: () => {}, onOpened: () => {}, ...over }));

describe("Feature: who is playing, on the screen", () => {
  it("asks in the chosen language, offers each child by name, and says playing without a name is fine", () => {
    const en = card({});
    expect(en).toContain("Who is playing?");
    expect(en).toContain("Amani");
    expect(en).toContain("Baraka");
    expect(en).toContain("without choosing a name");
    expect(card({ locale: "sw" })).toContain("Nani anacheza?");
  });

  it("then shows that child's twelve pictures, each with a name to listen to, and a way back and a way out", () => {
    const pad = card({ asking: "a" });
    expect(pad).toContain("Amani, tap your 3 pictures");
    expect(pad.match(/aria-pressed="false"/g)).toHaveLength(12);
    expect(pad).toContain('aria-label="lion"');
    expect(pad).toContain("Forgot the pictures?");
    expect(pad).toContain("Back");
    expect(pad).not.toContain("Baraka");
    expect(card({ asking: "a", locale: "sw" })).toContain('aria-label="simba"');
  });
});
