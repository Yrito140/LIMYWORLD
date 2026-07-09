-- Migration 06: Separate in-game economy balance from website donate balance (SQLite)
ALTER TABLE users ADD COLUMN game_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00;
