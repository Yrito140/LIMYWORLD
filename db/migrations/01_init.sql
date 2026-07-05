-- Create Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    nickname VARCHAR(16) UNIQUE NOT NULL CONSTRAINT check_nickname_length CHECK (char_length(nickname) >= 3),
    email VARCHAR(255) UNIQUE CONSTRAINT check_email_format CHECK (email ~* '^[A-Za-z0-9._%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,4}$'),
    password_hash VARCHAR(255) NOT NULL,
    totp_token VARCHAR(32) DEFAULT NULL,
    reg_date BIGINT NOT NULL DEFAULT (EXTRACT(EPOCH FROM CURRENT_TIMESTAMP) * 1000)::BIGINT,
    uuid VARCHAR(36) UNIQUE DEFAULT NULL,
    premium_uuid VARCHAR(36) DEFAULT NULL,
    login_ip VARCHAR(45) DEFAULT NULL,
    login_date BIGINT DEFAULT NULL,
    issued_time BIGINT DEFAULT NULL,
    registration_ip VARCHAR(45) DEFAULT NULL,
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

-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_users_nickname ON users (nickname);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_uuid ON users (uuid);

-- Create User Sessions table for HttpOnly JWT refresh token rotation
CREATE TABLE IF NOT EXISTS user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    ip_address VARCHAR(45) DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON user_sessions(token_hash);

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
    ip_address VARCHAR(45) DEFAULT NULL,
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

-- Trigger function to handle LimboAuth INSERT, UPDATE, and DELETE operations on "AUTH" view
CREATE OR REPLACE FUNCTION auth_view_trigger_func()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO users (
            nickname, password_hash, registration_ip, totp_token,
            reg_date, uuid, premium_uuid, login_ip, login_date, issued_time
        ) VALUES (
            NEW."NICKNAME", NEW."HASH", NEW."IP", NEW."TOTPTOKEN",
            NEW."REGDATE", NEW."UUID", NEW."PREMIUMUUID", NEW."LOGINIP", NEW."LOGINDATE", NEW."ISSUEDTIME"
        );
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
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
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        DELETE FROM users WHERE LOWER(nickname) = LOWER(OLD."NICKNAME");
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
