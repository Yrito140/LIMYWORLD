DROP VIEW IF EXISTS "AUTH";

ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_id BIGINT UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE users ALTER COLUMN totp_token TYPE VARCHAR(512);

-- Recreate H2/LimboAuth compatibility VIEW named "AUTH"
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


-- Table for linking Telegram accounts via one-time tokens
CREATE TABLE IF NOT EXISTS telegram_link_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(32) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Table for 2FA OTP codes (if we use Telegram for sending codes)
CREATE TABLE IF NOT EXISTS telegram_otp_codes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code VARCHAR(6) NOT NULL,
    action VARCHAR(32) NOT NULL, -- e.g., 'login', 'change_password'
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
