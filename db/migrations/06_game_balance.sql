-- Migration 06: Separate in-game economy balance from website donate balance
ALTER TABLE users ADD COLUMN IF NOT EXISTS game_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00 CONSTRAINT check_positive_game_balance CHECK (game_balance >= 0.00);

-- Record migration version
INSERT INTO schema_migrations (version) VALUES (6)
    ON CONFLICT (version) DO NOTHING;
