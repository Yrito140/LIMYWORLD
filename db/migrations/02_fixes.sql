-- ============================================================================
-- 02_fixes.sql — PostgreSQL schema fixes
-- Addresses audit findings:
--   1) Auto-update users.updated_at on UPDATE
--   2) Case-insensitive UNIQUE on users.nickname
--   3) Relax email regex TLD length from {2,4} to {2,63}
--   4) Introduce schema_migrations tracking table
--   5) Partial index on active, non-expired bans
-- ============================================================================

-- 1) Auto-update users.updated_at on UPDATE -------------------------------
CREATE OR REPLACE FUNCTION users_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION users_set_updated_at();

-- 2) Case-insensitive UNIQUE on users.nickname ---------------------------
-- Drop the auto-named column-level UNIQUE constraint (default name
-- <table>_<column>_key) and the redundant lookup index, then add a
-- case-insensitive UNIQUE index on LOWER(nickname).
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_nickname_key;
DROP INDEX IF EXISTS idx_users_nickname;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nickname_unique_ci
    ON users (LOWER(nickname));

-- 3) Relax email regex TLD length from {2,4} to {2,63} -------------------
ALTER TABLE users DROP CONSTRAINT IF EXISTS check_email_format;
ALTER TABLE users ADD CONSTRAINT check_email_format
    CHECK (email ~* '^[A-Za-z0-9._%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$');

-- 4) schema_migrations tracking table ------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5) Partial index on active, non-expired bans ---------------------------
CREATE INDEX IF NOT EXISTS idx_bans_active_not_expired
    ON bans (user_id)
    WHERE is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW());

-- Record this migration version ------------------------------------------
INSERT INTO schema_migrations (version) VALUES (2)
    ON CONFLICT (version) DO NOTHING;

-- ============================================================================
-- Note: Periodic cleanup of expired user_sessions rows
-- ----------------------------------------------------------------------------
-- The user_sessions table (see 01_init.sql) stores refresh-token metadata and
-- grows monotonically as users log in. Rows with expires_at < NOW() are no
-- longer valid and should be removed on a regular schedule to keep the table
-- size bounded and the idx_sessions_token_hash index lean.
--
-- Schedule this from an external job runner (cron / pg_cron / systemd timer),
-- for example once per hour:
--
--     DELETE FROM user_sessions WHERE expires_at < NOW();
--
-- This migration intentionally does not create a scheduled job here; the
-- deploy environment owns scheduling. Apply the DELETE via whichever
-- scheduler your platform exposes.
-- ============================================================================
