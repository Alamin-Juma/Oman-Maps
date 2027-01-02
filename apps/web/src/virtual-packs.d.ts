/**
 * The build's pack selection: see validatedPacks() in vite.config.ts. Offered packs in full,
 * withheld packs by id only (findings register S1, CR2).
 */
declare module "virtual:dunialab-packs" {
  import type { PackSelection } from "./lib/pack-selection.js";
  const selection: PackSelection;
  export default selection;
}

/** Recordings per offered pack id: `<line id>.<locale>` -> file name (vite.config.ts). */
declare module "virtual:dunialab-narration" {
  const clips: Record<string, Record<string, string>>;
  export default clips;
}

/** Real river lines per offered pack id, decided by the build (vite.config.ts, lib/river-lines.ts). */
declare module "virtual:dunialab-river-lines" {
  const lines: Record<string, import("./lib/river-lines.js").RiverLines>;
  export default lines;
}

/** Maps of a country's regions that this build offers; the words and outlines are fetched by `load` (vite.config.ts). */
declare module "virtual:dunialab-atlases" {
  import type { LocalizedText, RegionAtlas, RegionShapes } from "@dunialab/content";
  const atlases: { country: string; title: LocalizedText; load(): Promise<{ atlas: RegionAtlas; shapes: RegionShapes; water: { lakes: [number, number][][]; rivers: [number, number][][] } }> }[];
  export default atlases;
}
