import { defineConfig, loadEnv, type Plugin, type ResolvedConfig, type ProxyOptions } from "vite";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Assets3dManifest, judgeClips, SOUND_TYPES, validatePack, type ContentPack } from "@dunialab/content";
import { deploymentProblem, selectPacks } from "./src/lib/pack-selection.js";
import { riverLines, type RiverLines } from "./src/lib/river-lines.js";
import { serviceWorkerSource, shellFiles, shellVersion } from "./src/lib/offline-shell.js";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

/**
 * `npm run dev:phone` serves over HTTPS on the LAN so a real phone can open the camera:
 * browsers expose getUserMedia only in a secure context, and a LAN IP over plain HTTP is
 * not one (localhost is exempt). The certificate is self-signed, so the phone shows a
 * one-time warning to accept. Never used for the production build.
 */
const phone = process.env.DUNIALAB_HTTPS === "1";
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/** The content packs to build with. DUNIALAB_PACKS_DIR overrides it, for tests only. */
const PACKS_DIR = process.env.DUNIALAB_PACKS_DIR ?? join(repoRoot, "packages", "content", "packs");
const VIRTUAL_PACKS = "virtual:dunialab-packs";
const VIRTUAL_NARRATION = "virtual:dunialab-narration";
const VIRTUAL_RIVERS = "virtual:dunialab-river-lines";
/** Generated 3D assets. DUNIALAB_ASSETS_DIR overrides it, for tests only. */
const ASSETS_DIR = process.env.DUNIALAB_ASSETS_DIR ?? join(repoRoot, "content-assets");

/**
 * Every content pack, validated once by the build, never by the browser.
 *
 * The packs are fixed when the app is built, so validating them again on every page load only
 * shipped the validation library (zod) to every phone: about 29% of the first-load source, which
 * pushed the first load over its data budget. A pack that fails validation now FAILS THE BUILD,
 * with the reasons, instead of silently disappearing from the app.
 */
async function loadValidatedPacks(): Promise<ContentPack[]> {
  const packs: ContentPack[] = [];
  const problems: string[] = [];
  for (const file of (await readdir(PACKS_DIR)).filter((f) => f.endsWith(".json")).sort()) {
    const result = validatePack(JSON.parse(await readFile(join(PACKS_DIR, file), "utf8")));
    if (result.ok && result.pack) packs.push(result.pack);
    else problems.push(`${file}:\n  ${result.issues.join("\n  ")}`);
  }
  if (problems.length) throw new Error(`Invalid content pack(s); fix them or run "npm run validate:content":\n${problems.join("\n")}`);
  return packs;
}

/** True when the build explicitly allows draft packs (`VITE_ALLOW_DRAFT_CONTENT=true`, rehearsals and tests). */
function draftOptIn(config: ResolvedConfig): boolean {
  return loadEnv(config.mode, config.envDir || config.root, "VITE_").VITE_ALLOW_DRAFT_CONTENT === "true" || process.env.VITE_ALLOW_DRAFT_CONTENT === "true";
}

/**
 * The app's pack selection, decided by the build (findings register S1, CR2). Only the packs the
 * app offers are written into the bundle; a withheld draft ships as its id alone, so the app can say
 * truthfully that lessons are waiting for approval without carrying their content.
 */
function validatedPacks(): Plugin {
  const resolved = `\0${VIRTUAL_PACKS}`; // the \0 prefix marks a virtual module for Vite
  let production = false;
  let allowDraft = false;
  return {
    name: "dunialab-validated-packs",
    configResolved(config) {
      production = config.isProduction;
      allowDraft = draftOptIn(config);
      const env = { ...loadEnv(config.mode, config.envDir || config.root, "VITE_"), ...process.env };
      const problem = config.command === "build" ? deploymentProblem({ servingChildren: env.VITE_SERVING_CHILDREN === "true", allowDraft, apiUrl: env.VITE_API_URL }) : null;
      if (problem) throw new Error(problem);
    },
    resolveId: (id) => (id === VIRTUAL_PACKS ? resolved : undefined),
    async load(id) {
      if (id !== resolved) return undefined;
      for (const file of await readdir(PACKS_DIR)) if (file.endsWith(".json")) this.addWatchFile(join(PACKS_DIR, file));
      return `export default ${JSON.stringify(selectPacks(await loadValidatedPacks(), { production, allowDraft }))};`;
    },
  };
}

/** Recorded voices. DUNIALAB_RECORDINGS_DIR overrides the folder, for tests only. */
const RECORDINGS_DIR = process.env.DUNIALAB_RECORDINGS_DIR ?? join(repoRoot, "recordings");

/** The recordings a pack may play: of exactly its words, real sound, and within the data budget (docs/briefs/narration.md). */
async function usableClips(pack: ContentPack): Promise<Record<string, string>> {
  const dir = join(RECORDINGS_DIR, pack.id);
  const names = await readdir(dir).catch(() => [] as string[]);
  const { clips, problems } = judgeClips(pack, await Promise.all(names.filter((n) => !n.startsWith(".")).map(async (name) => ({ name, bytes: await readFile(join(dir, name)) }))));
  for (const problem of problems) console.warn(`[dunialab] ${pack.id}: ${problem}`);
  return clips;
}

/** Which lines of the offered packs have a voice. */
function narration(): Plugin {
  const resolved = `\0${VIRTUAL_NARRATION}`;
  let production = false;
  let allowDraft = false;
  return {
    name: "dunialab-narration",
    configResolved(config) {
      production = config.isProduction;
      allowDraft = draftOptIn(config);
    },
    resolveId: (id) => (id === VIRTUAL_NARRATION ? resolved : undefined),
    async load(id) {
      if (id !== resolved) return undefined;
      const all: Record<string, Record<string, string>> = {};
      for (const pack of selectPacks(await loadValidatedPacks(), { production, allowDraft }).packs) all[pack.id] = await usableClips(pack);
      return `export default ${JSON.stringify(all)};`;
    },
  };
}

/**
 * The real river lines for the 2D map, a few kB per pack, for the offered packs only. A pack without a valid
 * river file has none, and the map draws the pack's own simple path.
 */
function realRiverLines(): Plugin {
  const resolved = `\0${VIRTUAL_RIVERS}`;
  let production = false;
  let allowDraft = false;
  return {
    name: "dunialab-river-lines",
    configResolved(config) {
      production = config.isProduction;
      allowDraft = draftOptIn(config);
    },
    resolveId: (id) => (id === VIRTUAL_RIVERS ? resolved : undefined),
    async load(id) {
      if (id !== resolved) return undefined;
      const lines: Record<string, RiverLines> = {};
      for (const pack of selectPacks(await loadValidatedPacks(), { production, allowDraft }).packs) {
        const file = await readFile(join(ASSETS_DIR, pack.id, "3d", "rivers.json"), "utf8").then(JSON.parse).catch(() => null);
        lines[pack.id] = riverLines(file, pack);
      }
      return `export default ${JSON.stringify(lines)};`;
    },
  };
}

/**
 * Serves (dev) and copies (build) each pack's generated 3D files from content-assets/, and its recorded voices.
 * Only packs the app actually offers are included: in a production build that means approved
 * packs only, exactly as lib/packs.ts decides (findings register S1). Previews never ship.
 */
function contentAssets(): Plugin {
  let outDir: string;
  let base: string;
  let production = false;
  let allowDraft = false;
  async function files() {
    const root = ASSETS_DIR;
    const { packs } = selectPacks(await loadValidatedPacks(), { production, allowDraft });
    const offered = new Set(packs.map((p) => p.id));
    const allowed = new Map<string, string>();
    for (const pack of packs) for (const name of Object.values(await usableClips(pack))) allowed.set(`${pack.id}/audio/${name}`, join(RECORDINGS_DIR, pack.id, name));
    for (const dir of await readdir(root, { withFileTypes: true })) {
      if (!dir.isDirectory() || !offered.has(dir.name)) continue;
      const source = join(root, dir.name, "3d");
      try {
        const manifest = Assets3dManifest.parse(JSON.parse(await readFile(join(source, "manifest.json"), "utf8")));
        for (const path of ["manifest.json", ...manifest.files.filter((f) => f.role !== "preview").map((f) => f.path)]) {
          allowed.set(`${dir.name}/3d/${path}`, join(source, path));
        }
      } catch {
        // One incomplete or damaged pack folder must not stop the app or the other packs. The viewer
        // already treats a missing manifest as "3D unavailable" and keeps the 2D map (CR40, CR95).
        console.warn(`[dunialab] ${dir.name}: 3d/manifest.json is missing or invalid, so this pack ships without 3D. Run "npm run geo:build -- --pack ${dir.name}".`);
      }
    }
    return allowed;
  }
  return {
    name: "dunialab-content-assets",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      base = config.base;
      production = config.isProduction;
      allowDraft = draftOptIn(config);
    },
    async configureServer(server) {
      const allowed = await files();
      server.middlewares.use(async (req, res, next) => {
        const prefix = `${base}content-assets/`;
        const raw = req.url?.split("?")[0] ?? "";
        if (!raw.startsWith(prefix)) return next();
        let path: string;
        try { path = decodeURIComponent(raw.slice(prefix.length)); }
        catch { res.statusCode = 404; res.end(); return; }
        const source = !path.includes("..") && !path.includes("\\") && req.method === "GET" ? allowed.get(path) : undefined;
        if (!source) { res.statusCode = 404; res.end(); return; }
        try {
          const bytes = await readFile(source);
          res.setHeader("Content-Type", path.endsWith(".webp") ? "image/webp" : ((SOUND_TYPES as Record<string, string>)[path.slice(path.lastIndexOf(".") + 1)] ?? "application/json"));
          res.end(bytes);
        } catch (error) { next(error); }
      });
    },
    async writeBundle() {
      for (const [path, source] of await files()) {
        const target = join(outDir, "content-assets", path);
        await mkdir(dirname(target), { recursive: true });
        await copyFile(source, target);
      }
    },
  };
}

/**
 * Writes `sw.js`, the offline shell (ADR-0011), after a production build: every emitted file except
 * source maps is precached; the cache is versioned by the files' contents.
 */
function offlineShell(): Plugin {
  let production = false;
  let base = "/";
  let outDir = "";
  return {
    name: "dunialab-offline-shell",
    apply: "build",
    configResolved(config) {
      production = config.isProduction;
      base = config.base;
      outDir = resolve(config.root, config.build.outDir);
    },
    async writeBundle(_options, bundle) {
      if (!production) return;
      const emitted = Object.values(bundle).map((f) => ({ path: f.fileName, content: f.type === "chunk" ? f.code : f.source }));
      const version = shellVersion(emitted.filter((e) => !e.path.endsWith(".map")));
      await writeFile(join(outDir, "sw.js"), serviceWorkerSource({ version, files: shellFiles(emitted.map((e) => e.path), base), base }));
    },
  };
}

/** Development: send API calls to the local API, and answer plainly when it is not running. */
const apiProxy: ProxyOptions = {
  target: process.env.DUNIALAB_API_URL ?? "http://127.0.0.1:3000",
  configure: (proxy) => {
    proxy.on("error", (_error, _req, res) => {
      if (!("writeHead" in res) || res.headersSent) return;
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "the API is not running" }));
    });
  },
};

export default defineConfig({
  plugins: [react(), validatedPacks(), narration(), realRiverLines(), contentAssets(), offlineShell(), ...(phone ? [basicSsl()] : [])],
  server: { port: 5173, proxy: { "/v1": apiProxy }, ...(phone ? { host: true } : {}) },
  build: { target: "es2022", sourcemap: true },
  test: { include: ["test/**/*.test.ts"] },
} as Parameters<typeof defineConfig>[0]);
