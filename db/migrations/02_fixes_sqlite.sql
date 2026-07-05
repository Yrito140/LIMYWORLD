-- ============================================================================
-- 02_fixes_sqlite.sql — SQLite-compatible fixes mirroring 02_fixes.sql
-- ============================================================================

-- 2) Case-insensitive UNIQUE on users.nickname ---------------------------
-- SQLite has no ALTER TABLE DROP CONSTRAINT, so rebuild the users table
-- without the column-level UNIQUE on nickname, then add a CI UNIQUE index.
-- The "AUTH" view and its INSTEAD OF triggers bind to the users table by
-- schema-load-time reference, so they must be dropped before DROP TABLE
-- users (the RENAME otherwise fails with "no such table: main.users") and
-- recreated after the rebuild.
PRAGMA foreign_keys = OFF;

DROP TRIGGER IF EXISTS auth_view_insert;
DROP TRIGGER IF EXISTS auth_view_update;
DROP TRIGGER IF EXISTS auth_view_delete;
DROP VIEW    IF EXISTS "AUTH";

DROP TABLE IF EXISTS users_new;
CREATE TABLE users_new (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname        TEXT NOT NULL,
    email           TEXT UNIQUE,
    password_hash   TEXT NOT NULL,
    totp_token      TEXT DEFAULT NULL,
    reg_date        INTEGER NOT NULL,
    uuid            TEXT UNIQUE DEFAULT NULL,
    premium_uuid    TEXT DEFAULT NULL,
    login_ip        TEXT DEFAULT NULL,
    login_date      INTEGER DEFAULT NULL,
    issued_time     INTEGER DEFAULT NULL,
    registration_ip TEXT DEFAULT NULL,
    email_verified  INTEGER NOT NULL DEFAULT 0,
    balance         REAL    NOT NULL DEFAULT 0.0,
    rank            TEXT    NOT NULL DEFAULT 'player',
    state           TEXT    DEFAULT NULL,
    playtime        INTEGER NOT NULL DEFAULT 0,
    kills           INTEGER NOT NULL DEFAULT 0,
    deaths          INTEGER NOT NULL DEFAULT 0,
    role            TEXT    NOT NULL DEFAULT 'USER',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO users_new (
    id, nickname, email, password_hash, totp_token, reg_date, uuid,
    premium_uuid, login_ip, login_date, issued_time, registration_ip,
    email_verified, balance, rank, state, playtime, kills, deaths,
    role, created_at, updated_at
)
SELECT
    id, nickname, email, password_hash, totp_token, reg_date, uuid,
    premium_uuid, login_ip, login_date, issued_time, registration_ip,
    email_verified, balance, rank, state, playtime, kills, deaths,
    role, created_at, updated_at
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

PRAGMA foreign_keys = ON;

-- Recreate the original lookup indices
CREATE INDEX IF NOT EXISTS idx_users_nickname ON users (nickname);
CREATE INDEX IF NOT EXISTS idx_users_email    ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_uuid     ON users (uuid);

-- Case-insensitive UNIQUE on nickname (replaces the dropped column UNIQUE)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_nickname_unique_ci
    ON users (LOWER(nickname));

-- Recreate the AUTH view and its INSTEAD OF triggers (identical to init)
CREATE VIEW IF NOT EXISTS "AUTH" AS
SELECT
    nickname        AS "NICKNAME",
    LOWER(nickname) AS "LOWERCASENICKNAME",
    password_hash   AS "HASH",
    registration_ip AS "IP",
    totp_token      AS "TOTPTOKEN",
    reg_date        AS "REGDATE",
    uuid            AS "UUID",
    premium_uuid    AS "PREMIUMUUID",
    login_ip        AS "LOGINIP",
    login_date      AS "LOGINDATE",
    issued_time     AS "ISSUEDTIME"
FROM users;

CREATE TRIGGER IF NOT EXISTS auth_view_insert
INSTEAD OF INSERT ON "AUTH"
FOR EACH ROW
BEGIN
    INSERT INTO users (
        nickname, password_hash, registration_ip, totp_token,
        reg_date, uuid, premium_uuid, login_ip, login_date, issued_time
    ) VALUES (
        NEW."NICKNAME", NEW."HASH", NEW."IP", NEW."TOTPTOKEN",
        NEW."REGDATE", NEW."UUID", NEW."PREMIUMUUID", NEW."LOGINIP", NEW."LOGINDATE", NEW."ISSUEDTIME"
    );
END;

CREATE TRIGGER IF NOT EXISTS auth_view_update
INSTEAD OF UPDATE ON "AUTH"
FOR EACH ROW
BEGIN
    UPDATE users SET
        password_hash   = NEW."HASH",
        registration_ip = NEW."IP",
        totp_token      = NEW."TOTPTOKEN",
        reg_date        = NEW."REGDATE",
        uuid            = NEW."UUID",
        premium_uuid    = NEW."PREMIUMUUID",
        login_ip        = NEW."LOGINIP",
        login_date      = NEW."LOGINDATE",
        issued_time     = NEW."ISSUEDTIME"
    WHERE LOWER(nickname) = LOWER(OLD."NICKNAME");
END;

CREATE TRIGGER IF NOT EXISTS auth_view_delete
INSTEAD OF DELETE ON "AUTH"
FOR EACH ROW
BEGIN
    DELETE FROM users WHERE LOWER(nickname) = LOWER(OLD."NICKNAME");
END;

-- 1) Auto-update users.updated_at on UPDATE -------------------------------
-- SQLite does not support direct NEW.column assignment in BEFORE triggers,
-- so we use AFTER UPDATE + recursive-safe UPDATE. RECURSIVE_TRIGGERS is OFF
-- by default, so the inner UPDATE will not re-fire this trigger.
-- MUST be created after the table rebuild above (DROP TABLE drops triggers).
DROP TRIGGER IF EXISTS trg_users_updated_at;
CREATE TRIGGER trg_users_updated_at AFTER UPDATE ON users
BEGIN
    UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;

-- 3) Email regex ---------------------------------------------------------
-- SQLite has no native regex engine, so rely on application-layer
-- validation. No CHECK constraint is added here.

-- 4) schema_migrations tracking table ------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5) Partial index on active, non-expired bans ---------------------------
-- SQLite forbids non-deterministic functions (e.g. CURRENT_TIMESTAMP) in
-- partial-index WHERE clauses, so the time check is left to query time.
-- The deterministic is_active=1 predicate still gives a tight, small index.
CREATE INDEX IF NOT EXISTS idx_bans_active_not_expired
    ON bans (user_id) WHERE is_active = 1;

-- Record this migration version ------------------------------------------
INSERT OR IGNORE INTO schema_migrations (version) VALUES (2);

-- ============================================================================
-- Note: Periodic cleanup of expired user_sessions rows
-- ----------------------------------------------------------------------------
-- The user_sessions table (see 01_init_sqlite.sql) stores refresh-token
-- metadata and grows monotonically as users log in. Rows with
-- expires_at < CURRENT_TIMESTAMP are no longer valid and should be removed on
-- a regular schedule to keep the table size bounded and the
-- idx_sessions_token_hash index lean.
--
-- Schedule this from an external job runner (cron / systemd timer / host
-- scheduler), for example once per hour:
--
--     DELETE FROM user_sessions WHERE expires_at < CURRENT_TIMESTAMP;
--
-- This migration intentionally does not create a scheduled job here; the
-- deploy environment owns scheduling. Apply the DELETE via whichever
-- scheduler your platform exposes.
-- ============================================================================
