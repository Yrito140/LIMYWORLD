import os
import sys
import asyncio
import sqlite3
import asyncpg
from pathlib import Path
from dotenv import load_dotenv

# Load env variables from the bot .env file
load_dotenv(Path(__file__).parent / '.env')
# Also load from site .env if needed for DB URL
load_dotenv(Path(__file__).parent.parent / 'site' / '.env')

DATABASE_URL = os.getenv("DATABASE_URL")
if DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("localhost", "127.0.0.1")

# SQLite fallback path
LIMBOAUTH_DB_PATH = os.getenv("LIMBOAUTH_DB_PATH") or str(
    Path(__file__).parent.parent / 'limyworldstart' / 'proxy' / 'plugins' / 'limboauth' / 'limboauth.db'
)

pool = None
use_sqlite = False

async def init_db():
    global pool, use_sqlite
    if pool is not None or use_sqlite:
        return
    if not DATABASE_URL:
        print("[Bot-DB] DATABASE_URL is not set, using SQLite fallback.")
        use_sqlite = True
        return
    try:
        pool = await asyncpg.create_pool(DATABASE_URL, timeout=2.0)
    except Exception as e:
        print(f"[Bot-DB] PostgreSQL connection failed, switching to SQLite fallback: {e}")
        use_sqlite = True

# Helper to run SQLite operations in a separate thread to keep it async-safe
def _run_sqlite_query(query, params=(), fetch_one=False, execute_only=False):
    import re
    
    # Validate that params is a tuple or list to prevent injection through params
    if not isinstance(params, (tuple, list)):
        params = tuple(params) if hasattr(params, '__iter__') else (params,)
    
    # Convert PostgreSQL placeholders ($1, $2, ...) to SQLite (?)
    # Only replace numbered parameters, not strings
    query = re.sub(r'\$(\d+)', r'?', query)

    # Translate intervals and timestamps - only match specific safe patterns
    # Validate that interval value is purely numeric before substitution
    def safe_interval_replace(match):
        interval_type = match.group(2).lower()
        value = match.group(1)
        # Ensure the value is purely numeric (digits only)
        if not value.isdigit():
            raise ValueError(f"Invalid interval value: {value}")
        if interval_type == 'minutes':
            return f"datetime('now', '+{value} minutes')"
        elif interval_type == 'seconds':
            return f"datetime('now', '+{value} seconds')"
        return match.group(0)
    
    query = re.sub(
        r"CURRENT_TIMESTAMP\s*\+\s*INTERVAL\s*'(\d+)\s+(minutes|seconds)'",
        safe_interval_replace,
        query,
        flags=re.IGNORECASE
    )
    query = re.sub(r'\bCURRENT_TIMESTAMP\b', r"datetime('now')", query, flags=re.IGNORECASE)

    conn = sqlite3.connect(LIMBOAUTH_DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    try:
        cursor.execute(query, params)
        if execute_only:
            conn.commit()
            return None
        if fetch_one:
            res = cursor.fetchone()
            return res
        res = cursor.fetchall()
        return res
    finally:
        conn.close()

async def get_user_by_telegram_id(telegram_id: int):
    await init_db()
    if use_sqlite:
        return await asyncio.to_thread(_run_sqlite_query, "SELECT * FROM users WHERE telegram_id = $1", (int(telegram_id),), fetch_one=True)
    async with pool.acquire() as conn:
        return await conn.fetchrow("SELECT * FROM users WHERE telegram_id = $1", int(telegram_id))

async def get_user_by_nickname(nickname: str):
    await init_db()
    if use_sqlite:
        return await asyncio.to_thread(_run_sqlite_query, "SELECT * FROM users WHERE LOWER(nickname) = LOWER($1)", (nickname,), fetch_one=True)
    async with pool.acquire() as conn:
        return await conn.fetchrow("SELECT * FROM users WHERE LOWER(nickname) = LOWER($1)", nickname)

async def link_telegram_id(user_id: int, telegram_id: int):
    await init_db()
    if use_sqlite:
        return await asyncio.to_thread(_run_sqlite_query, "UPDATE users SET telegram_id = $1 WHERE id = $2", (int(telegram_id), user_id), execute_only=True)
    async with pool.acquire() as conn:
        await conn.execute("UPDATE users SET telegram_id = $1 WHERE id = $2", int(telegram_id), user_id)

async def toggle_2fa(user_id: int, enabled: bool):
    await init_db()
    if use_sqlite:
        val = 1 if enabled else 0
        return await asyncio.to_thread(_run_sqlite_query, "UPDATE users SET two_factor_enabled = $1 WHERE id = $2", (val, user_id), execute_only=True)
    async with pool.acquire() as conn:
        await conn.execute("UPDATE users SET two_factor_enabled = $1 WHERE id = $2", enabled, user_id)

async def save_otp_code(user_id: int, code: str, action: str):
    await init_db()
    if use_sqlite:
        return await asyncio.to_thread(
            _run_sqlite_query,
            "INSERT INTO telegram_otp_codes (user_id, code, action, expires_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '5 minutes')",
            (user_id, code, action),
            execute_only=True
        )
    async with pool.acquire() as conn:
        await conn.execute(
            "INSERT INTO telegram_otp_codes (user_id, code, action, expires_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '5 minutes')",
            user_id, code, action
        )

async def verify_telegram_token(token: str):
    await init_db()
    if use_sqlite:
        row = await asyncio.to_thread(
            _run_sqlite_query,
            "SELECT user_id FROM telegram_link_tokens WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP",
            (token,),
            fetch_one=True
        )
        if row:
            await asyncio.to_thread(
                _run_sqlite_query,
                "DELETE FROM telegram_link_tokens WHERE token = $1",
                (token,),
                execute_only=True
            )
            return row['user_id']
        return None
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT user_id FROM telegram_link_tokens WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP",
            token
        )
        if row:
            await conn.execute("DELETE FROM telegram_link_tokens WHERE token = $1", token)
            return row['user_id']
        return None
