import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asyncio
import database as db

async def migrate():
    await db.init_db()
    if db.use_sqlite:
        print("SQLite mode: database migrations are handled automatically by the Next.js web application.")
        return
    async with db.pool.acquire() as conn:
        await conn.execute('''
            CREATE TABLE IF NOT EXISTS telegram_link_tokens (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token VARCHAR(64) NOT NULL UNIQUE,
                expires_at TIMESTAMP NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        ''')
    print("Migration done")

asyncio.run(migrate())
