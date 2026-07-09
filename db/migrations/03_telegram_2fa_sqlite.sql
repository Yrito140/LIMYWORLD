-- Migration 03: Telegram Bot & 2FA (SQLite)

-- Add telegram and 2fa fields to users table
ALTER TABLE users ADD COLUMN telegram_id INTEGER DEFAULT NULL;
ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0; -- 0 or 1

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users (telegram_id);

-- Note: totp_token already exists in the original 01_init_sqlite.sql

-- Table for linking Telegram accounts via one-time tokens
CREATE TABLE IF NOT EXISTS telegram_link_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Table for 2FA OTP codes
CREATE TABLE IF NOT EXISTS telegram_otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    action TEXT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
