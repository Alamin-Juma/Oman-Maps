import { connect } from "node:net";

/**
 * How `npm run dev` starts the API. Pure, so it can be tested.
 * With the local database, accounts survive a restart; without it the API keeps them in memory only.
 * A developer's own settings (shell or apps/api/.env) always win.
 */
export const LOCAL_DATABASE = "postgres://dunialab:dunialab@localhost:5433/dunialab";

export function apiEnvironment({ databaseReady, hasEnvFile, env }) {
  if (hasEnvFile || env.DATABASE_URL) return { env: {}, note: "Accounts: using your own API settings." };
  if (!databaseReady) return { env: {}, note: "Accounts: kept IN MEMORY and lost at every restart. Start Docker Desktop to keep them." };
  // Not a secret: the local database accepts connections from this computer only.
  const secret = env.JWT_SECRET ?? "local-dev-secret-not-for-real-use-0123456789";
  return { env: { DATABASE_URL: LOCAL_DATABASE, JWT_SECRET: secret }, note: "Accounts: kept in the local database." };
}

/** Does a program answer on this port of this computer? */
const inUse = (port) =>
  Promise.all(
    ["127.0.0.1", "::1"].map(
      (host) =>
        new Promise((resolve) => {
          const socket = connect({ port, host, timeout: 1000 });
          const done = (answer) => { socket.destroy(); resolve(answer); };
          socket.once("connect", () => done(true)).once("error", () => done(false)).once("timeout", () => done(false));
        }),
    ),
  ).then((answers) => answers.includes(true));

/** The API's port: the developer's own choice, or the first free one from the usual port up. */
export async function apiPort({ env, usual = 3000 }) {
  if (env.PORT) return { port: Number(env.PORT), note: null };
  for (let port = usual; port < usual + 20; port++) {
    if (!(await inUse(port))) return { port, note: port === usual ? null : `Port ${usual} is used by another program, so the API uses ${port}.` };
  }
  return { port: usual, note: null }; // the API itself says that the port is taken
}
