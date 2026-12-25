import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentFingerprint, reviewSheetHtml, validatePack, type ContentPack } from "../src/index.js";

const pack = validatePack(JSON.parse(readFileSync(new URL("../packs/kenya-explorer.json", import.meta.url), "utf8"))).pack!;

describe("the teacher's review sheet", () => {
  it("shows content as text, never as markup", () => {
    const odd: ContentPack = structuredClone(pack);
    odd.missions[0]!.title.en = `<img src=x onerror="alert(1)"> & 'more'`;
    const html = reviewSheetHtml(odd);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;more&#39;");
  });

  it("numbers questions as mission.question and names the map answer in both languages", () => {
    const html = reviewSheetHtml(pack);
    expect(html).toContain("4.1");
    expect(html).toMatch(/Mount Kenya<\/td><td lang="sw">.*Mlima Kenya/);
  });

  it("a fingerprint does not depend on the order of keys", () => {
    const reversed = Object.fromEntries(Object.entries(pack).reverse()) as unknown as ContentPack;
    expect(contentFingerprint(reversed)).toBe(contentFingerprint(pack));
    expect(contentFingerprint(pack)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{8}$/);
  });

  it("a finished lesson says it is approved; a draft says it must not be used with children", () => {
    expect(reviewSheetHtml(pack)).toContain("not yet approved for children");
    expect(reviewSheetHtml({ ...pack, review: { status: "approved", reviewedBy: "A teacher" } })).not.toContain("not yet approved for children");
  });
});
