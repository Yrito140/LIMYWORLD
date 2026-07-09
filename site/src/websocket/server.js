const { WebSocketServer } = require('ws');
const Redis = require('ioredis');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const url = require('url');
const http = require('http');
require('dotenv').config();

// Sanitize console output to prevent Log Injection
const originalError = console.error;
const originalWarn = console.warn;
const originalLog = console.log;
const originalInfo = console.info;

function sanitizeLogArgs(args) {
  return args.map((arg) => {
    if (typeof arg === 'string') {
      return arg.replace(/[\r\n]/g, ' ');
    }
    if (arg instanceof Error) {
      return arg.stack ? arg.stack.replace(/[\r\n]/g, ' ') : arg.message.replace(/[\r\n]/g, ' ');
    }
    return arg;
  });
}

console.error = (...args) => originalError.apply(console, sanitizeLogArgs(args));
console.warn = (...args) => originalWarn.apply(console, sanitizeLogArgs(args));
console.log = (...args) => originalLog.apply(console, sanitizeLogArgs(args));
console.info = (...args) => originalInfo.apply(console, sanitizeLogArgs(args));

// =============================================================================
// Configuration (all overridable via environment variables)
// =============================================================================
const WS_PORT = parseInt(process.env.WS_PORT, 10) || 3001;
const WS_HOST = process.env.WS_HOST || '0.0.0.0';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const DATABASE_URL = process.env.DATABASE_URL;

// SQLite fallback path for LimboAuth database (no longer hardcoded)
const LIMBOAUTH_DB_PATH = process.env.LIMBOAUTH_DB_PATH || '';

// JWT secret used to verify site-issued access tokens
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || '';

// Comma-separated whitelist of allowed origins. Set to "*" to allow any origin.
// When unset (the default), all connections are rejected (fail-closed).
const WS_ALLOWED_ORIGINS = (process.env.WS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (process.env.NODE_ENV === 'production' && WS_ALLOWED_ORIGINS.includes('*')) {
  console.error('[SECURITY WARNING] WS_ALLOWED_ORIGINS contains "*" in production mode! This completely disables origin verification.');
  throw new Error('WS_ALLOWED_ORIGINS cannot be "*" in production mode');
}

// Connection limits
const WS_MAX_PAYLOAD = parseInt(process.env.WS_MAX_PAYLOAD, 10) || 64 * 1024;            // 64 KB
const WS_MAX_CONNECTIONS_PER_IP = parseInt(process.env.WS_MAX_CONNECTIONS_PER_IP, 10) || 10;
const WS_MAX_BUFFERED_AMOUNT = parseInt(process.env.WS_MAX_BUFFERED_AMOUNT, 10) || 1024 * 1024; // 1 MB

// Heartbeat
const HEARTBEAT_INTERVAL_MS = parseInt(process.env.WS_HEARTBEAT_INTERVAL_MS, 10) || 30000;
const HEARTBEAT_TIMEOUT_MS = parseInt(process.env.WS_HEARTBEAT_TIMEOUT_MS, 10) || 60000;

// Periodic stats refresh
const STATS_REFRESH_INTERVAL_MS = parseInt(process.env.WS_STATS_REFRESH_INTERVAL_MS, 10) || 30000;
const STATS_REFRESH_INITIAL_DELAY_MS = parseInt(process.env.WS_STATS_REFRESH_INITIAL_DELAY_MS, 10) || 2000;

// Validation limits for sanitised fields
const MAX_NICKNAME_LENGTH = 32;
const MAX_STATE_LENGTH = 64;
const MAX_RANK_LENGTH = 32;
const MAX_PLAYER_NAME_LENGTH = 16;
const MAX_PLAYERS_IN_LIST = 1000;

// =============================================================================
// String / data sanitisation
// =============================================================================
function sanitizeString(value, maxLen) {
  if (typeof value !== 'string') return '';
  // Strip C0/C1 control characters, then trim and truncate
  const cleaned = value.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim();
  return cleaned.slice(0, maxLen);
}

function sanitizeNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function sanitizePlayersArray(arr) {
  if (!Array.isArray(arr)) return [];
  const result = [];
  const limit = Math.min(arr.length, MAX_PLAYERS_IN_LIST);
  for (let i = 0; i < limit; i++) {
    const item = arr[i];
    if (typeof item === 'string') {
      result.push(sanitizeString(item, MAX_PLAYER_NAME_LENGTH));
    } else if (item && typeof item === 'object' && typeof item.name === 'string') {
      result.push(sanitizeString(item.name, MAX_PLAYER_NAME_LENGTH));
    }
  }
  return result;
}

// =============================================================================
// PostgreSQL pool
// =============================================================================
const pool = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 2000,
});
pool.on('error', (err) => {
  console.error('[WS-DB] PostgreSQL pool error:', err.message);
});

// =============================================================================
// Redis clients
// =============================================================================
// Pub/sub client MUST use maxRetriesPerRequest: null — ioredis requires this
// for blocking-style commands (subscribe). With a numeric value, subscribe()
// fails permanently after that many retries and never re-subscribes.
const redisSub = new Redis(REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
  showFriendlyStackOnRejection: false,
});
const redisCache = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 1,
  lazyConnect: true,
  showFriendlyStackOnRejection: false,
});

// Throttle Redis error logging to avoid flooding logs when Redis is down.
// Only log once per 60 seconds per client.
let lastRedisSubError = 0;
let lastRedisCacheError = 0;
const REDIS_ERROR_THROTTLE_MS = 60000;

redisSub.on('error', (err) => {
  const now = Date.now();
  if (now - lastRedisSubError > REDIS_ERROR_THROTTLE_MS) {
    lastRedisSubError = now;
    console.error('[WS-Redis-Sub] Error:', err.message || err);
  }
});
redisCache.on('error', (err) => {
  const now = Date.now();
  if (now - lastRedisCacheError > REDIS_ERROR_THROTTLE_MS) {
    lastRedisCacheError = now;
    console.error('[WS-Redis-Cache] Error:', err.message || err);
  }
});

// Attempt to connect Redis clients (non-blocking — errors handled above)
redisSub.connect().catch(() => {});
redisCache.connect().catch(() => {});

// =============================================================================
// SQLite fallback (LimboAuth database)
// =============================================================================
let sqliteDb = null;
let useSqlite = false;

// Unified database query helper with PostgreSQL -> SQLite fallback.
// Errors are PROPAGATED to the caller; refreshDbStats handles them gracefully.
async function dbQuery(text, params = []) {
  if (!useSqlite) {
    try {
      const res = await pool.query(text, params);
      return res.rows;
    } catch (err) {
      console.warn('[WS-DB] PostgreSQL query failed, switching to SQLite:', err.message);
      useSqlite = true;
      // Fall through to SQLite attempt
    }
  }

  if (!LIMBOAUTH_DB_PATH) {
    throw new Error('LIMBOAUTH_DB_PATH is not configured for SQLite fallback');
  }

  if (!sqliteDb) {
    try {
      const sqlite3 = require('sqlite3').verbose();
      sqliteDb = new sqlite3.Database(LIMBOAUTH_DB_PATH, (err) => {
        if (err) {
          console.error('[WS-SQLite] Failed to connect to SQLite:', err.message);
        }
      });
    } catch (e) {
      throw new Error('sqlite3 package is not installed: ' + e.message);
    }
  }

  const paramList = params.map(p => {
    if (p instanceof Date) {
      return p.toISOString().replace('T', ' ').substring(0, 19);
    }
    return p;
  });

  // Convert PostgreSQL $N placeholders to SQLite ? by replacing each match
  // with a single `?` in left-to-right order. SQLite binds `?` positionally
  // to the params array, just like PostgreSQL binds $N. Using a regex
  // callback (instead of looping with String.replace) avoids the
  // "$1 in $10" bug where naive replacement of "$1" corrupts "$10".
  let sqliteText = text.replace(/\$\d+/g, () => '?');
  sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP\s*\+\s*INTERVAL\s*'(\d+)\s+minutes'/gi, "datetime('now', '+$1 minutes')");
  sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP\s*\+\s*INTERVAL\s*'(\d+)\s+seconds'/gi, "datetime('now', '+$1 seconds')");
  sqliteText = sqliteText.replace(/CURRENT_TIMESTAMP/gi, "datetime('now')");

  return new Promise((resolve, reject) => {
    sqliteDb.all(sqliteText, paramList, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

// =============================================================================
// WebSocket server
// =============================================================================
// NOTE: For production deployments, run this server BEHIND a TLS-terminating
// reverse proxy (nginx, Caddy, etc.) and expose it as `wss://`. Alternatively,
// create an `https.createServer(...)` and pass it to WebSocketServer via the
// `server` option instead of `port`. The plain `WS_PORT` below is intended
// for development / internal use only.

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  if (parsedUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

const wss = new WebSocketServer({
  server,
  maxPayload: WS_MAX_PAYLOAD,
  verifyClient: (info, cb) => {
    // 1. Origin whitelist check
    const origin = info.origin || info.req.headers.origin || '';
    if (WS_ALLOWED_ORIGINS.length === 0) {
      // Fail-closed: no whitelist configured => reject
      return cb(false, 403, 'Forbidden: origin not allowed');
    }
    if (
      !WS_ALLOWED_ORIGINS.includes('*') &&
      !WS_ALLOWED_ORIGINS.includes(origin)
    ) {
      return cb(false, 403, 'Forbidden: origin not allowed');
    }

    // 2. Optional token authentication: ?token=... or Authorization: Bearer ...
    let token = null;
    try {
      const parsed = new URL(info.req.url || '', 'http://localhost');
      const tokenParam = parsed.searchParams.get('token');
      if (tokenParam) {
        token = tokenParam;
      }
    } catch (_) {
      // Ignore URL parse errors
    }
    if (!token) {
      const auth = info.req.headers['authorization'];
      if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
        token = auth.slice(7).trim();
      }
    }

    if (!token) {
      // Allow anonymous connections for stats visualizer on homepage
      return cb(true);
    }

    if (!JWT_ACCESS_SECRET) {
      return cb(false, 401, 'Unauthorized: missing token secret');
    }

    let payload;
    try {
      payload = jwt.verify(token, JWT_ACCESS_SECRET);
    } catch (_) {
      return cb(false, 401, 'Unauthorized: invalid token');
    }
    if (!payload || typeof payload !== 'object' || !payload.userId) {
      return cb(false, 401, 'Unauthorized: bad token payload');
    }

    // 3. Verify an active, non-expired session exists in DB
    dbQuery(
      `SELECT id FROM user_sessions
       WHERE user_id = $1 AND expires_at > CURRENT_TIMESTAMP
       LIMIT 1`,
      [payload.userId]
    )
      .then((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) {
          return cb(false, 401, 'Unauthorized: no active session');
        }
        // Stash userId for the connection handler
        info.req.wsUserId = payload.userId;
        cb(true);
      })
      .catch((err) => {
        console.error('[WS-Auth] DB session lookup failed:', err.message);
        cb(false, 503, 'Service Unavailable');
      });
  },
});

server.listen(WS_PORT, WS_HOST, () => {
  console.log(`WebSocket Server is listening on ws://${WS_HOST}:${WS_PORT}`);
});

// =============================================================================
// Connection tracking
// =============================================================================
const clients = new Set();
const connectionsByIp = new Map();

// Extract a client IP from the upgrade request.
// `ws@8.x` no longer exposes `upgradeReq` on the WebSocket instance; the
// request object is delivered as the second argument of the `connection`
// event handler, so we read the remote address from there.
//
// When `TRUSTED_PROXIES` is configured, the first entry of
// `x-forwarded-for` is honoured (mirroring `src/lib/ip.ts`). Otherwise the
// connection's remote address is used directly to prevent header spoofing.
function getClientIp(req) {
  try {
    const trustedProxies = process.env.TRUSTED_PROXIES;
    if (trustedProxies && trustedProxies.trim().length > 0) {
      const forwarded =
        req && req.headers && req.headers['x-forwarded-for'];
      if (typeof forwarded === 'string' && forwarded.length > 0) {
        const ip = forwarded.includes(',')
          ? forwarded.split(',')[0].trim()
          : forwarded.trim();
        if (ip) return ip;
      }
    }

    if (req && req.socket && req.socket.remoteAddress) {
      // Normalise IPv4-mapped IPv6 (::ffff:1.2.3.4 -> 1.2.3.4)
      return req.socket.remoteAddress.replace(/^::ffff:/, '');
    }
  } catch (_) {
    // Fall through
  }
  return 'unknown';
}

wss.on('connection', (ws, req) => {
  const ip = getClientIp(req);
  const current = connectionsByIp.get(ip) || 0;
  if (current >= WS_MAX_CONNECTIONS_PER_IP) {
    console.warn(
      `[WS] Connection rejected for ${ip}: per-IP limit ${WS_MAX_CONNECTIONS_PER_IP} reached`
    );
    try {
      ws.close(1013, 'Too many connections from your IP');
    } catch (_) {
      // ignore
    }
    return;
  }
  connectionsByIp.set(ip, current + 1);

  ws.lastActive = Date.now();
  ws.ip = ip;
  ws.userId = (req && req.wsUserId) || null;

  clients.add(ws);
  console.log(
    `[WS] New client from ${ip} (userId=${ws.userId}). Total: ${clients.size}`
  );

  // Send initial stats payload (prefer cached snapshot if present)
  (async () => {
    let payload = currentStats;
    try {
      const cached = await redisCache.get('limyworld:cache:stats');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') payload = parsed;
      }
    } catch (e) {
      console.error('[WS-Redis-Cache] get failed:', e.message);
    }
    if (ws.readyState === 1) {
      try {
        ws.send(JSON.stringify({ type: 'initial_stats', data: payload }));
      } catch (e) {
        console.error('[WS] initial_stats send failed:', e.message);
      }
    }
  })();

  // Server is broadcast-only: any client-sent message is a policy violation
  ws.on('message', () => {
    try {
      ws.close(1008, 'Server is broadcast-only');
    } catch (_) {
      // ignore
    }
  });

  // Heartbeat response
  ws.on('pong', () => {
    ws.lastActive = Date.now();
  });

  ws.on('close', () => {
    clients.delete(ws);
    const c = connectionsByIp.get(ip) || 0;
    if (c <= 1) {
      connectionsByIp.delete(ip);
    } else {
      connectionsByIp.set(ip, c - 1);
    }
    console.log(`[WS] Client ${ip} disconnected. Total: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error('[WS] Client error from', ip, '-', err.message);
    clients.delete(ws);
  });
});

// Heartbeat loop: ping every interval; terminate if no pong within timeout
const heartbeatTimer = setInterval(() => {
  const now = Date.now();
  for (const ws of clients) {
    if (now - ws.lastActive > HEARTBEAT_TIMEOUT_MS) {
      try {
        ws.terminate();
      } catch (_) {
        // ignore
      }
      continue;
    }
    try {
      ws.ping();
    } catch (_) {
      // ignore
    }
  }
}, HEARTBEAT_INTERVAL_MS);

wss.on('close', () => {
  clearInterval(heartbeatTimer);
});

// =============================================================================
// Stats cache
// =============================================================================
let currentStats = {
  online: 0,
  maxOnline: 847,
  totalPlayers: 125420,
  uptime: '99.9%',
  players: [],
  topWealth: [],
  topStates: [],
  latestRegistrations: [],
};

// Initialize maxOnline from Redis cache on startup
redisCache.get('limyworld:stats:max_online').then((val) => {
  if (val) {
    currentStats.maxOnline = parseInt(val, 10);
  }
}).catch(() => {});

// Track whether the SQLite fallback DB has the `users` table (site schema)
// or only the raw LimboAuth `AUTH` table. Determined once on first query.
let sqliteHasUsersTable = null; // null = unknown, true/false = checked

async function checkSqliteHasUsersTable() {
  if (sqliteHasUsersTable !== null) return sqliteHasUsersTable;
  if (!sqliteDb) return false;
  try {
    const rows = await new Promise((resolve, reject) => {
      sqliteDb.all(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'",
        [],
        (err, rows) => (err ? reject(err) : resolve(rows || []))
      );
    });
    sqliteHasUsersTable = rows.length > 0;
  } catch {
    sqliteHasUsersTable = false;
  }
  return sqliteHasUsersTable;
}

async function refreshDbStats() {
  try {
    console.log('[WS] Refreshing stats cache from database...');

    // When running against SQLite (LimboAuth DB), the `users` table may not
    // exist — only the raw `AUTH` table is present. Detect this and use
    // appropriate queries.
    const isSqliteWithoutUsers = useSqlite && !(await checkSqliteHasUsersTable());

    if (isSqliteWithoutUsers) {
      // AUTH table only has: NICKNAME, HASH, IP, TOTPTOKEN, REGDATE, UUID,
      // PREMIUMUUID, LOGINIP, LOGINDATE, ISSUEDTIME — no balance/rank/state.
      // We can only extract basic registration data.
      const latestRows = await dbQuery(
        `SELECT "NICKNAME" as nickname, "REGDATE" as reg_date FROM "AUTH" ORDER BY "REGDATE" DESC LIMIT 5`
      );
      currentStats.latestRegistrations = (Array.isArray(latestRows) ? latestRows : []).map(
        (r) => ({
          nickname: sanitizeString(r.nickname, MAX_NICKNAME_LENGTH),
          regDate: r.reg_date
            ? new Date(Number(r.reg_date)).toLocaleDateString('ru-RU')
            : 'Неизвестно',
        })
      );
      // No wealth/states data available from AUTH table
      currentStats.topWealth = [];
      currentStats.topStates = [];

      const totalPlayersRes = await dbQuery('SELECT COUNT(*) as count FROM "AUTH"');
      currentStats.totalPlayers = totalPlayersRes[0] ? parseInt(totalPlayersRes[0].count, 10) : 0;
    } else {
      const wealthRows = await dbQuery(
        `SELECT nickname, balance, rank FROM users ORDER BY balance DESC LIMIT 5`
      );
      currentStats.topWealth = (Array.isArray(wealthRows) ? wealthRows : []).map(
        (r) => ({
          nickname: sanitizeString(r.nickname, MAX_NICKNAME_LENGTH),
          balance: sanitizeNumber(r.balance),
          rank: sanitizeString(r.rank || 'player', MAX_RANK_LENGTH),
        })
      );

      const statesRows = await dbQuery(
        `SELECT state, COUNT(*) as population, SUM(balance) as wealth
         FROM users
         WHERE state IS NOT NULL AND state <> ''
         GROUP BY state
         ORDER BY wealth DESC LIMIT 5`
      );
      currentStats.topStates = (Array.isArray(statesRows) ? statesRows : []).map(
        (r) => ({
          name: sanitizeString(r.state, MAX_STATE_LENGTH),
          population: sanitizeNumber(r.population),
          wealth: sanitizeNumber(r.wealth),
        })
      );

      const latestRows = await dbQuery(
        `SELECT nickname, reg_date FROM users ORDER BY reg_date DESC LIMIT 5`
      );
      currentStats.latestRegistrations = (Array.isArray(latestRows) ? latestRows : []).map(
        (r) => ({
          nickname: sanitizeString(r.nickname, MAX_NICKNAME_LENGTH),
          regDate: r.reg_date
            ? new Date(Number(r.reg_date)).toLocaleDateString('ru-RU')
            : 'Неизвестно',
        })
      );

      const totalPlayersRes = await dbQuery('SELECT COUNT(*) as count FROM users');
      currentStats.totalPlayers = totalPlayersRes[0] ? parseInt(totalPlayersRes[0].count, 10) : 0;
    }

    try {
      await redisCache.set('limyworld:cache:stats', JSON.stringify(currentStats));
    } catch (e) {
      // Redis may be down — stats are still broadcast to WS clients directly
    }

    broadcast(JSON.stringify({ type: 'stats_update', data: currentStats }));
  } catch (error) {
    // Continue running with the previous (stale) cache rather than crashing
    console.error('[WS] Error refreshing DB stats:', error.message);
  }
}

// =============================================================================
// Broadcast helper (non-blocking + per-client backpressure)
// =============================================================================
function broadcast(message) {
  // Defer to next tick so a slow client cannot block the producer.
  setImmediate(() => {
    for (const client of clients) {
      if (client.readyState !== 1) continue; // not OPEN
      if (client.bufferedAmount > WS_MAX_BUFFERED_AMOUNT) {
        console.warn(
          `[WS] Client ${client.ip || 'unknown'} exceeded buffer (${client.bufferedAmount}); terminating`
        );
        try {
          client.terminate();
        } catch (_) {
          // ignore
        }
        clients.delete(client);
        continue;
      }
      try {
        client.send(message, (err) => {
          if (err) {
            console.error(
              '[WS] send error to client:',
              client.ip || 'unknown',
              '-',
              err.message
            );
            clients.delete(client);
            try {
              client.terminate();
            } catch (_) {
              // ignore
            }
          }
        });
      } catch (err) {
        console.error('[WS] broadcast error:', err.message);
        clients.delete(client);
      }
    }
  });
}

// =============================================================================
// Redis pub/sub for live Minecraft stats
// =============================================================================
redisSub.subscribe('limyworld:stats', (err, count) => {
  if (err) {
    console.error('[WS-Redis-Sub] Subscribe failed:', err.message);
    return;
  }
  console.log(`[WS-Redis-Sub] Subscribed to limyworld:stats (count=${count})`);
});

redisSub.on('message', (channel, message) => {
  if (channel !== 'limyworld:stats') return;
  let mcStats;
  try {
    mcStats = JSON.parse(message);
  } catch (e) {
    console.error('[WS-Redis-Sub] Bad JSON:', e.message);
    return;
  }
  if (!mcStats || typeof mcStats !== 'object') {
    console.error('[WS-Redis-Sub] Non-object payload, ignoring');
    return;
  }

  // Validate parsed mcStats: numeric `online`, string-array `players`
  currentStats.online = sanitizeNumber(mcStats.online);
  currentStats.players = sanitizePlayersArray(mcStats.players);

  if (currentStats.online > (currentStats.maxOnline || 0)) {
    currentStats.maxOnline = currentStats.online;
    redisCache.set('limyworld:stats:max_online', currentStats.maxOnline).catch(() => {});
  }

  broadcast(JSON.stringify({ type: 'stats_update', data: currentStats }));
});

// =============================================================================
// Periodic cache refresh
// =============================================================================
setInterval(refreshDbStats, STATS_REFRESH_INTERVAL_MS);
setTimeout(refreshDbStats, STATS_REFRESH_INITIAL_DELAY_MS);

// =============================================================================
// Graceful shutdown
// =============================================================================
let shuttingDown = false;
async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[WS] Received ${signal}, shutting down...`);

  clearInterval(heartbeatTimer);

  // Close all client connections with a normal closure code
  for (const client of clients) {
    try {
      client.close(1001, 'Server shutting down');
    } catch (_) {
      // ignore
    }
  }

  // Stop accepting new connections
  try {
    await new Promise((resolve) => wss.close(resolve));
  } catch (e) {
    console.error('[WS] Error closing wss:', e.message);
  }

  // Disconnect Redis
  try {
    redisSub.disconnect();
  } catch (e) {
    console.error('[WS] redisSub disconnect error:', e.message);
  }
  try {
    redisCache.disconnect();
  } catch (e) {
    console.error('[WS] redisCache disconnect error:', e.message);
  }

  // Close SQLite
  if (sqliteDb) {
    try {
      sqliteDb.close();
    } catch (e) {
      console.error('[WS] sqliteDb close error:', e.message);
    }
  }

  // End PostgreSQL pool
  try {
    await pool.end();
  } catch (e) {
    console.error('[WS] pool.end error:', e.message);
  }

  console.log('[WS] Shutdown complete.');
  process.exit(exitCode);
}

process.on('SIGTERM', () => shutdown('SIGTERM', 0));
process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('uncaughtException', (err) => {
  console.error('[WS] uncaughtException:', err);
  shutdown('uncaughtException', 1);
});
process.on('unhandledRejection', (reason) => {
  console.error('[WS] unhandledRejection:', reason);
  shutdown('unhandledRejection', 1);
});
