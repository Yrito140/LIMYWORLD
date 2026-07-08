import path from 'path';
import fs from 'fs';

export interface LimboAuthUser {
  nickname: string;
  passwordHash: string;
  uuid: string | null;
  regDate: number | null;
  premiumUuid: string | null;
}

const LIMBOAUTH_DB_PATH = process.env.LIMBOAUTH_DB_PATH;

function resolveDbPath(): string {
  if (LIMBOAUTH_DB_PATH) return path.resolve(LIMBOAUTH_DB_PATH);
  return path.resolve(process.cwd(), '../limyworldstart/proxy/plugins/limboauth/limboauth.db');
}

let limboAuthDb: any = null;

async function getLimboAuthDb(): Promise<any> {
  if (limboAuthDb) return limboAuthDb;
  const sqlite3 = require('sqlite3');
  const dbPath = resolveDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error(`LimboAuth DB not found at ${dbPath}. Set LIMBOAUTH_DB_PATH.`);
  }
  limboAuthDb = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);
  return limboAuthDb;
}

export async function findLimboAuthUser(nickname: string): Promise<LimboAuthUser | null> {
  try {
    const db = await getLimboAuthDb();
    return new Promise((resolve) => {
      const sql = `
        SELECT LOWER(NICKNAME) AS nickname, HASH AS hash, UUID AS uuid,
               REGDATE AS regdate, PREMIUMUUID AS premiumuuid
        FROM "AUTH" WHERE LOWER(NICKNAME) = LOWER(?) LIMIT 1
      `;
      db.get(sql, [nickname], (err: any, row: any) => {
        if (err) {
          console.error('[LimboAuth] lookup error:', err);
          return resolve(null);
        }
        if (!row) return resolve(null);
        resolve({
          nickname: row.nickname,
          passwordHash: row.hash,
          uuid: row.uuid || null,
          regDate: row.regdate || null,
          premiumUuid: row.premiumuuid || null,
        });
      });
    });
  } catch (error) {
    console.error('[LimboAuth] Failed to search user:', error);
    return null;
  }
}