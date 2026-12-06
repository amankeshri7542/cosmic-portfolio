import "server-only";
import { hasDatabase, sql } from "../db";
import { STUDIO_MIGRATION, STUDIO_SQL } from "./schema";

/** Same key as scripts/migrate.mjs, so the script and the dashboard never apply a migration at the same time. */
const MIGRATION_LOCK = 7479;
const NEGATIVE_TTL_MS = 30_000;

let readyCache: { ready: boolean; at: number } | null = null;

export type SetupStatus = { database: boolean; ready: boolean; recorded: boolean; migration: string };

type Tx = ReturnType<typeof sql>; // a transaction offers the same tagged-template calls

async function probe(db: Tx = sql()) {
  const [row] = await db<{ hits: boolean; settings: boolean; read_at: boolean; migrations: boolean }[]>`
    SELECT to_regclass('public.portfolio_hits') IS NOT NULL AS hits,
           to_regclass('public.portfolio_settings') IS NOT NULL AS settings,
           EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'public' AND table_name = 'portfolio_contact_messages' AND column_name = 'read_at') AS read_at,
           to_regclass('public.schema_migrations') IS NOT NULL AS migrations`;
  let recorded = false;
  if (row.migrations) {
    const r = await db<{ n: number }[]>`SELECT count(*)::int AS n FROM schema_migrations WHERE name = ${STUDIO_MIGRATION}`;
    recorded = r[0].n > 0;
  }
  return { ready: row.hits && row.settings && row.read_at, recorded };
}

/** Full status for the dashboard (never cached). */
export async function setupStatus(): Promise<SetupStatus> {
  if (!hasDatabase()) return { database: false, ready: false, recorded: false, migration: STUDIO_MIGRATION };
  const { ready, recorded } = await probe();
  readyCache = { ready, at: Date.now() };
  return { database: true, ready, recorded, migration: STUDIO_MIGRATION };
}

/**
 * Whether the studio tables exist. Public paths call this before touching them, so until setup is done
 * the feature is simply off. A positive answer is kept for the life of the process; a negative one for 30 s.
 * Never throws.
 */
export async function studioReady(): Promise<boolean> {
  if (!hasDatabase()) return false;
  if (readyCache && (readyCache.ready || Date.now() - readyCache.at < NEGATIVE_TTL_MS)) return readyCache.ready;
  try {
    const { ready } = await probe();
    readyCache = { ready, at: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

/** Forget the cached answer (tests, and after setup runs). */
export function resetStudioReady() {
  readyCache = null;
}

/**
 * Applies 0002_studio.sql exactly as scripts/migrate.mjs would: under the same advisory lock, in one
 * transaction, then records the name in schema_migrations. Safe to call twice.
 */
export async function applyStudioSetup(): Promise<{ applied: boolean }> {
  let applied = false;
  await sql().begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(${MIGRATION_LOCK})`;
    await tx`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    const { ready, recorded } = await probe(tx as unknown as Tx);
    // The SQL is idempotent (IF NOT EXISTS throughout), so a half-finished earlier state is repaired too.
    if (!ready) await tx.unsafe(STUDIO_SQL);
    if (!recorded) await tx`INSERT INTO schema_migrations (name) VALUES (${STUDIO_MIGRATION})`;
    applied = !ready || !recorded;
  });
  resetStudioReady();
  return { applied };
}

/** True for "relation/column does not exist" errors: the feature is not set up yet. */
export function isMissingSchema(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "42P01" || code === "42703";
}
