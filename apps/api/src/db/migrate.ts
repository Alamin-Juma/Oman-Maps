/** Apply SQL migrations from apps/api/drizzle. Usage: npm run db:migrate -w @dunialab/api */
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url));

/** Any fixed number, the same in every process. */
const MIGRATION_LOCK = 70_427_001;

export async function runMigrations(databaseUrl: string): Promise<void> {
  // One connection: the lock belongs to it, and is released with it even if this process stops half-way.
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    // Processes starting together take turns; the later ones find nothing left to do (finding A6).
    await pool.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_DIR });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set");
    process.exit(2);
  }
  await runMigrations(url);
  console.log("migrations applied");
}
