import "server-only";

/** The migration name, exactly as scripts/migrate.mjs records it in schema_migrations. */
export const STUDIO_MIGRATION = "0002_studio.sql";

/**
 * A byte-for-byte copy of db/migrations/0002_studio.sql (tests/unit/studio-schema.test.ts fails if they drift).
 * Embedded because migration files are not part of the deployed server bundle.
 */
export const STUDIO_SQL = `-- Studio: visitor counts, site settings and the message inbox. Additive only.
-- The dashboard can apply this file itself (lib/studio/schema.ts holds a byte-for-byte copy, checked by a test).

-- One row per counted page view or named event. No IP address, no user agent, no cookie:
-- The visitor column is a truncated HMAC of (day in India time, IP, user agent) that changes every day.
CREATE TABLE IF NOT EXISTS portfolio_hits (
  id bigserial PRIMARY KEY,
  day date NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  path text NOT NULL CHECK (char_length(path) BETWEEN 1 AND 200),
  event text CHECK (event IS NULL OR event ~ '^[a-z][a-z0-9_]{0,31}$'),
  referrer text CHECK (referrer IS NULL OR char_length(referrer) <= 100),
  country text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  device text NOT NULL CHECK (device IN ('mobile', 'tablet', 'desktop')),
  visitor text NOT NULL CHECK (char_length(visitor) = 16)
);
-- Serves every dashboard range scan (by day) and the per-visitor daily cap (day, visitor).
CREATE INDEX IF NOT EXISTS portfolio_hits_day_visitor_idx ON portfolio_hits (day, visitor);
CREATE INDEX IF NOT EXISTS portfolio_hits_event_idx ON portfolio_hits (event, day) WHERE event IS NOT NULL;

-- Small things the owner can change without a deploy (availability, résumé file).
CREATE TABLE IF NOT EXISTS portfolio_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- The inbox: when a message was read. The list pages by id (the primary key); unread ones are counted often.
ALTER TABLE portfolio_contact_messages ADD COLUMN IF NOT EXISTS read_at timestamptz;
CREATE INDEX IF NOT EXISTS portfolio_contact_messages_unread_idx ON portfolio_contact_messages (id) WHERE read_at IS NULL;
`;
