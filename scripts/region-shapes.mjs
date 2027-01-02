#!/usr/bin/env node
/**
 * Make the outlines of a region atlas: node scripts/region-shapes.mjs <atlas id>   (docs/briefs/region-atlas.md)
 * Reads the open boundary file the atlas names (downloaded once into .cache/geo/regions, and checked against its SHA-256)
 * and writes packages/content/atlases/shapes/<atlas id>.json. Generated: change the atlas or this script, never the output.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, quantile, simplify, sphericalTriangleArea } from "topojson-simplify";

const root = fileURLToPath(new URL("..", import.meta.url));
/** Steps across the whole map that corners are snapped to, so neighbours drawn apart by a few metres share their border. */
const GRID = 2e4;
/** Corners kept for all regions together: clear on a phone at the closest zoom, and a small download. */
const CORNERS = 2600;
/** Islands smaller than this are left out, unless they are all a region has. Square degrees; about 0.5 km2. */
const SMALLEST = 4e-5;
/** Two regions are neighbours when this much of their borders runs side by side: more than a corner. Degrees; about 3 km. */
const SHORTEST_BORDER = 0.03;
/** How far apart the same border may be drawn in the file. Degrees; about 1 km. */
const SAME_BORDER = 0.01;
const STEP = 0.005;

const round = (v) => Math.round(v * 1000) / 1000;
const area = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * y; }, 0)) / 2;
const ringsOf = ({ type, coordinates }) => (type === "Polygon" ? [coordinates] : coordinates).flat();

/** Which pairs of regions have borders that run side by side. */
function neighbourPairs(features) {
  const near = new Map(); // cell -> the regions with a border point there
  const cell = (x, y) => `${Math.floor(x / SAME_BORDER)},${Math.floor(y / SAME_BORDER)}`;
  const points = features.map(({ id, geometry }) => ({
    id,
    points: ringsOf(geometry).flatMap((ring) => ring.slice(1).flatMap(([x, y], i) => {
      const [a, b] = ring[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / STEP));
      return Array.from({ length: steps }, (_, k) => [a + ((x - a) * k) / steps, b + ((y - b) * k) / steps]);
    })),
  }));
  for (const { id, points: list } of points) for (const [x, y] of list) {
    const key = cell(x, y);
    if (!near.has(key)) near.set(key, new Set());
    near.get(key).add(id);
  }
  const pairs = new Map(); // "a b" -> the cells of a's border that touch b's
  for (const { id, points: list } of points) for (const [x, y] of list) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const other of near.get(cell(x + dx * SAME_BORDER, y + dy * SAME_BORDER)) ?? []) {
        if (other === id) continue;
        const pair = [id, other].sort().join(" ");
        if (!pairs.has(pair)) pairs.set(pair, { lon: [x, x], lat: [y, y] });
        const box = pairs.get(pair);
        box.lon = [Math.min(box.lon[0], x), Math.max(box.lon[1], x)];
        box.lat = [Math.min(box.lat[0], y), Math.max(box.lat[1], y)];
      }
    }
  }
  // Two that meet at a corner are close only near that corner.
  return [...pairs].filter(([, { lon, lat }]) => Math.hypot(lon[1] - lon[0], lat[1] - lat[0]) >= SHORTEST_BORDER + 4 * SAME_BORDER).map(([pair]) => pair.split(" "));
}

/** @param geojson the boundary file. @param idOf a feature's region id. */
export function regionShapes(geojson, idOf) {
  const topo = topology({ r: { type: "FeatureCollection", features: geojson.features.map((f) => ({ type: "Feature", id: idOf(f), properties: {}, geometry: f.geometry })) } }, GRID);
  const all = topo.objects.r;
  const regions = {};
  for (const g of all.geometries) regions[g.id] = { rings: [], neighbours: [] };
  for (const [a, b] of neighbourPairs(geojson.features.map((f) => ({ id: idOf(f), geometry: f.geometry })))) {
    regions[a].neighbours.push(b);
    regions[b].neighbours.push(a);
  }
  const weighted = presimplify(topo, sphericalTriangleArea);
  const corners = weighted.arcs.reduce((n, a) => n + a.length, 0);
  const small = simplify(weighted, quantile(weighted, Math.min(1, CORNERS / corners)));
  for (const f of feature(small, small.objects.r).features) {
    const rings = ringsOf(f.geometry)
      .map((ring) => ring.map(([x, y]) => [round(x), round(y)]).filter((p, i, r) => i === 0 || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1]))
      .filter((ring) => ring.length >= 4)
      .sort((a, b) => area(b) - area(a));
    regions[f.id].rings = rings.filter((ring, i) => i === 0 || area(ring) >= SMALLEST);
    regions[f.id].neighbours.sort();
  }
  return Object.fromEntries(Object.entries(regions).sort(([a], [b]) => (a < b ? -1 : 1)));
}

async function main(id) {
  const dir = join(root, "packages", "content", "atlases");
  const atlas = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8"));
  const cached = join(root, ".cache", "geo", "regions", `${atlas.source.sha256}.geojson`);
  if (!existsSync(cached)) {
    const response = await fetch(atlas.source.url);
    if (!response.ok) throw new Error(`${atlas.source.url}: HTTP ${response.status}`);
    mkdirSync(dirname(cached), { recursive: true });
    writeFileSync(cached, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(cached);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== atlas.source.sha256) throw new Error(`${cached} is not the file the atlas names (SHA-256 ${sha256}). Delete it to download it again.`);
  const idByName = new Map(atlas.regions.map((r) => [r.sourceName ?? r.name.en, r.id]));
  const regions = regionShapes(JSON.parse(bytes.toString("utf8")), (f) => {
    const name = f.properties[atlas.source.nameProperty];
    if (!idByName.has(name)) throw new Error(`The boundary file has "${name}", and no region of the atlas is called that (see sourceName).`);
    return idByName.get(name);
  });
  const out = join(dir, "shapes", `${id}.json`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify({ atlasId: id, sha256, regions })}\n`);
  console.log(`ok   ${out}  (${Object.keys(regions).length} regions, ${Object.values(regions).flatMap((r) => r.rings).flat().length} corners)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!process.argv[2]) {
    console.error("usage: region-shapes <atlas id>");
    process.exit(2);
  }
  await main(process.argv[2]);
}
