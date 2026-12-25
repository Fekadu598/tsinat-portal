import { sql } from '@vercel/postgres';

let initPromise: Promise<void> | null = null;

export function hasPostgresConnection(): boolean {
  return Boolean(
    process.env.POSTGRES_URL?.trim() ||
      process.env.POSTGRES_URL_NON_POOLING?.trim()
  );
}

function isTransientPgError(error: unknown): boolean {
  const text = String(
    error instanceof Error
      ? `${error.message} ${(error as any).code || ''}`
      : error || ''
  );
  return /ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|connection terminated|Connection terminated|pool_timeout|57P01|57P02|57P03|53300|08006|08001|08003|bad connection|server closed/i.test(
    text
  );
}

// Retries transient cold-start / pooled connection errors with short backoff.
export async function withPgRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts - 1 || !isTransientPgError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function ensurePgSchema(): Promise<void> {
  if (!hasPostgresConnection()) {
    throw new Error(
      'POSTGRES_URL is not configured. Connect Vercel Postgres/Neon to this project and redeploy.'
    );
  }
  if (!initPromise) {
    initPromise = withPgRetry(async () => {
      await sql`CREATE TABLE IF NOT EXISTS portal_state (
        id INTEGER PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`;
      await sql`CREATE TABLE IF NOT EXISTS portal_files (
        id TEXT PRIMARY KEY,
        original_name TEXT NOT NULL,
        stored_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        uploaded_by_id TEXT NOT NULL,
        uploaded_at TEXT NOT NULL,
        content_base64 TEXT NOT NULL
      )`;
    }).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export { sql };
