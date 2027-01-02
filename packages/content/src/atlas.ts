/**
 * Region atlas: a map of a country's regions that a child taps to learn about (docs/briefs/region-atlas.md).
 * What a region is called is content, so another country is a content drop. The outlines are generated
 * (scripts/region-shapes.mjs) and live in a file of their own. Pure.
 */
import { z } from "zod";
import { LocalizedText, ReviewStatus } from "./schema.js";

const Id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "ids are lowercase kebab case");
const LonLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const Sha256 = z.string().regex(/^[0-9a-f]{64}$/, "a SHA-256 in lower-case hex");

export const AtlasRegion = z.object({
  id: Id,
  /** The official number of the region. */
  number: z.number().int().positive(),
  name: LocalizedText,
  /** Its name in the boundary file, when that is not the English name. */
  sourceName: z.string().min(1).optional(),
  town: z.object({ name: LocalizedText, at: LonLat }),
  about: z.array(LocalizedText).min(1).max(3),
  /** The value of each of the atlas's figures. */
  figures: z.record(Id, z.number().positive()).optional(),
  /** What there is to learn here, for each of the atlas's topics. */
  topics: z.record(Id, z.array(LocalizedText).min(1).max(4)).optional(),
});
export type AtlasRegion = z.infer<typeof AtlasRegion>;

export const RegionAtlas = z.object({
  schemaVersion: z.literal(1),
  id: Id,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  country: z.string().regex(/^[A-Z]{2}$/, "an upper-case ISO 3166-1 alpha-2 code"),
  /** The button and the heading. */
  title: LocalizedText,
  /** What one region is called. */
  unit: LocalizedText,
  /** What its main town is called. */
  townLabel: LocalizedText,
  review: z.object({ status: ReviewStatus, reviewedBy: z.string().nullable(), notes: z.string().optional() }),
  /** The open boundary file the outlines are made from. */
  source: z.object({
    name: z.string().min(1),
    licence: z.string().min(1),
    url: z.string().startsWith("https://"),
    sha256: Sha256,
    nameProperty: z.string().min(1),
  }),
  /** Numbers every region has, such as its size, each with the source it was copied from. */
  figures: z.array(z.object({
    id: Id, label: LocalizedText, unit: z.object({ en: z.string(), sw: z.string() }),
    source: z.object({ name: z.string().min(1), url: z.string().startsWith("https://") }),
  })).max(6).optional(),
  /** Numbers worked out from two figures, such as people for each square kilometre. */
  ratios: z.array(z.object({ id: Id, label: LocalizedText, unit: z.object({ en: z.string(), sw: z.string() }), of: Id, per: Id })).max(3).optional(),
  /** What every region has words about, in this order. */
  topics: z.array(z.object({ id: Id, title: LocalizedText, /** A small picture beside the title. */ icon: z.string().max(8).optional(), /** Its words are clues in "which region am I?". */ clue: z.boolean().optional() })).max(10).optional(),
  regions: z.array(AtlasRegion).min(1).max(200),
});
export type RegionAtlas = z.infer<typeof RegionAtlas>;

export const RegionShapes = z.object({
  atlasId: Id,
  /** The boundary file these were made from. */
  sha256: Sha256,
  regions: z.record(Id, z.object({
    /** Outlines and holes, each closed. What lies inside an odd number of rings is inside the region. */
    rings: z.array(z.array(LonLat).min(4)).min(1),
    neighbours: z.array(Id),
  })),
});
export type RegionShapes = z.infer<typeof RegionShapes>;

function inRing([x, y]: readonly [number, number], ring: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The region a place lies in, or null. */
export function regionAt(shapes: RegionShapes, at: readonly [number, number]): string | null {
  for (const [id, { rings }] of Object.entries(shapes.regions)) if (rings.filter((r) => inRing(at, r)).length % 2 === 1) return id;
  return null;
}

export interface ShownFigure { id: string; label: LocalizedText; unit: { en: string; sw: string } }
/** Every number to show about a region: those copied from a source, then those worked out from them. */
export const allFigures = (atlas: RegionAtlas): ShownFigure[] => [...(atlas.figures ?? []), ...(atlas.ratios ?? [])];

export function figureValue(atlas: RegionAtlas, figureId: string, regionId: string): number {
  const own = atlas.regions.find((r) => r.id === regionId)?.figures ?? {};
  const ratio = atlas.ratios?.find((r) => r.id === figureId);
  return ratio ? (own[ratio.of] ?? 0) / (own[ratio.per] ?? 1) : (own[figureId] ?? 0);
}

/** A region's place when the largest is first; equal figures share a place. */
export function rankOf(atlas: RegionAtlas, figureId: string, regionId: string): number {
  const own = figureValue(atlas, figureId, regionId);
  return 1 + atlas.regions.filter((r) => figureValue(atlas, figureId, r.id) > own).length;
}

const CLUES = 2;
/** The words about a region that do not give away its name or its town, in any language. The last topics are the most telling, so they come first. */
export function cluesOf(atlas: RegionAtlas, regionId: string): LocalizedText[] {
  const region = atlas.regions.find((r) => r.id === regionId)!;
  const names = [region.name, region.town.name].flatMap((n) => [n.en, n.sw]);
  const telling = [...names, ...names.flatMap((n) => n.split(/[\s-]+/)).filter((w) => w.length >= 4)]; // with its capital: "river" is no name
  const givesAway = (text: string) => telling.some((w) => ` ${text.replace(/[^\p{L}\p{N}'-]+/gu, " ")} `.includes(` ${w} `));
  const topics = (atlas.topics ?? []).filter((t) => t.clue).reverse();
  return [...topics.flatMap((t) => region.topics?.[t.id] ?? []), ...region.about].filter((w) => !givesAway(w.en) && !givesAway(w.sw));
}

export interface AtlasValidation {
  ok: boolean;
  atlas?: RegionAtlas;
  shapes?: RegionShapes;
  issues: { path: string; message: string }[];
}

export function validateAtlas(atlasInput: unknown, shapesInput: unknown): AtlasValidation {
  const a = RegionAtlas.safeParse(atlasInput);
  const s = RegionShapes.safeParse(shapesInput);
  const unreadable = [...(a.error?.issues ?? []), ...(s.error?.issues ?? [])].map((i) => ({ path: i.path.join("."), message: i.message }));
  if (!a.success || !s.success) return { ok: false, issues: unreadable };
  const atlas = a.data;
  const shapes = s.data;
  const issues: AtlasValidation["issues"] = [];
  const err = (path: string, message: string) => issues.push({ path, message });

  if (shapes.atlasId !== atlas.id || shapes.sha256 !== atlas.source.sha256) {
    err("shapes", `made for another atlas or boundary file; run "node scripts/region-shapes.mjs ${atlas.id}"`);
  }
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const figureIds = (atlas.figures ?? []).map((f) => f.id);
  for (const { id, of, per } of atlas.ratios ?? []) {
    if (allFigures(atlas).filter((f) => f.id === id).length > 1) err("ratios", `"${id}" is used twice`);
    for (const needed of [of, per]) if (!figureIds.includes(needed)) err("ratios", `"${id}" needs the figure "${needed}", which the atlas does not list`);
  }
  for (const r of atlas.regions) {
    if (ids.has(r.id)) err("regions", `duplicate id "${r.id}"`);
    if (numbers.has(r.number)) err("regions", `number ${r.number} is used twice`);
    ids.add(r.id);
    numbers.add(r.number);
    if (atlas.topics?.some((t) => t.clue) && cluesOf(atlas, r.id).length < CLUES) err(`regions.${r.id}`, `"${r.id}" needs two clues that do not say its name or its town`);
    const lists = [
      { wanted: atlas.topics, has: r.topics, one: "words for" },
      { wanted: atlas.figures, has: r.figures, one: "figure" },
    ];
    for (const { wanted = [], has = {}, one } of lists) {
      for (const w of wanted) if (!Object.hasOwn(has, w.id)) err(`regions.${r.id}`, `"${r.id}" has no ${one} "${w.id}"`);
      for (const id of Object.keys(has)) if (!wanted.some((w) => w.id === id)) err(`regions.${r.id}`, `"${r.id}" has ${one === "figure" ? "a figure" : one} "${id}", which the atlas does not list`);
    }
    if (!Object.hasOwn(shapes.regions, r.id)) err(`regions.${r.id}`, `"${r.id}" has no outline`);
    else if (regionAt(shapes, r.town.at) !== r.id) err(`regions.${r.id}.town`, `the town is not inside "${r.id}"`);
  }
  for (const [id, { neighbours }] of Object.entries(shapes.regions)) {
    if (!ids.has(id)) err("shapes", `"${id}" has an outline but no entry`);
    for (const n of neighbours) {
      if (n === id || !shapes.regions[n]?.neighbours.includes(id)) err(`shapes.${id}`, `"${id}" says "${n}" is a neighbour, and "${n}" does not`);
    }
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, atlas, shapes, issues };
}
