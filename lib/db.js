import pg from "pg";

const { Pool } = pg;
let pool;
let schemaReady;

export function getPool() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
  }
  return pool;
}

export async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const db = getPool();
      await db.query(`
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          google_sub TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          picture TEXT,
          role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
          plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','monthly','annual')),
          subscription_status TEXT NOT NULL DEFAULT 'inactive',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS usage_events (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL CHECK (event_type IN ('job_import','recruiter_search','email_draft')),
          metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS usage_events_user_created_idx ON usage_events(user_id, created_at DESC);
      `);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

export async function logUsage(userId, eventType, metadata = {}) {
  await ensureSchema();
  await getPool().query(
    "INSERT INTO usage_events (user_id, event_type, metadata) VALUES ($1, $2, $3::jsonb)",
    [userId, eventType, JSON.stringify(metadata)]
  );
}
