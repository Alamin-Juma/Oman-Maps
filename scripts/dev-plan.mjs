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
