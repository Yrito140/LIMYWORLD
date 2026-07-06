import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';

const connectionString = process.env.DATABASE_URL;
const isProduction = process.env.NODE_ENV === 'production';

let pgPool: Pool | null = null;
let sqliteDb: any = null;
let useSqlite = false;
let useMemoryFallback = false;
let initialized = false;
let initPromise: Promise<void> | null = null;

const memoryDb: Map<string, any[]> = new Map();

try {
  pgPool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });
} catch (e) {
  console.warn('[DB] PostgreSQL pool initialization failed, will try falling back to SQLite.', e);
}

export async function query(text: string, params?: any[]): Promise<{ rows: any[]; rowCount: number }> {
  if (!initialized) {
    await initDb();
  }

  const start = Date.now();

  if (useMemoryFallback) {
    return queryMemory(text, params);
  }

  if (useSqlite && sqliteDb) {
    return new Promise((resolve, reject) => {
      const paramList = (params || []).map((p) => {
        if (p instanceof Date) {
          return p.toISOString().replace('T', ' ').substring(0, 19);
        }
        return p;
      });

      let sqliteText = text.replace(/\$\d+/g, '?');
      sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP\s*\+\s*INTERVAL\s*'(\d+)\s+minutes'/gi, "datetime('now', '+$1 minutes')");
      sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP\s*\+\s*INTERVAL\s*'(\d+)\s+seconds'/gi, "datetime('now', '+$1 seconds')");
      sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP/gi, "datetime('now')");

      const isSelect = sqliteText.trim().toLowerCase().startsWith('select');

      if (isSelect) {
        sqliteDb.all(sqliteText, paramList, (err: any, rows: any[]) => {
          if (err) {
            console.error('[SQLite SELECT Error]', sqliteText, err);
            reject(err);
            return;
          }
          resolve({ rows: rows || [], rowCount: rows ? rows.length : 0 });
        });
      } else {
        sqliteDb.run(sqliteText, paramList, function (this: any, err: any) {
          if (err) {
            console.error('[SQLite RUN Error]', sqliteText, err);
            reject(err);
            return;
          }
          resolve({ rows: [], rowCount: this.changes || 0 });
        });
      }
    });
  }

  try {
    const res = await pgPool!.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed PostgreSQL query', { duration, rows: res.rowCount });
    return { rows: res.rows, rowCount: res.rowCount || 0 };
  } catch (error: any) {
    if (useSqlite) {
      throw error;
    }
    console.error('PostgreSQL query error, attempting SQLite failover...', error);
    useSqlite = true;
    initialized = false;
    // Reset the cached init promise, otherwise initDb() would just await the
    // already-resolved PostgreSQL init and return without ever setting up the
    // SQLite/memory fallback, causing an infinite failover loop.
    initPromise = null;
    await initDb();
    return query(text, params);
  }
}

export async function getClient() {
  if (!initialized) {
    await initDb();
  }
  if (useSqlite || useMemoryFallback) {
    throw new Error('Transaction client is not supported in fallback SQLite/Memory mode.');
  }
  return await pgPool!.connect();
}

async function initDb() {
  if (initialized) return;
  if (initPromise) {
    await initPromise;
    return;
  }

  initPromise = (async () => {
    const sqliteGet = (sql: string, params?: any[]) =>
      new Promise<any>((resolve, reject) => {
        sqliteDb.get(sql, params || [], (err: any, row: any) => {
          if (err) reject(err);
          else resolve(row);
        });
      });

    const sqliteRun = (sql: string, params?: any[]) =>
      new Promise<void>((resolve, reject) => {
        sqliteDb.run(sql, params || [], (err: any) => {
          if (err) reject(err);
          else resolve();
        });
      });

    const sqliteExec = (sql: string) =>
      new Promise<void>((resolve, reject) => {
        sqliteDb.exec(sql, (err: any) => {
          if (err) reject(err);
          else resolve();
        });
      });

    const runSqliteMigrations = async (startVersion: number) => {
      const migrations = ['01_init_sqlite.sql', '02_fixes_sqlite.sql', '03_telegram_2fa_sqlite.sql', '04_daily_rewards_sqlite.sql'];
      for (let i = startVersion - 1; i < migrations.length; i++) {
        const migrationFile = migrations[i];
        const version = i + 1;

        let shouldRun = true;
        if (version === 1) {
          const row = await sqliteGet("SELECT type FROM sqlite_master WHERE name = 'AUTH'");
          shouldRun = !row;
        } else {
          try {
            const row = await sqliteGet('SELECT version FROM schema_migrations WHERE version = ?', [version]);
            shouldRun = !row;
          } catch {
            shouldRun = true;
          }
        }

        if (!shouldRun) {
          console.log(`[SQLite] Migration version ${version} (${migrationFile}) already applied.`);
          continue;
        }

        const migrationPath = path.resolve(process.cwd(), `../db/migrations/${migrationFile}`);
        if (!fs.existsSync(migrationPath)) {
          continue;
        }

        console.log(`[SQLite] Running migration: ${migrationFile}`);
        const sql = fs.readFileSync(migrationPath, 'utf8');
        await sqliteExec(sql);

        if (version >= 2) {
          if (version === 2) {
            await sqliteRun('INSERT OR IGNORE INTO schema_migrations (version) VALUES (1)');
          }
          await sqliteRun('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)', [version]);
        }

        console.log(`[SQLite] Migration version ${version} (${migrationFile}) applied successfully.`);
      }
    };

    const upgradeLegacyAuthTable = async () => {
      console.log('[SQLite] Found physical AUTH table. Upgrading database structure to view-based...');
      await sqliteRun('ALTER TABLE "AUTH" RENAME TO "AUTH_OLD"');

      const migrationPath = path.resolve(process.cwd(), '../db/migrations/01_init_sqlite.sql');
      if (!fs.existsSync(migrationPath)) {
        throw new Error('SQLite base migration file is missing.');
      }

      await sqliteExec(fs.readFileSync(migrationPath, 'utf8'));
      await sqliteRun(`
        INSERT OR IGNORE INTO users (
          nickname, password_hash, registration_ip, totp_token,
          reg_date, uuid, premium_uuid, login_ip, login_date, issued_time
        )
        SELECT
          "NICKNAME", "HASH", "IP", "TOTPTOKEN",
          "REGDATE", "UUID", "PREMIUMUUID", "LOGINIP", "LOGINDATE", "ISSUEDTIME"
        FROM "AUTH_OLD"
      `);
      await sqliteRun('DROP TABLE "AUTH_OLD"');
      console.log('[SQLite] Upgrade to view-based database completed successfully.');
      await runSqliteMigrations(2);
    };

    try {
      console.log('Testing connection to PostgreSQL...');
      const client = await pgPool!.connect();
      client.release();

      const migrations = ['01_init.sql', '02_fixes.sql', '03_telegram_2fa.sql', '04_daily_rewards.sql'];
      for (let i = 0; i < migrations.length; i++) {
        const migrationFile = migrations[i];
        const version = i + 1;

        if (version > 1) {
          try {
            const checkRes = await pgPool!.query('SELECT version FROM schema_migrations WHERE version = $1', [version]);
            if (checkRes.rowCount && checkRes.rowCount > 0) {
              console.log(`[DB] PostgreSQL migration version ${version} (${migrationFile}) already applied.`);
              continue;
            }
          } catch {
            // If schema_migrations table doesn't exist yet, proceed.
          }
        }

        const migrationPath = path.resolve(process.cwd(), `../db/migrations/${migrationFile}`);
        if (!fs.existsSync(migrationPath)) {
          continue;
        }

        console.log(`[DB] Running PostgreSQL migration: ${migrationFile}`);
        const sql = fs.readFileSync(migrationPath, 'utf8');
        await pgPool!.query(sql);

        if (version >= 2) {
          if (version === 2) {
            await pgPool!.query('INSERT INTO schema_migrations (version) VALUES (1) ON CONFLICT (version) DO NOTHING');
          }
          await pgPool!.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING', [version]);
        }

        console.log(`[DB] PostgreSQL migration version ${version} (${migrationFile}) applied successfully.`);
      }

      initialized = true;
      return;
    } catch (error) {
      if (isProduction) {
        console.error('[DB FATAL] PostgreSQL connection failed in production! Halting.', error);
        throw new Error('PostgreSQL connection failed in production mode.');
      }
      console.warn('[DB WARNING] PostgreSQL connection failed. Falling back to SQLite...', error);
      useSqlite = true;
    }

    if (useSqlite) {
      try {
        const sqlite3 = require('sqlite3').verbose();
        const dbPath = process.env.LIMBOAUTH_DB_PATH;
        if (!dbPath) {
          console.error(
            '[DB ERROR] LIMBOAUTH_DB_PATH is not set. The SQLite fallback is required ' +
            'but no database path was provided. Falling back to a relative ' +
            '`limboauth.db` file. Set LIMBOAUTH_DB_PATH in your environment ' +
            'to the absolute path of the LimboAuth SQLite database.'
          );
        }
        const resolvedDbPath = dbPath || 'limboauth.db';

        await new Promise<void>((resolve, reject) => {
          sqliteDb = new sqlite3.Database(resolvedDbPath, async (err: any) => {
            if (err) {
              console.error('[SQLite] Failed to connect to SQLite at:', resolvedDbPath, err);
              if (isProduction) {
                console.error('[DB FATAL] SQLite fallback connection failed in production! Halting.');
                reject(new Error('SQLite fallback connection failed in production mode.'));
                return;
              }
              setupMemoryFallback();
              resolve();
              return;
            }

            console.log('[SQLite] Connected to shared SQLite database at:', resolvedDbPath);

            try {
              const authRow = await sqliteGet("SELECT type FROM sqlite_master WHERE name = 'AUTH'");
              if (authRow && authRow.type === 'table') {
                await upgradeLegacyAuthTable();
              } else {
                await runSqliteMigrations(1);
              }
              resolve();
            } catch (migrationError) {
              console.error('[SQLite] Initialization failed:', migrationError);
              reject(migrationError);
            }
          });
        });

        initialized = true;
        return;
      } catch (e) {
        if (isProduction) {
          console.error('[DB FATAL] SQLite fallback failed in production! Halting.', e);
          throw new Error('SQLite fallback failed in production mode.');
        }
        console.warn('[DB WARNING] SQLite native drivers not found/compiled. Using in-memory database mock.');
        setupMemoryFallback();
      }
    }

    initialized = true;
  })();

  try {
    await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

function setupMemoryFallback() {
  useSqlite = false;
  useMemoryFallback = true;
  console.log('[DB] Safe in-memory database mock initialized successfully.');
}

function queryMemory(text: string, params?: any[]): { rows: any[]; rowCount: number } {
  const normalized = text.toLowerCase();

  if (normalized.includes('select') && normalized.includes('users')) {
    const users = memoryDb.get('users') || [];
    if (normalized.includes('nickname =') || normalized.includes('email =')) {
      const val = params && params[0] ? params[0].toLowerCase() : '';
      const matched = users.filter((u) => u.nickname.toLowerCase() === val || u.email.toLowerCase() === val);
      return { rows: matched, rowCount: matched.length };
    }
    return { rows: users, rowCount: users.length };
  }

  if (normalized.includes('insert into users')) {
    const users = memoryDb.get('users') || [];
    const nickname = params ? params[0] : 'User';
    const email = params ? params[1] : '';
    const password_hash = params ? params[2] : '';
    const reg_date = params ? params[3] : Date.now();
    const newUser = {
      id: users.length + 1,
      nickname,
      email,
      password_hash,
      reg_date,
      balance: 100.0,
      rank: 'player',
      state: 'Lobby',
      playtime: 0,
      kills: 0,
      deaths: 0,
      role: 'USER',
      email_verified: 1,
    };
    users.push(newUser);
    memoryDb.set('users', users);
    return { rows: [{ id: newUser.id }], rowCount: 1 };
  }

  if (normalized.includes('update users')) {
    return { rows: [], rowCount: 1 };
  }

  return { rows: [], rowCount: 0 };
}
