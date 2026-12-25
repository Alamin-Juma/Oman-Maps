/**
 * The build's pack selection: see validatedPacks() in vite.config.ts. Offered packs in full,
 * withheld packs by id only (findings register S1, CR2).
 */
declare module "virtual:dunialab-packs" {
  import type { PackSelection } from "./lib/pack-selection.js";
  const selection: PackSelection;
  export default selection;
}

/** Real river lines per offered pack id, decided by the build (vite.config.ts, lib/river-lines.ts). */
declare module "virtual:dunialab-river-lines" {
  const lines: Record<string, import("./lib/river-lines.js").RiverLines>;
  export default lines;
}
