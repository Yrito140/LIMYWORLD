-- Users table compatible with SQLite
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    totp_token TEXT DEFAULT NULL,
    reg_date INTEGER NOT NULL,
    uuid TEXT UNIQUE DEFAULT NULL,
    premium_uuid TEXT DEFAULT NULL,
    login_ip TEXT DEFAULT NULL,
    login_date INTEGER DEFAULT NULL,
    issued_time INTEGER DEFAULT NULL,
    registration_ip TEXT DEFAULT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0, -- Boolean 0 or 1
    balance REAL NOT NULL DEFAULT 0.0,
    rank TEXT NOT NULL DEFAULT 'player',
    state TEXT DEFAULT NULL,
    playtime INTEGER NOT NULL DEFAULT 0,
    kills INTEGER NOT NULL DEFAULT 0,
    deaths INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'USER',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indices
CREATE INDEX IF NOT EXISTS idx_users_nickname ON users (nickname);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_uuid ON users (uuid);

-- User Sessions
CREATE TABLE IF NOT EXISTS user_sessions (
    id TEXT PRIMARY KEY, -- UUID string
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    ip_address TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Email Verifications
CREATE TABLE IF NOT EXISTS email_verifications (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Password Resets
CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Security Logs
CREATE TABLE IF NOT EXISTS security_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    ip_address TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    details TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    details TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- API Tokens
CREATE TABLE IF NOT EXISTS api_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    expires_at DATETIME DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Bans
CREATE TABLE IF NOT EXISTS bans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    expires_at DATETIME DEFAULT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- H2/LimboAuth compatibility VIEW named "AUTH" for SQLite
CREATE VIEW IF NOT EXISTS "AUTH" AS
SELECT
    nickname AS "NICKNAME",
    LOWER(nickname) AS "LOWERCASENICKNAME",
    password_hash AS "HASH",
    registration_ip AS "IP",
    totp_token AS "TOTPTOKEN",
    reg_date AS "REGDATE",
    uuid AS "UUID",
    premium_uuid AS "PREMIUMUUID",
    login_ip AS "LOGINIP",
    login_date AS "LOGINDATE",
    issued_time AS "ISSUEDTIME"
FROM users;

-- Instead of triggers for SQLite view "AUTH"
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
        password_hash = NEW."HASH",
        registration_ip = NEW."IP",
        totp_token = NEW."TOTPTOKEN",
        reg_date = NEW."REGDATE",
        uuid = NEW."UUID",
        premium_uuid = NEW."PREMIUMUUID",
        login_ip = NEW."LOGINIP",
        login_date = NEW."LOGINDATE",
        issued_time = NEW."ISSUEDTIME"
    WHERE LOWER(nickname) = LOWER(OLD."NICKNAME");
END;

CREATE TRIGGER IF NOT EXISTS auth_view_delete
INSTEAD OF DELETE ON "AUTH"
FOR EACH ROW
BEGIN
    DELETE FROM users WHERE LOWER(nickname) = LOWER(OLD."NICKNAME");
END;
