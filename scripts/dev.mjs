/**
 * Starts everything needed to use the app: database (if Docker is running), API and web app.
 *
 *   npm run dev              on this computer
 *   npm run dev -- --phone   also for a phone on the same Wi-Fi (HTTPS)
 *
 * The API does not restart when code changes: someone may be testing by hand. To work on API code, use
 * `npm run dev:api` and `npm run dev:web` instead.
 *
 * Ctrl+C stops the API and the web app. The database keeps running: `npm run db:down` stops it.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import concurrently from "concurrently";
import { apiEnvironment, apiPort } from "./dev-plan.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const hasEnvFile = existsSync(new URL("../apps/api/.env", import.meta.url));
const phone = process.argv.includes("--phone");

const ownDatabase = hasEnvFile || Boolean(process.env.DATABASE_URL);
const databaseReady = !ownDatabase && spawnSync("docker", ["compose", "up", "-d", "--wait", "postgres"], { cwd: root, stdio: "ignore", timeout: 90_000 }).status === 0;
const plan = apiEnvironment({ databaseReady, hasEnvFile, env: process.env });
// A developer's own .env may set the port, so it is left alone.
const { port, note } = hasEnvFile ? { port: Number(process.env.PORT ?? 3000), note: null } : await apiPort({ env: process.env });
const apiUrl = `http://127.0.0.1:${port}`;
console.log(`\n  ${plan.note}\n${note ? `  ${note}\n` : ""}`);

const { result } = concurrently(
  [
    { name: "api", command: "npm run serve -w @dunialab/api", env: hasEnvFile ? plan.env : { ...plan.env, PORT: String(port) } },
    { name: "web", command: `npm run ${phone ? "dev:phone" : "dev"} -w @dunialab/web`, env: { DUNIALAB_API_URL: apiUrl } },
  ],
  { cwd: root, killOthersOn: ["failure", "success"], prefixColors: ["blue", "green"] },
);
result.catch(() => { process.exitCode = 1; });
