import {
  createPostgresStorage,
  getPostgresStorage,
  PostgresStorageAdapter,
  resolvePostgresUrl,
} from "./postgres";
import {
  createSqliteStorage,
  getSqliteStorage,
  resolveDefaultDbPath,
  SqliteStorageAdapter,
} from "./sqlite";

export {
  createPostgresStorage,
  createSqliteStorage,
  getPostgresStorage,
  getSqliteStorage,
  PostgresStorageAdapter,
  resolveDefaultDbPath,
  resolvePostgresUrl,
  SqliteStorageAdapter,
};

export function isPostgresConfigured(): boolean {
  return resolvePostgresUrl() !== null;
}

export interface CreateStorageOptions {
  /** When explicitly provided (e.g. `--db=...` or unit tests), forces local SQLite. */
  dbPath?: string;
  postgresUrl?: string;
}

/**
 * Creates a fresh StorageAdapter instance.
 * Uses Neon/Postgres whenever `DATABASE_URL` / `POSTGRES_URL` is configured
 * (unless an explicit SQLite `dbPath` override is passed), falling back cleanly
 * to local SQLite (`node:sqlite`) for zero-config local execution.
 */
export function createStorage(
  options: CreateStorageOptions = {},
): { adapter: PostgresStorageAdapter | SqliteStorageAdapter; label: string } {
  if (options.dbPath) {
    const sqlite = createSqliteStorage(options.dbPath);
    return { adapter: sqlite, label: sqlite.dbPath };
  }
  const pgUrl = options.postgresUrl?.trim() || resolvePostgresUrl();
  if (pgUrl) {
    return {
      adapter: createPostgresStorage(pgUrl),
      label: "Postgres (DATABASE_URL)",
    };
  }
  const sqlite = createSqliteStorage();
  return { adapter: sqlite, label: sqlite.dbPath };
}

/**
 * Process-wide StorageAdapter singleton for Next.js App Router server routes.
 * Automatically selects Postgres on Vercel/hosted deployments and SQLite locally.
 */
export function getStorage(): PostgresStorageAdapter | SqliteStorageAdapter {
  if (isPostgresConfigured()) {
    return getPostgresStorage();
  }
  return getSqliteStorage();
}
