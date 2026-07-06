-- Migration 04: Daily Rewards columns (SQLite fallback)
ALTER TABLE users ADD COLUMN daily_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_reward_claim BIGINT NOT NULL DEFAULT 0;
