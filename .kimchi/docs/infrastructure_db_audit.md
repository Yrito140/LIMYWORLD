# LIMYWORLD Infrastructure, Database, Bot & Server Audit

**Audit date:** 2026-07-09  
**Scope:** Docker/Compose, PostgreSQL/SQLite/MySQL/Redis schema, Telegram bot, Velocity/Paper server configs, plugin inventory, documentation.  
**Method:** Read-only review of configuration, source, and migration files. No runtime tests were executed because the environment is a static Windows project directory.

---

## 1. Docker & Compose

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworld_bot/.env
CLASS: N/A
METHOD: N/A
DESCRIPTION: A real Telegram Bot API token (`BOT_TOKEN=8877614901:AAFsCvK89uOlVP1l1aTOrfyN0Va-5vUs8Ik`) is stored in a project-level `.env` file.
ROOT CAUSE: Secrets generated during setup were written to a file that is only excluded by `.gitignore`, not protected at the filesystem level.
EXPLOITABILITY: High
IMPACT: Anyone with read access to the project directory can impersonate the bot, read all player messages, send messages on behalf of the project, and pivot to Telegram account-linking flows.
FIX: Revoke the token immediately via @BotFather. Store the new token in a credential manager, Docker secret, or at minimum a `.env` file with `600`/`Deny` ACL for non-owners. Rotate any linked OAuth/webhook secrets.
CODE EXAMPLE:
```bash
# On Windows PowerShell (run as project owner)
$path = "D:\LIMYWORLD\limyworld_bot\.env"
icacls $path /inheritance:r /grant:r "$env:USERNAME:(RX)" /remove "BUILTIN\Users"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/plugins/limboauth/config.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: PostgreSQL password for LimboAuth is hardcoded as `password: "limyworld_secure_pass_2026"` and connection uses `?sslmode=disable`.
ROOT CAUSE: Plugin configuration is committed/plaintext and was filled with the same secret used in `.env` instead of being injected at runtime.
EXPLOITABILITY: High
IMPACT: Credential leakage via version control, backups, or file-system access. LimboAuth holds all password hashes/TOTP secrets; compromise of this account gives full credential database access. `sslmode=disable` allows MITM on any network path between the proxy and the database.
FIX: (1) Rotate the PostgreSQL password. (2) Inject LimboAuth credentials via environment variables or a templating step at container/server startup. (3) Change `sslmode=disable` to `sslmode=require` or `verify-full` and terminate TLS inside the Docker network or via a trusted CA.
CODE EXAMPLE:
```yaml
database:
  storage-type: POSTGRESQL
  hostname: "127.0.0.1:5432"
  user: "limboauth"
  password: "${LIMBOAUTH_DB_PASSWORD}"
  database: "limyworld"
  connection-parameters: "?sslmode=require&connect_timeout=5"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/config/paper-global.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Velocity forwarding secret is hardcoded as `secret: AntigravitySecretKey2026!` in both backend `paper-global.yml` files.
ROOT CAUSE: The secret was committed in plaintext server configuration.
EXPLOITABILITY: High
IMPACT: Knowledge of this secret allows any attacker with network access to the backend port to impersonate the proxy, bypass authentication/UUID validation, and join as arbitrary players including admins.
FIX: Generate a cryptographically random secret (≥32 bytes, base64/hex), store it in a secret manager, write it to `forwarding.secret` at startup, and never commit it. Ensure `paper-global.yml` references the file, not an inline value.
CODE EXAMPLE:
```yaml
proxies:
  velocity:
    enabled: true
    online-mode: false
    secret: "${VELOCITY_FORWARDING_SECRET_FILE:/secrets/forwarding.secret}"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/start.bat
CLASS: N/A
METHOD: N/A
DESCRIPTION: `start.bat` regenerates `forwarding.secret` as a random GUID on every launch, but `paper-global.yml` contains a hardcoded secret. The proxy and backend secrets will desynchronize after the first `start.bat` run.
ROOT CAUSE: The launcher writes a new `forwarding.secret` but never updates the backend `paper-global.yml` to match.
EXPLOITABILITY: High
IMPACT: All backend player connections will be rejected by Velocity modern forwarding after the first restart, making the server unavailable. Operators may "fix" it by disabling forwarding, exposing UUID spoofing.
FIX: Generate the secret once, persist it outside version control, and inject it into both `forwarding.secret` and `paper-global.yml` at launch via a single templating step.
CODE EXAMPLE:
```batch
if not exist "%SECRETS%\forwarding.secret" (
  powershell -Command "[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 } | ForEach-Object { [byte]$_ })) | Out-File -NoNewline -Encoding utf8 '%SECRETS%\forwarding.secret'"
)
set /p FWD_SECRET=<"%SECRETS%\forwarding.secret"
powershell -Command "(Get-Content paper-global.yml) -replace 'secret: .*',\"secret: $env:FWD_SECRET\" | Set-Content paper-global.yml"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: No persistent backup jobs, volume snapshots, or `pg_dump` scheduling are defined. Production data relies solely on Docker named volumes on the host.
ROOT CAUSE: Compose file only declares volumes; no backup sidecar or documented procedure.
EXPLOITABILITY: Low
IMPACT: Ransomware, host disk failure, accidental `docker volume rm`, or corruption of `raids.dat`/`level.dat` (already observed per README_FIX) can cause unrecoverable player progress loss.
FIX: Add a daily backup sidecar or host cron job that runs `pg_dump`, `mysqldump`, and Redis `BGSAVE`/`redis-cli --rdb`, then copies SQLite fallback and world folders to off-host storage.
CODE EXAMPLE:
```yaml
services:
  backup:
    image: offen/docker-volume-backup:v2
    volumes:
      - postgres_data:/backup/postgres:ro
      - mysql_data:/backup/mysql:ro
      - redis_data:/backup/redis:ro
      - ./limyworldstart:/backup/minecraft:ro
      - ./backups:/archive
    environment:
      BACKUP_CRON_EXPRESSION: "0 4 * * *"
      BACKUP_RETENTION_DAYS: "30"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Health checks are only defined for the `websocket` service. PostgreSQL, Redis, and MySQL lack health checks.
ROOT CAUSE: Compose only adds `healthcheck` to the custom-built Node service.
EXPLOITABILITY: None
IMPACT: Docker cannot restart unhealthy data stores; dependent services (`websocket`) may start before databases are ready. `depends_on` without health checks only waits for container start, not actual readiness.
FIX: Add native health checks to all stateful services and switch `depends_on` to `condition: service_healthy`.
CODE EXAMPLE:
```yaml
services:
  postgres:
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d limyworld"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 10s
  websocket:
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Databases and Redis bind to `127.0.0.1` only, but they still listen on a TCP port on the host instead of an isolated internal Docker network.
ROOT CAUSE: No custom bridge network is defined; ports are bound to the loopback interface.
EXPLOITABILITY: Low
IMPACT: Any local process or compromised container can reach the databases. Cross-container traffic is not isolated, and there is no DNS-based service discovery.
FIX: Remove host port bindings for databases and place all services on a private `limyworld` bridge network. Only expose the proxy (25565), web (3000), and WebSocket (3001) ports.
CODE EXAMPLE:
```yaml
services:
  postgres:
    # remove ports entirely
    networks:
      - limyworld
networks:
  limyworld:
    driver: bridge
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: No CPU/memory limits, `ulimits`, or `deploy.resources` constraints are set on any service.
ROOT CAUSE: Compose file omits resource reservations/limits.
EXPLOITABILITY: None
IMPACT: A memory leak in the web app, bot, or a runaway query can exhaust the host and crash the Minecraft servers co-located on the same Windows machine.
FIX: Add resource limits, especially for `postgres`, `redis`, and `mysql`.
CODE EXAMPLE:
```yaml
services:
  postgres:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
        reservations:
          memory: 512M
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Redis is started with `redis-server --requirepass ${REDIS_PASSWORD}` but no persistence policy (AOF/RDB tuning) or `bind`/`protected-mode` hardening is configured.
ROOT CAUSE: Default Redis configuration is used except for password authentication.
EXPLOITABILITY: Low
IMPACT: Up to 60 seconds of auth confirmations, rate-limit counters, and OTP windows can be lost on an unclean restart. RDB snapshots every 60s may not be acceptable for security state.
FIX: Use a custom `redis.conf` with AOF enabled (`appendonly yes`, `appendfsync everysec`) and disable commands dangerous in this context (`rename-command FLUSHALL ""`, `rename-command FLUSHDB ""`).
CODE EXAMPLE:
```bash
appendonly yes
appendfsync everysec
rename-command FLUSHALL ""
rename-command FLUSHDB ""
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/start.bat
CLASS: N/A
METHOD: N/A
DESCRIPTION: The launcher bypasses PostgreSQL readiness checking (`goto database_skipped`) and starts all services concurrently.
ROOT CAUSE: A hardcoded `goto` skips the TCP wait loop.
EXPLOITABILITY: None
IMPACT: Race condition on cold boot: the Next.js site, WebSocket server, and bot may start before PostgreSQL accepts connections, causing fallback to SQLite or crashes.
FIX: Re-enable the readiness loop or use `docker compose up --wait`, and sequence the start so databases are healthy before web/Minecraft components.
CODE EXAMPLE:
```batch
:wait_postgres
powershell -Command "try { ... TcpClient('127.0.0.1',5432) ... } catch { exit 1 }"
if errorlevel 1 (
    if !count! geq 30 exit /b 1
    timeout /t 1 > nul
    goto wait_postgres
)
```
━━━━━━━━━━━━━━━━━━

---

## 2. Database Schema

### 2.1 PostgreSQL

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/03_telegram_2fa.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: `telegram_link_tokens` and `telegram_otp_codes` tables have no indexes on `user_id` or `expires_at`, despite frequent lookups and cleanup operations.
ROOT CAause: Migration creates tables without performance indexes.
EXPLOITABILITY: None
IMPACT: As token/OTP tables grow, `verify_telegram_token`, `save_otp_code`, and cleanup queries perform full table scans, causing latency and lock contention.
FIX: Add composite and partial indexes.
CODE EXAMPLE:
```sql
CREATE INDEX IF NOT EXISTS idx_tg_tokens_user_id ON telegram_link_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_tg_tokens_expires ON telegram_link_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_tg_otp_user_id ON telegram_otp_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_tg_otp_expires ON telegram_otp_codes(expires_at);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/01_init.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: `users.totp_token` is defined as `VARCHAR(32)` in the initial migration and widened to `VARCHAR(512)` in migration 03, but there is no CHECK constraint or application validation on the format/length.
ROOT CAUSE: Schema accepts any string up to 512 chars without format enforcement.
EXPLOITABILITY: Medium
IMPACT: A bug or compromised admin account can store malformed TOTP secrets, breaking 2FA or causing auth loops.
FIX: Add a CHECK constraint validating base32 length (typically 16–32 chars) or store only after application validation. Use a dedicated `totp_secrets` table with rotation metadata.
CODE EXAMPLE:
```sql
ALTER TABLE users ADD CONSTRAINT chk_totp_token_base32
  CHECK (totp_token IS NULL OR totp_token ~ '^[A-Z2-7]{16,32}$');
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/01_init.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: `security_logs` is indexed on `user_id` and `created_at`, but not on `action` or `ip_address`, which are common query filters.
ROOT CAUSE: Initial migration optimized only for user-centric lookups.
EXPLOITABILITY: None
IMPACT: Incident-response queries such as "all failed logins from IP X" or "all 2FA disable actions" degrade as the table grows.
FIX: Add indexes for common filters.
CODE EXAMPLE:
```sql
CREATE INDEX IF NOT EXISTS idx_security_logs_action ON security_logs(action, created_at);
CREATE INDEX IF NOT EXISTS idx_security_logs_ip ON security_logs(ip_address, created_at);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/01_init.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: `audit_logs` has no indexes on `target_user_id` or `action`.
ROOT CAUSE: Table created without performance indexes.
EXPLOITABILITY: None
IMPACT: Admin audit lookups for actions taken against a specific player become slow and can lock the table.
FIX: Add indexes.
CODE EXAMPLE:
```sql
CREATE INDEX IF NOT EXISTS idx_audit_target_user ON audit_logs(target_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action, created_at);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/02_fixes.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: Expired session cleanup is documented as a manual/external job but no scheduler is implemented in the project.
ROOT CAUSE: Migration comments state cleanup should be run externally but the project provides no cron, pg_cron, or systemd timer.
EXPLOITABILITY: None
IMPACT: `user_sessions` and `email_verifications` grow monotonically, bloating indexes and slowing authentication.
FIX: Add a daily `VACUUM`/`DELETE` job. If using pg_cron: `SELECT cron.schedule('0 4 * * *', 'DELETE FROM user_sessions WHERE expires_at < NOW();');` Otherwise add a sidecar or host cron.
CODE EXAMPLE:
```sql
-- pg_cron job
SELECT cron.schedule('cleanup-sessions', '0 4 * * *', $$
  DELETE FROM user_sessions WHERE expires_at < NOW();
  DELETE FROM email_verifications WHERE expires_at < NOW();
  DELETE FROM password_resets WHERE expires_at < NOW();
$$);
```
━━━━━━━━━━━━━━━━━━

### 2.2 SQLite

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/limyworld_bot/database.py
CLASS: _run_sqlite_query
METHOD: N/A
DESCRIPTION: The SQLite fallback opens a new connection per query and runs on the main database file (`limboauth.db`) while LimboAuth may also be writing to it concurrently.
ROOT CAUSE: Bot uses synchronous `sqlite3.connect` in a thread via `asyncio.to_thread` on the same file used by the Minecraft proxy plugin.
EXPLOITABILITY: Medium
IMPACT: Concurrent writes from LimboAuth (register/login) and the bot (link Telegram, toggle 2FA) can cause `database is locked` errors or corruption, especially under load.
FIX: Use WAL mode (`PRAGMA journal_mode=WAL;`) and a connection pool with timeout. Better: eliminate the SQLite fallback for the bot and force it to use PostgreSQL with a circuit breaker.
CODE EXAMPLE:
```python
conn = sqlite3.connect(LIMBOAUTH_DB_PATH, timeout=10.0)
conn.execute("PRAGMA journal_mode=WAL;")
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/03_telegram_2fa_sqlite.sql
CLASS: N/A
METHOD: N/A
DESCRIPTION: `users.two_factor_enabled` is declared `INTEGER NOT NULL DEFAULT 0` in the SQLite migration, but the initial table definition lacks the column; migration 03 is the first time it appears. Existing rows will receive the default and the migration will succeed, but there is no `IF NOT EXISTS` guard on the column addition.
ROOT CAUSE: SQLite `ALTER TABLE ADD COLUMN` does not support `IF NOT EXISTS`.
EXPLOITABILITY: None
IMPACT: Re-running migration 03 will fail with `duplicate column name`. Operational tooling must track applied migrations externally.
FIX: Wrap SQLite migrations in a `schema_migrations` check or use a migration runner such as `golang-migrate`/`flyway`/`dbmate` for both PostgreSQL and SQLite.
CODE EXAMPLE:
```sql
-- Migration framework pseudo-step
-- Only run if version 3 not in schema_migrations
INSERT INTO schema_migrations (version) SELECT 3 WHERE NOT EXISTS (SELECT 1 FROM schema_migrations WHERE version = 3);
```
━━━━━━━━━━━━━━━━━━

### 2.3 Migration parity

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/db/migrations/
CLASS: N/A
METHOD: N/A
DESCRIPTION: No unified migration runner exists. `migrate_tg.py` only creates `telegram_link_tokens`; other migrations are presumably applied by the Next.js app or manually. This is undocumented.
ROOT CAUSE: Project split between SQL files and ad-hoc Python migration.
EXPLOITABILITY: Low
IMPACT: Fresh deployments may have divergent PostgreSQL and SQLite schemas, causing feature breakage (e.g., missing `telegram_id` column) or runtime errors.
FIX: Adopt one migration tool for both engines and record every migration in `schema_migrations`. Document the apply process in README_FIX.
CODE EXAMPLE:
```bash
dbmate -d db/migrations up
```
━━━━━━━━━━━━━━━━━━

### 2.4 MySQL (LuckPerms)

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DATABASE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: MySQL container is created with a generic user `lp_user` and database `limyworld_lp`, but no LuckPerms config was reviewed to confirm least-privilege access or SSL.
ROOT CAUSE: MySQL service added for LuckPerms but configuration not audited.
EXPLOITABILITY: Low
IMPACT: If LuckPerms connects without SSL or with root-equivalent credentials, permission data is exposed to MITM or insider threats.
FIX: Provide and review `luckperms/config.yml` for MySQL connection. Enforce SSL/TLS and a dedicated read/write user with no `GRANT` privileges.
CODE EXAMPLE:
```yaml
storage-method: mysql
mysql:
  host: mysql
  port: 3306
  database: limyworld_lp
  username: lp_user
  password: ${MYSQL_PASSWORD}
  ssl: true
```
━━━━━━━━━━━━━━━━━━

---

## 3. Telegram Bot

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: Bot
METHOD: redis_listener
DESCRIPTION: User-controlled fields (`player`, `ip`, `code`, `last_ip`) are rendered with `parse_mode="Markdown"` without escaping.
ROOT CAUSE: `aiogram` Markdown mode treats `_` and `*` as formatting. The bot interpolates external strings directly into message text.
EXPLOITABILITY: Medium
IMPACT: A player named `_user_` or with underscores in data can break message formatting or inject clickable Markdown links, leading to phishing. While not full code execution, it degrades trust and UI.
FIX: Escape Markdown meta-characters using `aiogram.utils.formatting` or switch to `parse_mode="HTML"` with `html.escape` on all dynamic values.
CODE EXAMPLE:
```python
from aiogram.utils.formatting import Text, Code
from html import escape

await bot.send_message(
    chat_id=telegram_id,
    text=f"Player: <code>{escape(player)}</code>\nIP: <code>{escape(ip)}</code>",
    parse_mode="HTML"
)
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: N/A
METHOD: toggle_2fa_handler / verify_otp_handler
DESCRIPTION: OTP codes are stored in an in-memory `pending_actions` dict and never persisted to the database. A bot restart clears all pending 2FA flows.
ROOT CAUSE: `pending_actions` is a Python dictionary with TTL cleanup but no durable backing store.
EXPLOITABILITY: None
IMPACT: Players mid-flow lose their OTP after a deployment/restart; support overhead increases. More importantly, `MAX_PENDING_ACTIONS` is global, so one malicious or scripted user can exhaust the 1000-slot store and deny 2FA to others.
FIX: Store pending OTPs in Redis with TTL or in `telegram_otp_codes` table (already exists). Key by `(user_id, action)` and enforce per-user rate limits.
CODE EXAMPLE:
```python
await r.setex(f"2fa_pending:{user_id}", PENDING_ACTION_TTL, json.dumps({"code": code, "enable": enable}))
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: N/A
METHOD: auth_callback_handler
DESCRIPTION: `auth_callback_handler` splits `callback.data` on `:` and uses `parts[1]` as the player identifier without format validation, then publishes directly to Redis.
ROOT CAUSE: No validation that `player` matches the configured nickname regex or that `parts` has exactly two elements.
EXPLOITABILITY: Medium
IMPACT: A malformed callback payload (e.g., `auth_approve:`) publishes a JSON with an empty player, causing downstream auth listeners to misbehave. Crafted names with `:` could shift payload fields.
FIX: Validate callback data structure and player name against the same regex used by LimboAuth (`^[A-Za-z0-9_]{3,16}$`).
CODE EXAMPLE:
```python
import re
parts = callback.data.split(":")
if len(parts) != 2 or not re.match(r'^[A-Za-z0-9_]{3,16}$', parts[1]):
    await callback.answer("Invalid request", show_alert=True)
    return
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: BOT
FILE: /mnt/d/LIMYWORLD/limyworld_bot/database.py
CLASS: N/A
METHOD: init_db
DESCRIPTION: `asyncpg.create_pool` is called with default pool sizing (`min_size=1`, `max_size=10`) and a 2-second timeout, with no connection retry, SSL enforcement, or prepared statement cache tuning.
ROOT CAUSE: Minimal database initialization.
EXPLOITABILITY: None
IMPACT: Under concurrent Telegram users the 10-connection pool saturates quickly; slow queries or LimboAuth contention cause `TimeoutError` and fallback to SQLite.
FIX: Configure pool sizing based on expected load, enable SSL, and add a circuit breaker/retry wrapper.
CODE EXAMPLE:
```python
pool = await asyncpg.create_pool(
    DATABASE_URL,
    min_size=5,
    max_size=50,
    command_timeout=10,
    ssl='require',
    max_inactive_connection_lifetime=300
)
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworld_bot/database.py
CLASS: N/A
METHOD: verify_telegram_token
DESCRIPTION: Token verification and deletion are two separate queries not wrapped in a transaction. A failure between `SELECT` and `DELETE` can allow token reuse.
ROOT CAUSE: Each query uses an independently acquired connection; no `async with conn.transaction()` is used.
EXPLOITABILITY: Low
IMPACT: Under rare error conditions a one-time Telegram link token could be reused to hijack an account link.
FIX: Wrap read-and-delete in a transaction.
CODE EXAMPLE:
```python
async with pool.acquire() as conn:
    async with conn.transaction():
        row = await conn.fetchrow("SELECT user_id FROM telegram_link_tokens WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP FOR UPDATE", token)
        if row:
            await conn.execute("DELETE FROM telegram_link_tokens WHERE token = $1", token)
            return row['user_id']
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BOT
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: N/A
METHOD: check_otp_rate_limit
DESCRIPTION: A new Redis connection is created and closed for every OTP rate-limit check and for every auth callback.
ROOT CAUSE: `aioredis.from_url` is called inline instead of using a shared connection pool.
EXPLOITABILITY: None
IMPACT: High overhead and connection churn under load. Redis connection exhaustion or latency causes rate-limit checks to fail-closed, blocking legitimate 2FA flows.
FIX: Use a single Redis connection/pool initialized in `main()` and passed as a dependency, or use a connection pool with max connections.
CODE EXAMPLE:
```python
redis_pool = aioredis.ConnectionPool.from_url(redis_url, max_connections=20)
r = aioredis.Redis(connection_pool=redis_pool)
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BOT
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: N/A
METHOD: redis_listener
DESCRIPTION: The Redis listener reconnects with exponential backoff but does not log or alert on repeated failures, and messages from `limyworld:bot_messages` are not authenticated beyond Redis password.
ROOT CAUSE: Any process that can authenticate to Redis can publish to the channel.
EXPLOITABILITY: Low
IMPACT: A compromised container/service can send fake 2FA requests or spoof admin messages to all linked Telegram accounts.
FIX: Sign messages with HMAC and verify signature in the listener. Add structured logging/alerts for repeated connection failures.
CODE EXAMPLE:
```python
import hmac, hashlib
sig = hmac.new(REDIS_MSG_SECRET, json.dumps(data).encode(), hashlib.sha256).hexdigest()
data['_sig'] = sig
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BOT
FILE: /mnt/d/LIMYWORLD/limyworld_bot/bot.py
CLASS: N/A
METHOD: cmd_start
DESCRIPTION: `message.text.split(maxsplit=1)` is used to extract the deep-link token, but no length or format validation is performed before passing it to `db.verify_telegram_token`.
ROOT CAUSE: Token extracted without validation.
EXPLOITABILITY: Low
IMPACT: Extremely long deep-link payloads can be passed to the database, causing log bloat or query performance issues. Token format not enforced.
FIX: Validate token format (e.g., 32-char hex) before querying.
CODE EXAMPLE:
```python
token = parts[1]
if not re.match(r'^[a-f0-9]{32}$', token):
    await message.answer("Invalid link.")
    return
```
━━━━━━━━━━━━━━━━━━

---

## 4. Server Configs

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/velocity.toml
CLASS: N/A
METHOD: N/A
DESCRIPTION: `online-mode = false` disables Mojang authentication and relies entirely on LimboAuth for identity. Combined with `force-key-authentication = false` and backend `online-mode=false`, the stack cannot cryptographically prove player identity.
ROOT CAUSE: Intentional support for cracked/offline clients.
EXPLOITABILITY: Critical
IMPACT: Without strong forwarding-secret discipline and LimboAuth password/TOTP enforcement, name spoofing and session hijacking are trivial if the forwarding secret leaks or if a backend port is exposed.
FIX: Accept the offline-mode trade-off only if (1) forwarding secret is strong and rotated, (2) LimboAuth `min-password-length` is raised, (3) backend ports are firewalled to the proxy only, and (4) `force-key-authentication` is enabled for online-mode clients.
CODE EXAMPLE:
```toml
force-key-authentication = true
[servers]
survival = "10.0.0.4:25567"
lobby = "10.0.0.3:25566"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: CONFIG
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/server.properties
CLASS: N/A
METHOD: N/A
DESCRIPTION: Backend `max-players=20` conflicts with proxy `show-max-players=100`. Only 20 players can join the single survival backend.
ROOT CAUSE: `server.properties` left at default 20.
EXPLOITABILITY: None
IMPACT: Server will appear to accept 100 players but will start kicking at 21 concurrent players.
FIX: Align `max-players` with intended capacity or, better, deploy multiple survival shards behind Velocity and use a consistent total cap.
CODE EXAMPLE:
```properties
max-players=100
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: CONFIG
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/velocity.toml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Backend servers are configured as `127.0.0.1` ports. The Docker Compose setup runs databases in containers, but Velocity and the Minecraft backends are launched outside Docker via `start.bat` on the Windows host.
ROOT CAUSE: Architecture mixes containerized and bare-metal processes.
EXPLOITABILITY: None
IMPACT: Cannot scale backends independently or move them to another host. The proxy cannot benefit from Docker service discovery. The entire stack is tied to one Windows machine.
FIX: Containerize Velocity, lobby, and survival backends or migrate to Linux hosts with proper networking. Use internal DNS names (`survival-1`, `survival-2`) for backend registration.
CODE EXAMPLE:
```yaml
services:
  velocity:
    image: limyworld/velocity
    networks: [limyworld]
  survival-1:
    image: limyworld/purpur
    networks: [limyworld]
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/plugins/limboauth/config.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: `min-password-length: 4` is well below modern standards.
ROOT CAUSE: LimboAuth default or operator choice not hardened.
EXPLOITABILITY: High
IMPACT: Brute-force/credential-stuffing attacks against short passwords succeed quickly, bypassing TOTP if the password is leaked.
FIX: Raise to at least 12 characters and enforce `check-password-strength: true` with a larger unsafe-password list.
CODE EXAMPLE:
```yaml
main:
  min-password-length: 12
  bcrypt-cost: 12
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/config/paper-global.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: `unsupported-settings` explicitly enables duplication/overflow exploits (`allow-piston-duplication`, `allow-grindstone-overstacking`, `allow-headless-pistons`, `allow-permanent-block-break-exploits`).
ROOT CAUSE: Paper defaults overridden for vanilla parity or gameplay preference.
EXPLOITABILITY: High
IMPACT: Known item-duplication and world-corruption exploits are re-enabled, allowing economic inflation and griefing at any player count.
FIX: Disable all four flags unless the server economy has been explicitly designed around duplication.
CODE EXAMPLE:
```yaml
unsupported-settings:
  allow-grindstone-overstacking: false
  allow-headless-pistons: false
  allow-permanent-block-break-exploits: false
  allow-piston-duplication: false
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: CONFIG
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/server.properties
CLASS: N/A
METHOD: N/A
DESCRIPTION: Server version is Paper/Purpur 1.20.1, which is outdated and has known CVEs (e.g., item deletion, chunk corruption, DoS). No ViaVersion/ViaBackwards is present to support modern clients.
ROOT CAUSE: Fixed JAR version `purpur-1.20.1-2062.jar`.
EXPLOITABILITY: High
IMPACT: Publicly disclosed exploits for 1.20.1 can be used against the server. Players on newer clients cannot join.
FIX: Upgrade to latest supported Purpur/Paper (1.20.6/1.21.x) and re-add ViaVersion/ViaBackwards on backends only.
CODE EXAMPLE:
```batch
purpur-1.21.x-XXXX.jar
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/plugins/limboauth/config.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: LimboAuth uses a static `verify-key: "MxoAEtxxSqVcViEPhAdoAoKk"` for its optional client mod.
ROOT CAUSE: Hardcoded shared secret in plugin config.
EXPLOITABILITY: Low
IMPACT: If the client-mod feature is used, this key must be secret. Leakage allows forged mod sessions.
FIX: Generate a fresh random key and inject it at build/deploy time.
CODE EXAMPLE:
```yaml
mod:
  enabled: false  # disable until client-mod integration is required
  verify-key: "${LIMBOAUTH_MOD_VERIFY_KEY}"
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/config/paper-global.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: `timings.enabled: true` with `server-name-privacy: false` and `verbose: true` can leak internal IPs, plugin names, and configuration in public timings reports.
ROOT CAUSE: Timings enabled in production configuration.
EXPLOITABILITY: Low
IMPACT: Attackers can fingerprint the exact software stack and exploit versions.
FIX: Disable timings in production or set `server-name-privacy: true` and restrict report access.
CODE EXAMPLE:
```yaml
timings:
  enabled: false
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: CONFIG
FILE: /mnt/d/LIMYWORLD/limyworldstart/survival/server.properties
CLASS: N/A
METHOD: N/A
DESCRIPTION: `view-distance=6`, `simulation-distance=4`, and `max-players=20` are configured for 4 GB RAM. This is insufficient for 100 concurrent players and will cause severe TPS loss.
ROOT CAUSE: Single backend with conservative defaults.
EXPLOITABILITY: None
IMPACT: Player experience degrades rapidly beyond ~30 active players; mobs/Redstone behave inconsistently.
FIX: For 100+ players, split into multiple survival shards or dedicated minigame/RP instances and lower `view-distance`/`simulation-distance` to 4-5. Use Spark timings to tune.
CODE EXAMPLE:
```properties
view-distance=5
simulation-distance=4
max-players=80
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: CONFIG
FILE: /mnt/d/LIMYWORLD/limyworldstart/proxy/plugins/limboapi/config.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: `max-unknown-packet-length: 2048` and related packet limits may be too permissive for LimboAPI auth limbo.
ROOT CAUSE: Default LimboAPI limits used.
EXPLOITABILITY: Medium
IMPACT: Auth-limbo DoS via oversized/custom packets before players authenticate.
FIX: Tighten `max-unknown-packet-length` and `max-single-generic-packet-length` for the auth limbo, and place rate limits upstream (e.g., `iptables`/`nftables`, Cloudflare Spectrum, or Velocity rate-limit plugin).
CODE EXAMPLE:
```yaml
main:
  max-unknown-packet-length: 512
  max-single-generic-packet-length: 1024
```
━━━━━━━━━━━━━━━━━━

---

## 5. Plugin Inventory & Compatibility

| Server | Plugin | Version | Risk Note |
|---|---|---|---|
| Survival | EssentialsX | 2.22.0 | Widely used; ensure `spawn.yml` and kits are reviewed for econ exploits. |
| Survival | WorldEdit | 7.3.1 | Powerful; restrict to trusted ranks. |
| Survival | WorldGuard | 7.0.9 | Critical for RP regions; verify flags. |
| Survival | Towny | 0.103.0.0 | Core RP plugin; economy integration with Vault must be audited. |
| Survival | SiegeWar | 3.6.1 | War mechanics can be grief vectors. |
| Survival | QuickShop-Hikari | 6.2.0.11 | Shop exploits/hopper stealing must be patched. |
| Survival | GrimAC | 2.3.74 | Anticheat; keep updated. |
| Survival | DiscordSRV | unversioned | Bridges chat; review `config.yml` for data leakage. |
| Survival | BlueMap | 5.10 | Web map may expose base coords; check access controls. |
| Survival | LimyTownHelper | custom | Source not reviewed; custom jar is a trust boundary. |
| Survival | LIMYCHAT | custom | Source not reviewed. |
| Survival | NinjaCombat | 0.2 | Custom/uncommon; review for bugs. |
| Proxy | LimboAuth | 1.1.14 | Holds credentials; hardcoded DB password found. |
| Proxy | LimboAPI | 1.1.26 | Auth limbo; packet limits need hardening. |
| Proxy | Geyser-Velocity | latest | Bedrock bridge; keep in sync with Floodgate. |
| Proxy | Floodgate | unversioned | Bedrock auth; key rotation needed. |
| Proxy | SkinsRestorer | unversioned | External API calls; potential rate-limit/ban issues. |
| Proxy | LuckPerms-Velocity | 5.5.59 | Latest-ish; MySQL SSL must be confirmed. |

**General plugin risks:**
- Multiple custom/unversioned JARs (`LimyTownHelper.jar`, `LIMYCHAT.jar`, `ninjacombat-0.2.jar`) are in the plugin path without source review. Treat them as high-trust components.
- Duplicates were removed per README_FIX, but `BlueSlimeCore.jar` and `CMILib1.5.9.9.jar` suggest CMI dependencies may still be present even though EssentialsX is used — verify no duplicate economy providers.

---

## 6. Documentation Consistency

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DOCUMENTATION
FILE: /mnt/d/LIMYWORLD/README_FIX.md
CLASS: N/A
METHOD: N/A
DESCRIPTION: README_FIX instructs the operator to run `start.bat`, which regenerates `forwarding.secret` on every launch, but does not mention updating the backend `paper-global.yml` secret.
ROOT CAUSE: Documentation written after fixes but not reconciled with launcher behavior.
EXPLOITABILITY: None
IMPACT: Operators following README_FIX will encounter modern-forwarding mismatch and may follow unsafe workarounds.
FIX: Update README_FIX to describe the single-source-of-truth secret generation/templating step and remove the `start.bat` GUID regeneration.
CODE EXAMPLE:
```markdown
1. Ensure `forwarding.secret` and `paper-global.yml` use the same Velocity secret.
2. Do not let `start.bat` regenerate `forwarding.secret` automatically.
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: DOCUMENTATION
FILE: /mnt/d/LIMYWORLD/commands_list.txt
CLASS: N/A
METHOD: N/A
DESCRIPTION: `commands_list.txt` only lists basic LimboAuth, Towny, and menu commands. It omits admin commands from WorldEdit, LuckPerms, Towny admin, Essentials moderation, and LimboAuth admin.
ROOT CAUSE: Command list not exhaustive.
EXPLOITABILITY: None
IMPACT: New moderators/admins lack a complete reference; permission mistakes are likely.
FIX: Expand the command list and cross-reference with `permissions_setup.txt` for each rank.
CODE EXAMPLE:
```text
## Admin / Moderation
- /lp user <user> parent add <group>
- /townyadmin town <town> delete
- /limboauth forceregister <nick> <password>
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: DOCUMENTATION
FILE: /mnt/d/LIMYWORLD/DIAGNOSTIC_AND_FIX.md
CLASS: N/A
METHOD: N/A
DESCRIPTION: The TAB/PlaceholderAPI diagnostic correctly documents the `%papi_*%` syntax, but it does not warn that scoreboard updates every tick and heavy PlaceholderAPI parsing can cause TPS loss.
ROOT CAUSE: Diagnostic focused on correctness, not performance.
EXPLOITABILITY: None
IMPACT: Large scoreboard/placeholder usage may contribute to lag at higher player counts.
FIX: Add a performance note recommending static placeholders where possible and enabling TAB's async placeholders.
CODE EXAMPLE:
```markdown
> Performance note: PlaceholderAPI expansions that query the database synchronously (Towny, Vault) can lag the main thread. Enable TAB async placeholders and cache values.
```
━━━━━━━━━━━━━━━━━━

---

## 7. Production Readiness by Scale

| Players | Current Capability | Blockers |
|---|---|---|
| 100 | Proxy shows 100 slots, but single survival backend caps at 20; RAM 4 GB likely supports ~30-50 active players at view-distance 6. | `max-players=20`, single backend, no horizontal scaling, no DDoS/rate-limiting. |
| 500 | Not achievable on current architecture. | Single backend, single proxy, single Redis, single Postgres on one Windows host. |
| 1k | Not achievable. | Requires Linux container orchestration (Docker Compose swarm/K8s), multiple survival shards, read replicas, CDN, and dedicated firewall. |
| 5k | Not achievable. | Requires sharded proxies (multiple Velocity instances with HAProxy/AnvilConnect), regional backend instances, separate MySQL/Postgres clusters, and object storage for backups. |
| 10k+ | Not achievable. | Requires cloud-native architecture, horizontal autoscaling, message queue (Kafka/NATS), global Anycast proxy, and dedicated SRE/monitoring. |
| 50k | Not achievable. | Requires enterprise-grade Minecraft hosting architecture (multi-region proxies, shard orchestration, separate auth services, 24/7 NOC). |

**Scaling recommendations:**
1. **Immediate (<100):** Fix `max-players`, rotate secrets, enable WAL on SQLite fallback, add backups.
2. **100–500:** Containerize all components on Linux, add at least one more survival backend, use Velocity `try` order and per-server player caps, move databases to dedicated hosts.
3. **500–5k:** Introduce read replicas for Postgres, Redis Sentinel/Cluster, a message queue for cross-server events, and a reverse proxy with TLS termination.
4. **5k+:** Evaluate multi-proxy solutions, shard by world/region, and adopt infrastructure-as-code.

---

## 8. Sub-scores

- **Infrastructure sub-score: 38/100**
  - Positives: databases bind to loopback, Redis requires password, websocket has a healthcheck, Docker image runs as non-root.
  - Negatives: no backups, no custom network, no resource limits, mixed container/bare-metal architecture, healthchecks missing for data stores, secrets on disk, no monitoring.

- **Database sub-score: 52/100**
  - Positives: reasonable normalization, foreign keys, `schema_migrations` concept, partial indexes for active bans, case-insensitive nickname uniqueness.
  - Negatives: missing indexes on Telegram/token tables, no migration runner, SQLite fallback collides with LimboAuth, no cleanup scheduler implemented, TOTP format unchecked, no SSL enforcement.

- **Bot sub-score: 35/100**
  - Positives: private-chat enforcement, rate-limiting concept, TTL cleanup, fail-closed Redis errors, sanitized logging.
  - Negatives: leaked bot token, Markdown/HTML injection via user data, in-memory OTP storage, no transaction around token use, per-call Redis connections, no HMAC on pub/sub, no input validation on callback data.

---

## 9. Summary — Top 10 Critical/High Issues

1. **Exposed Telegram bot token** in `/mnt/d/LIMYWORLD/limyworld_bot/.env` — revoke immediately.
2. **Hardcoded LimboAuth PostgreSQL password** in `limboauth/config.yml` with `sslmode=disable`.
3. **Hardcoded Velocity forwarding secret** in `paper-global.yml` and `forwarding.secret`.
4. **`start.bat` regenerates `forwarding.secret`** on every launch, desynchronizing proxy/backends.
5. **Offline-mode proxy + weak forwarding discipline** enables name spoofing if secret leaks.
6. **No backup strategy** for Postgres, Redis, MySQL, SQLite, or world files in Docker/Compose.
7. **Backend `max-players=20`** blocks the proxy's advertised 100 slots.
8. **Outdated server version (1.20.1)** with known vulnerabilities and no ViaVersion for modern clients.
9. **Bot stores OTP codes in memory**, losing state on restart and allowing global store exhaustion.
10. **Bot renders user-controlled data with Markdown** without escaping, enabling UI/phishing injection.

---

*End of audit report.*
