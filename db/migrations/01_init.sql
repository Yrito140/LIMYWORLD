-- Enable case-insensitive text extension
CREATE EXTENSION IF NOT EXISTS citext;

-- Create Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    nickname CITEXT UNIQUE NOT NULL CONSTRAINT check_nickname_length CHECK (char_length(nickname) >= 3),
    email CITEXT UNIQUE CONSTRAINT check_email_format CHECK (email ~* '^[A-Za-z0-9._%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,4}$'),
    password_hash VARCHAR(255) NOT NULL,
    totp_token VARCHAR(32) DEFAULT NULL,
    reg_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    uuid VARCHAR(36) UNIQUE DEFAULT NULL,
    premium_uuid VARCHAR(36) DEFAULT NULL,
    login_ip INET DEFAULT NULL,
    login_date TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    issued_time TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    registration_ip INET DEFAULT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CONSTRAINT check_positive_balance CHECK (balance >= 0.00),
    rank VARCHAR(32) NOT NULL DEFAULT 'player',
    state VARCHAR(100) DEFAULT NULL,
    playtime BIGINT NOT NULL DEFAULT 0 CONSTRAINT check_positive_playtime CHECK (playtime >= 0),
    kills INTEGER NOT NULL DEFAULT 0 CONSTRAINT check_positive_kills CHECK (kills >= 0),
    deaths INTEGER NOT NULL DEFAULT 0 CONSTRAINT check_positive_deaths CHECK (deaths >= 0),
    role VARCHAR(32) NOT NULL DEFAULT 'USER' CONSTRAINT check_valid_role CHECK (role IN ('USER', 'MODERATOR', 'ADMIN')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Note: Indices for nickname, email, and uuid are created automatically by the UNIQUE constraints.

-- Create User Sessions table for HttpOnly JWT refresh token rotation
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    ip_address INET DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
-- Note: Index for token_hash is created automatically by the UNIQUE constraint.

-- Create Email Verifications table
CREATE TABLE IF NOT EXISTS email_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_email_ver_token ON email_verifications(token_hash);

-- Create Password Resets table
CREATE TABLE IF NOT EXISTS password_resets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create Security Logs table
CREATE TABLE IF NOT EXISTS security_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    ip_address INET DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    details JSONB DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_security_logs_user_id ON security_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_security_logs_created_at ON security_logs(created_at);

-- Create Audit Logs table
CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, -- Moderator / Admin
    target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    details JSONB DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create API Tokens table
CREATE TABLE IF NOT EXISTS api_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create Bans table
CREATE TABLE IF NOT EXISTS bans (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL, -- NULL for permanent
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bans_user_id ON bans(user_id);
CREATE INDEX IF NOT EXISTS idx_bans_is_active ON bans(is_active);

-- Create H2/LimboAuth compatibility VIEW named "AUTH"
CREATE OR REPLACE VIEW "AUTH" AS
SELECT
    nickname AS "NICKNAME",
    nickname AS "LOWERCASENICKNAME", -- CITEXT is already case-insensitive
    password_hash AS "HASH",
    CAST(registration_ip AS VARCHAR(45)) AS "IP", -- Cast INET back to VARCHAR
    totp_token AS "TOTPTOKEN",
    (EXTRACT(EPOCH FROM reg_date) * 1000)::BIGINT AS "REGDATE", -- Cast TIMESTAMPTZ back to BIGINT
    uuid AS "UUID",
    premium_uuid AS "PREMIUMUUID",
    CAST(login_ip AS VARCHAR(45)) AS "LOGINIP", -- Cast INET back to VARCHAR
    (EXTRACT(EPOCH FROM login_date) * 1000)::BIGINT AS "LOGINDATE", -- Cast TIMESTAMPTZ back to BIGINT
    (EXTRACT(EPOCH FROM issued_time) * 1000)::BIGINT AS "ISSUEDTIME" -- Cast TIMESTAMPTZ back to BIGINT
FROM users;

-- Trigger function to handle LimboAuth INSERT, UPDATE, and DELETE operations on "AUTH" view
CREATE OR REPLACE FUNCTION auth_view_trigger_func()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO users (
            nickname, password_hash, registration_ip, totp_token,
            reg_date, uuid, premium_uuid, login_ip, login_date, issued_time
        ) VALUES (
            NEW."NICKNAME", NEW."HASH", NEW."IP"::inet, NEW."TOTPTOKEN",
            to_timestamp(NEW."REGDATE" / 1000.0), NEW."UUID", NEW."PREMIUMUUID", NEW."LOGINIP"::inet, to_timestamp(NEW."LOGINDATE" / 1000.0), to_timestamp(NEW."ISSUEDTIME" / 1000.0)
        );
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        UPDATE users SET
            password_hash = NEW."HASH",
            registration_ip = NEW."IP"::inet,
            totp_token = NEW."TOTPTOKEN",
            reg_date = to_timestamp(NEW."REGDATE" / 1000.0),
            uuid = NEW."UUID",
            premium_uuid = NEW."PREMIUMUUID",
            login_ip = NEW."LOGINIP"::inet,
            login_date = to_timestamp(NEW."LOGINDATE" / 1000.0),
            issued_time = to_timestamp(NEW."ISSUEDTIME" / 1000.0)
        WHERE nickname = OLD."NICKNAME"; -- No need for LOWER() with CITEXT
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM users WHERE nickname = OLD."NICKNAME"; -- No need for LOWER() with CITEXT
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Bind INSTEAD OF trigger to "AUTH" view
DROP TRIGGER IF EXISTS auth_view_trigger ON "AUTH";
CREATE TRIGGER auth_view_trigger
INSTEAD OF INSERT OR UPDATE OR DELETE ON "AUTH"
FOR EACH ROW EXECUTE FUNCTION auth_view_trigger_func();
