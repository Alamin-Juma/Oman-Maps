/** Which region atlases a build offers: of the countries of its packs, under the same approval rule as packs (pack-selection.ts). Pure. */
import type { RegionAtlas } from "@dunialab/content";
import type { PackSelectionOptions } from "./pack-selection.js";

export function selectAtlases(all: readonly RegionAtlas[], packs: readonly { country: string }[], { production, allowDraft }: PackSelectionOptions): RegionAtlas[] {
  const countries = new Set(packs.map((p) => p.country));
  return all.filter((a) => countries.has(a.country) && (a.review.status === "approved" || !production || allowDraft)).sort((a, b) => a.id.localeCompare(b.id, "en"));
}
