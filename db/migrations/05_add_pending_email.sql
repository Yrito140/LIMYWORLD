ALTER TABLE email_verifications ADD COLUMN IF NOT EXISTS pending_email VARCHAR(255);
