import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";

const WEB_ROOT = fileURLToPath(new URL("../../../apps/web", import.meta.url));

/** The development server, sending API calls to `apiUrl`. Its own cache: a developer's server may be running. */
export async function devServer(apiUrl: string): Promise<{ url: string; stop: () => Promise<void> }> {
  const cacheDir = mkdtempSync(join(tmpdir(), "dunialab-signin-"));
  const before = process.env.DUNIALAB_API_URL;
  process.env.DUNIALAB_API_URL = apiUrl;
  let server: ViteDevServer;
  try {
    server = await createServer({ root: WEB_ROOT, logLevel: "silent", cacheDir, server: { port: 0, host: "127.0.0.1", watch: null } });
  } finally {
    if (before === undefined) delete process.env.DUNIALAB_API_URL;
    else process.env.DUNIALAB_API_URL = before;
  }
  await server.listen();
  return {
    url: `http://127.0.0.1:${(server.httpServer!.address() as { port: number }).port}/`,
    stop: async () => {
      await server.close();
      rmSync(cacheDir, { recursive: true, force: true });
    },
  };
}
