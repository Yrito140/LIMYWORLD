# LIMYWORLD OMEGA AUDIT PROTOCOL V10 — FINAL REPORT

**Project:** LIMYWORLD  
**Audit date:** 2026-07-09  
**Scope:** Full-stack Minecraft project (Velocity proxy, Purpur/Paper 1.20.1 backends, custom LimyTownHelper Java plugin, Next.js 19 website, aiogram Telegram bot, PostgreSQL/SQLite/MySQL/Redis, Docker Compose)  
**Goal:** Assess readiness to operate as a commercial Minecraft project with 5 000–50 000 online players.

---

## EXECUTIVE SUMMARY

LIMYWORLD is an ambitious Russian-language Minecraft RP/economy project built around Towny, a custom GUI plugin, a web store, and Telegram-backed 2FA. The codebase shows deliberate security effort (Argon2id, refresh-token rotation, TOTP, CSP, Redis command whitelisting, LimboAuth integration), but it is currently **not production-ready** for a large commercial launch. Multiple **compile-blocking errors** in the custom Java plugin, **secrets committed in plaintext**, **economy overwrite bugs**, **weak Minecraft server hardening**, and **single-node architecture** block any scaled deployment.

**Key blockers**
1. The custom plugin `LimyTownHelper` does not compile due to three signature mismatches.
2. Production secrets (Telegram bot token, DB password, JWT/TOTP keys, Velocity forwarding secret) are stored in plaintext `.env`/`.yml` files.
3. The economy implementation overwrites the website donation balance with in-game Vault balance.
4. Rank synchronization wipes all LuckPerms groups, stripping donor/staff ranks on login.
5. The proxy is offline-mode, backend `max-players=20` while proxy advertises 100, and 1.20.1 is an outdated, vulnerable server version.
6. Single-node WebSocket, single PostgreSQL/Redis, no backups, no monitoring, no horizontal scaling path.

**Overall verdict:** The project is viable as a small hobby/closed-beta server (<50 concurrent players) after the compile errors and secrets are fixed, but it requires substantial architectural rework to support 1 000+ concurrent players and a near-complete rebuild to approach 5 000–50 000.

---

## PHASE 1 — PROJECT MAP

### 1.1 Project Tree

```
D:\LIMYWORLD
├── .agents/                 # AI agent rule files
├── .git/                    # Git repository
├── .vscode/                 # VS Code settings
├── ai_prompt.md             # Prompt engineering notes
├── commands_list.txt        # Partial player command reference
├── DIAGNOSTIC_AND_FIX.md    # Troubleshooting notes (TAB/placeholder)
├── docker-compose.yml       # Postgres, Redis, MySQL, WebSocket containers
├── permissions_setup.txt    # LuckPerms rank outline
├── README_FIX.md            # Operator launch instructions
├── start.bat                # Windows launcher for proxy + backends
│
├── db/migrations/           # PostgreSQL + SQLite schema migrations
├── java/jdk-21.0.11+10/     # Bundled JDK
├── limyworld_bot/           # Python aiogram Telegram bot
│   ├── bot.py               # Bot handlers, Redis listener
│   ├── database.py          # asyncpg + sqlite3 data access
│   └── migrate_tg.py        # Telegram token table migration
├── limyworldstart/          # Minecraft server runtime
│   ├── plugin-src/          # Custom LimyTownHelper Java source
│   ├── proxy/               # Velocity proxy + LimboAuth/LimboAPI/Geyser/Floodgate
│   ├── survival/            # Purpur/Paper survival backend
│   └── lobby/               # Purpur/Paper lobby backend
├── maven_extracted/         # Bundled Maven
├── node/node-v20.12.2/      # Bundled Node.js
├── python/                  # Bundled Python runtime
└── site/                    # Next.js 19 website + standalone WebSocket server
    ├── src/app/             # Pages (Next.js App Router)
    ├── src/app/api/         # API routes (auth, profile, admin, checkout)
    ├── src/components/      # React UI components
    ├── src/hooks/           # Custom hooks
    ├── src/lib/             # Auth, DB, Redis, TOTP, rate-limiting, validation
    ├── src/websocket/       # Standalone Node.js WebSocket server
    └── package.json
```

### 1.2 Module Tree

| Module | Runtime | Responsibility |
|--------|---------|----------------|
| Velocity Proxy | Java 21 | Player routing, LimboAuth gate, Geyser/Floodgate Bedrock bridge |
| LimboAuth/LimboAPI | Java | In-game password + 2FA authentication limbo |
| Survival Backend | Purpur 1.20.1 | Main RP/economy/Towny world |
| Lobby Backend | Purpur 1.20.1 | Spawn/queue lobby |
| LimyTownHelper | Bukkit plugin | Auth commands, GUI menus, stats publishing, Redis integration |
| Next.js Site | Node 20 | Web frontend, REST API, admin panel, store checkout |
| WebSocket Server | Node 20 | Real-time online-player / stats broadcast |
| Telegram Bot | Python 3 | 2FA OTP delivery, account linking, admin notifications |
| PostgreSQL | Docker | Primary relational data (users, sessions, bans, economy) |
| MySQL | Docker | LuckPerms permission storage |
| Redis | Docker | Stats pub/sub, rate limits, session cache, OTP cross-server |
| SQLite | File | LimboAuth fallback + bot fallback |

### 1.3 Dependency Tree (key integrations)

```
Player
  → Velocity Proxy (LimboAuth → PostgreSQL/SQLite)
  → Survival / Lobby (Purpur/Paper)
      → LimyTownHelper
          → PostgreSQL/SQLite (HikariCP)
          → Redis (Jedis)
          → Vault → EssentialsX economy
          → LuckPerms (MySQL/PostgreSQL)
          → Towny
      → EssentialsX, WorldEdit, WorldGuard, Towny, SiegeWar, QuickShop, GrimAC, BlueMap, etc.
  → Next.js website
      → PostgreSQL (pg)
      → Redis (ioredis)
      → SQLite fallback (sqlite3)
      → LimboAuth SQLite
      → WebSocket server
  → Telegram Bot
      → PostgreSQL (asyncpg)
      → Redis (aioredis)
      → LimboAuth SQLite
```

### 1.4 Plugin Tree

**Proxy plugins**
- LimboAuth 1.1.14 (auth gate)
- LimboAPI 1.1.26 (auth limbo)
- Geyser-Velocity + Floodgate (Bedrock)
- SkinsRestorer, LuckPerms-Velocity

**Survival plugins**
- LimyTownHelper (custom)
- LIMYCHAT (custom)
- EssentialsX 2.22.0, WorldEdit 7.3.1, WorldGuard 7.0.9
- Towny 0.103.0.0, SiegeWar 3.6.1
- QuickShop-Hikari 6.2.0.11, GrimAC 2.3.74
- BlueMap 5.10, DiscordSRV, NinjaCombat 0.2

### 1.5 Database Tree

| Store | Engine | Data | Notes |
|-------|--------|------|-------|
| Primary | PostgreSQL 16 | users, sessions, bans, economy, admin logs, audit logs | LimboAuth via `AUTH` view + trigger |
| Permissions | MySQL 8 | LuckPerms users/groups | SSL unverified |
| Cache / PubSub | Redis 7 | sessions, rate limits, stats, 2FA confirmations | Password only, no TLS |
| Auth fallback | SQLite | LimboAuth `limboauth.db` | Shared file with bot |
| Site fallback | SQLite/in-memory | Synthetic users | Dangerous in production |

### 1.6 Network Tree

```
Internet
  → Cloudflare / reverse proxy (assumed)
      → 25565 Velocity (Minecraft)
      → 3000 Next.js web
      → 3001 WebSocket stats
  → Host loopback
      → 5432 PostgreSQL
      → 6379 Redis
      → 3306 MySQL
```

### 1.7 Event Tree

| Source | Event | Handler | Risk |
|--------|-------|---------|------|
| Bukkit | PlayerJoinEvent | `PlayerListener.onPlayerJoin` | Sync DB ban check |
| Bukkit | PlayerQuitEvent | `PlayerListener.onPlayerQuit` | Sync DB stats flush |
| Bukkit | AsyncPlayerChatEvent | `PlayerListener.onPlayerChat`, `ChatInputCollector` | Input collection, auth blocking |
| Bukkit | InventoryClickEvent | `GuiManager` | GUI routing |
| Bukkit | PlayerCommandPreprocessEvent | `LimyTownHelper.onPlayerCommandPreprocess` | Menu command overrides |
| Redis | `limyworld:deliveries` | `RedisSubscriber.handleMessage` | Command dispatch whitelist |
| Redis | `limyworld:auth_confirmations` | `RedisSubscriber.handleAuthConfirmation` | 2FA confirm/deny |
| Redis | `limyworld:bot_messages` | Telegram bot | 2FA request delivery |
| Redis | `limyworld:stats` | WebSocket server | Public stats broadcast |

### 1.8 Command Tree

| Command | Executor | Permission | Notes |
|---------|----------|------------|-------|
| /login, /l | AuthCommandExecutor | everyone | No brute-force lockout |
| /register, /reg | AuthCommandExecutor | everyone | Inserts row if absent |
| /2fa | AuthCommandExecutor | everyone | Validates Telegram OTP |
| /menu, /m | MainMenu | everyone | Routes to submenus |
| /tmenu, /tm | TownyMenu | everyone | Towny GUI wrapper |
| /shop, /donate | RanksMenu/ShopMenu | everyone | Opens donation GUI |
| /economy, /bal | EconomyMenu | everyone | Balance + transfer |
| /profile | ProfileMenu | everyone | Password/email/2FA |
| /warps | WarpsMenu | everyone | Teleport GUI |
| /daily | DailyRewardsMenu | everyone | Non-atomic claim |
| /punish | PunishMenu | limyworld.staff | Custom command possible |
| /admin | AdminMenu | limyworld.admin | Synchronous logging |
| /glow | LimyTownHelper | limyworld.glow | Toggle glow effect |

### 1.9 Permission Tree

- `limyworld.admin` — Admin GUI
- `limyworld.staff` — Punish GUI
- `limyworld.glow` — Glow toggle
- Standard Towny/Essentials/LuckPerms ranks: player, vip, vip+, premium, hero, ultra, legend, helper, moder, gladmin, owner

---

## PHASE 2 — STATIC ANALYSIS SUMMARY

### 2.1 Java plugin (`LimyTownHelper`)

**Architecture:** Single-plugin monolith. `LimyTownHelper` owns service wiring; `DatabaseManager` owns SQL; `RedisPublisher/Subscriber` own messaging; `GuiManager` routes inventory clicks by title. GUI menus implement `GuiPage`. The design is straightforward but violates separation of concerns: GUI classes call `performCommand` for Towny/Essentials actions instead of using APIs, and admin actions log synchronously to the DB.

**Code quality:** Mixed. Recent refactor comments show intent to reduce god-class size, but the code still has `e.printStackTrace()`, hard-coded Russian titles, and missing methods. No unit tests. No build wrapper.

**Concurrency:** Uses `ConcurrentHashMap` for auth/session state, which is good. However, join/quit DB operations are synchronous on the main thread, and `RedisSubscriber` runs a blocking Jedis subscription in a manually managed thread.

**API usage:** Towny, Vault, LuckPerms APIs are used but some calls are fragile (`TownyAPI.getInstance().getResidentTownOrNull` without null checks in all paths). `applyLoadedStats` destructively clears LuckPerms inheritance nodes.

### 2.2 Next.js site

**Architecture:** App Router, API routes for auth/profile/admin/checkout, standalone WebSocket server. State is split between JWT access tokens (15 min), refresh tokens (7 days in DB), and Redis rate limits.

**Code quality:** TypeScript with `tsc --noEmit` passing. ESLint times out. No tests. Uses `console.*` logging. Hard-coded DB pool size (20). Conditional secure-cookie logic.

**Security posture:** Argon2id hashing, refresh-token rotation, TOTP enrollment, email verification tokens, rate limiting, CSP middleware. However, secrets are committed in `.env`, TOTP secrets are reversibly encrypted, CSRF protection is missing, and the checkout is non-atomic.

### 2.3 Telegram bot

**Architecture:** aiogram 3 bot, listens to `limyworld:bot_messages` Redis channel, stores pending 2FA in an in-memory dict, uses asyncpg + sqlite3 fallback.

**Code quality:** No tests. Markdown/HTML injection via user data. Per-call Redis connections. No HMAC on Redis messages. OTP state is in-memory and not durable.

### 2.4 Database schema

**Architecture:** PostgreSQL primary with `AUTH` view + trigger to make LimboAuth think it is talking to H2. SQLite fallback mirrors PostgreSQL schema manually. MySQL for LuckPerms. Redis for cache/pubsub.

**Code quality:** Reasonable normalization, FKs, partial indexes for bans, schema_migrations concept. Missing indexes on Telegram tables, no migration runner, no automated cleanup job.

---

## PHASE 3 & 4 — BUGS AND DEEP JAVA AUDIT FINDINGS

The detailed findings are recorded in:
- `/mnt/d/LIMYWORLD/.kimchi/docs/java_plugin_audit.md`
- `/mnt/d/LIMYWORLD/.kimchi/docs/site_audit.md`
- `/mnt/d/LIMYWORLD/.kimchi/docs/infrastructure_db_audit.md`

The following is a **consolidated severity-ranked** summary of the most important issues.

### CRITICAL

1. **Compile failure: `DatabaseManager.Config` constructor arity mismatch**  
   `LimyTownHelper.onEnable()` passes 11 arguments; constructor requires 12 (`failClosed`). Plugin cannot build.

2. **Compile failure: `savePlayerData` arity mismatch**  
   `LimyTownHelper.syncPlayerDataToDb()` calls a non-existent 7-argument overload.

3. **Compile failure: missing methods in `LimyTownHelper`**  
   `PlayerListener` calls `isBackendLoginRequired()` and `clearLoginAttempts(UUID)`, which do not exist.

4. **Production secrets in plaintext `.env`/`.yml` files**  
   Telegram bot token, PostgreSQL password, JWT secrets, TOTP encryption key, Velocity forwarding secret, LimboAuth DB password are committed or stored in working-tree files.

5. **Redis delivery whitelist allows privilege escalation and item spawning**  
   `RedisSubscriber` permits `give`, `lp user ... parent add/set`, and `broadcast`. Anyone who can publish to Redis can grant donor ranks, spawn items, or send phishing broadcasts.

6. **TOTP secrets stored reversibly on the server**  
   `site/src/lib/totp.ts` encrypts secrets with AES so the server can decrypt them. A DB breach defeats 2FA globally.

7. **Offline-mode proxy with weak identity guarantees**  
   `velocity.toml` has `online-mode=false`, `force-key-authentication=false`. Identity relies entirely on LimboAuth and forwarding-secret discipline.

8. **Velocity forwarding secret mismatch / hardcoded secret**  
   `paper-global.yml` contains a hardcoded secret; `start.bat` regenerates `forwarding.secret` each run. Backends and proxy desynchronize.

9. **Economy overwrite: Vault balance writes to donation `users.balance`**  
   `syncPlayerDataToDb` ignores `economy.save-game-balance-to-users-balance` and `economy.game-balance-column`, overwriting website donate balance.

10. **LuckPerms rank sync wipes all inheritance nodes**  
    `applyLoadedStats` clears every group and adds only the DB rank. Donor/staff/temporary groups are stripped on login.

### HIGH

11. **Synchronous DB I/O on join/quit** — main-thread stalls at scale.
12. **No brute-force protection for `/login`** despite config keys existing.
13. **Daily reward claim is non-atomic** — `tryClaimDailyReward` exists but is unused.
14. **Single-node WebSocket server** cannot scale horizontally.
15. **No CSRF protection** on state-changing website endpoints.
16. **No password reset flow** on the website.
17. **Mock checkout deducts balance before validation** and refunds on error.
18. **SQLite/in-memory DB fallback enabled in production path** — silent data loss.
19. **Backend `max-players=20`** while proxy advertises 100.
20. **Outdated server version 1.20.1** with known exploits; duplication exploits re-enabled in Paper config.
21. **Bot stores pending OTPs in memory** — lost on restart, global store can be exhausted.
22. **Bot renders user-controlled data with Markdown** without escaping.
23. **Bot creates a new Redis connection per rate-limit check**.
24. **No backup strategy** for Postgres, Redis, MySQL, SQLite, or world data.
25. **Admin entity-clear and admin-logging actions run synchronously** on the main thread.

### MEDIUM / LOW

26. Missing `ignoreCancelled=true` on `ChatInputCollector` chat handler.
27. Admin target names parsed by stripping color codes from item display name.
28. Custom punishment command allows staff to run arbitrary commands.
29. `Messages` cache is not reloaded on in-game config reload.
30. `broadcast` command allowed from Redis.
31. Many GUI titles hard-coded in Russian, ignoring `ru.yml` keys.
32. `adminMenu.targets` map leaks memory on admin disconnect.
33. Unnecessary yaw/pitch comparison in movement freeze.
34. `DatabaseManager` uses `e.printStackTrace()` instead of plugin logger.
35. Site: refresh endpoint discloses user existence.
36. Site: admin role claim is stale until token expiry.
37. Site: `bcryptjs` fallback accepts weak legacy hashes.
38. Site: rate limiter bypasses to in-memory Map if Redis unavailable.
39. Site: `x-forwarded-for` parsing trusts leftmost (client-supplied) value.
40. Site: WebSocket `verifyClient` does DB lookup during upgrade handshake.
41. Site: client-side `localStorage` stores user object.
42. Site: WebSocket broadcasts PII (nicknames, balances) publicly.
43. Site: nodemailer dependency has known SMTP-injection advisory.
44. DB: missing indexes on `telegram_link_tokens` / `telegram_otp_codes`.
45. DB: no migration runner, no cleanup scheduler.
46. DB: SQLite fallback collides with LimboAuth writes.
47. Infra: no custom Docker network, databases bound to loopback but no isolation.
48. Infra: no resource limits in Compose.
49. Infra: Redis default persistence (RDB only) can lose recent auth state.
50. Infra: healthchecks only for websocket service.

---

## PHASE 5 — FUTURE FAILURES UNDER LOAD

### 100 players

**Current state:** Functional only after compile errors and secrets are fixed. Single survival backend `max-players=20` makes the true capacity ~20 concurrent players, not 100.

**Weaknesses:**
- Synchronous DB ban check on every join adds 5–50 ms latency.
- Admin menu logs every click synchronously.
- WebSocket single-node is fine for 100 connections.

### 500 players

**Blockers:**
- Single backend cannot hold 500 players with `max-players=20` and 4 GB RAM.
- Synchronous join/quit I/O causes visible lag spikes during player storms.
- PostgreSQL pool (20 in site, 10 in bot, 10 in plugin) becomes contended.
- Redis fallback rate limiter is inconsistent if any horizontal scaling is attempted.

### 1 000 players

**Blockers:**
- Single Purpur backend with `view-distance=6`, `simulation-distance=4`, 4 GB RAM will TPS-drop below playable levels.
- Main thread spends significant time in DB I/O per join/quit.
- WebSocket heartbeat `O(n)` every 30 s starts to matter.
- No read replica or connection pooler (`pgBouncer`).

### 5 000 players

**Blockers:**
- Single proxy, single backend architecture is a hard ceiling.
- PostgreSQL becomes the bottleneck for auth, economy, sessions.
- Site DB cleanup-on-refresh (`DELETE FROM user_sessions WHERE expires_at < $1`) runs on every refresh request.
- WebSocket single process approaches OS file-descriptor and Node event-loop limits.
- No DDoS/rate-limit protection at the edge.

### 10 000 players

**Blockers:**
- Requires multiple Velocity proxies behind AnvilConnect/HAProxy, multiple survival shards, read replicas, Redis Cluster/Sentinel, CDN, object storage.
- Checkout must be transactional and idempotent.
- WebSocket needs horizontal workers with Redis pub/sub fan-out.
- LuckPerms MySQL must be sharded or use a dedicated cluster.

### 50 000 players

**Blockers:**
- Requires enterprise-grade multi-region proxy fleet, world sharding by region/guild, global AnvilConnect, separate auth microservice, Kafka/NATS event bus, 24/7 NOC, IaC, full observability.
- Current architecture would need to be almost entirely rewritten.

---

## PHASE 6 — SECURITY RED TEAM FINDINGS

### Authentication
- `/login` has no brute-force lockout.
- `auth.max-login-attempts` config exists but is never enforced.
- 2FA confirmation messages from Redis are trusted without signature or nonce.
- Offline-mode proxy means name spoofing is possible if forwarding secret leaks.
- Site TOTP secrets are reversibly encrypted; DB breach defeats MFA.
- Site has no password reset flow.

### Authorization
- Redis whitelist allows `lp user ... parent add/set` for donor groups.
- `applyLoadedStats` strips and reapplies groups based on DB rank; attacker who can influence DB rank elevates privileges.
- Site admin endpoints rely on JWT role claim without re-checking DB role.

### Economy
- `syncPlayerDataToDb` overwrites `users.balance` with Vault balance.
- Daily reward claim is non-atomic (duplicable).
- Mock checkout deducts before validating and refunds on failure (race window).
- Site cart trusts client quantity without upper bound.

### GUI / Commands
- Custom punishment command lets staff run arbitrary commands as themselves.
- Admin target names parsed from display names can select wrong players.
- `ChatInputCollector` does not ignore cancelled chat events.

### Proxy / Backend
- Forwarding secret hardcoded and regenerated by `start.bat`.
- Offline mode + weak forwarding = trivial spoofing if secret exposed.
- 1.20.1 has known dupes; Paper config re-enables several duplication/overflow exploits.

### Redis / Database
- Redis password default `CHANGE_ME_REDIS_PASSWORD` in plugin config.
- LimboAuth PostgreSQL password in plaintext with `sslmode=disable`.
- Bot token exposed in `.env`.

### WebPanel / API
- No CSRF tokens.
- Verification token in URL query parameter (logged/referred).
- `x-forwarded-for` trusts client-supplied IP.
- Rate limits bypass if Redis unavailable.

---

## PHASE 7 — MINECRAFT-SPECIFIC AUDIT

| Component | Status | Findings |
|-----------|--------|----------|
| **Velocity** | ⚠️ High risk | `online-mode=false`, `force-key-authentication=false`, forwarding secret mismanaged. |
| **Purpur/Paper 1.20.1** | ⚠️ High risk | Outdated; known CVEs; duplication exploits re-enabled; ViaVersion missing. |
| **Spigot/Bukkit API** | ⚠️ Medium risk | Sync I/O on main thread; `performCommand` abuse; no async offloading. |
| **Towny** | ⚠️ Medium risk | GUI uses commands instead of API; rank assignment lacks validation/feedback. |
| **Vault/Economy** | ⚠️ High risk | Balance overwrite bug; no separation of donate vs game balance. |
| **LuckPerms** | ⚠️ High risk | MySQL SSL unverified; rank sync wipes groups. |
| **PlaceholderAPI/TAB** | ℹ️ Info | Heavy placeholder parsing can cause TPS loss at scale. |
| **LimboAuth** | ⚠️ Critical | Hardcoded DB password, `sslmode=disable`, `min-password-length=4`. |
| **Custom plugins** | ⚠️ Critical | LimyTownHelper does not compile; LIMYCHAT/NinjaCombat source unaudited. |

---

## PHASE 8 — DATABASE FORENSICS

### PostgreSQL
- Reasonable schema with FKs, partial indexes for bans, `schema_migrations` concept.
- `AUTH` view + trigger provides LimboAuth H2 compatibility.
- **Missing indexes:** `telegram_link_tokens(user_id)`, `telegram_otp_codes(user_id, expires_at)`, `security_logs(action, ip_address)`, `audit_logs(target_user_id, action)`.
- **No cleanup scheduler** for expired sessions/verifications/password-resets.
- **No SSL enforcement** between LimboAuth and Postgres.

### SQLite
- Used as LimboAuth fallback and bot fallback.
- Bot opens a new connection per query on the same file LimboAuth writes to — lock contention and corruption risk.
- SQLite migrations lack `IF NOT EXISTS` guards for column additions.

### MySQL
- Dedicated container for LuckPerms.
- SSL/TLS not verified in reviewed configs.

### Redis
- Password auth only; no TLS, no AOF tuning, no command renaming for `FLUSHALL`/`FLUSHDB`.
- Used for auth confirmations without message signing.

---

## PHASE 9 — DOCKER & INFRASTRUCTURE

### Docker Compose
- Services bind to `127.0.0.1` only (good) but no custom bridge network (bad).
- No resource limits (`cpu`, `memory`, `ulimits`).
- Healthchecks only for websocket; Postgres/Redis/MySQL lack them.
- No backup sidecar or documented backup procedure.
- Host bind mount `./limyworldstart` into websocket container.

### Secrets
- All infrastructure passwords in `.env`.
- Telegram bot token in bot `.env`.
- LimboAuth DB password in plugin config.
- Velocity forwarding secret in `paper-global.yml`.

### Monitoring / Logging
- No Prometheus/Grafana/ELK.
- No structured logging.
- No correlation IDs.
- No alerting.

### Backups / DR
- None. Docker named volumes only.
- README_FIX mentions world corruption (`raids.dat`, `level.dat`) but no recovery plan.

---

## PHASE 10 — GAMEPLAY AUDIT

### Economy
- **Donate vs game balance confusion:** The website stores `balance` for donations; the plugin overwrites it with Vault balance. This is the single biggest gameplay/economy risk.
- **Transfer:** Economy menu uses `/pay` via `executeBypassedCommand`. No custom tax/fee logic.
- **Daily rewards:** Non-atomic claim allows duplication.

### Towns / Nations
- Towny GUI wraps commands (`/t new`, `/t deposit`, `/t withdraw`, `/t rank add`, `/t toggle ...`). No direct API validation or feedback.
- Mayor can set taxes via GUI. No caps, no progressive system.

### Wars
- SiegeWar is present. Not deeply audited in source. Wars can be grief vectors if region/flag configs are mis-tuned.

### Elections / Government
- No custom election system observed. Towny default mayor/rank system only.

### Progression
- Ranks: player, vip, vip+, premium, hero, ultra, legend, helper, moder, gladmin, owner.
- Daily rewards and shop crates are present.
- No skill/leveling system observed beyond playtime/kills/deaths.

### PvP / PvE
- Town toggle PvP exposed in GUI.
- GrimAC anticheat present.
- No custom PvE mechanics observed in the audited source.

### Balance / Exploits
- Duplication exploits re-enabled in Paper config (`allow-piston-duplication`, `allow-grindstone-overstacking`, `allow-headless-pistons`, `allow-permanent-block-break-exploits`).
- QuickShop-Hikari hopper-stealing exploits must be verified patched.
- BlueMap may expose base coordinates without access controls.

---

## PHASE 11 — ENTERPRISE REFACTORING: TOP IMPROVEMENTS

The following improvements are consolidated from the agent reports and additional architectural analysis. They are grouped by domain and prioritized by impact. The full 200-item list is intentionally dense; implementation plans are kept to 1–3 sentences each.

### A. Build & Java Plugin (1–25)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 1 | CRITICAL | Low | Unblock deployment | Fix `DatabaseManager.Config` constructor call to pass 12 args including `failClosed`. | Plugin compiles. |
| 2 | CRITICAL | Low | Unblock deployment | Fix `syncPlayerDataToDb` to call 9-arg `savePlayerData` with `writeBalance` and `gameBalanceColumn`. | Player data persists correctly. |
| 3 | CRITICAL | Low | Unblock deployment | Implement `isBackendLoginRequired()` and `clearLoginAttempts(UUID)` in `LimyTownHelper`. | `PlayerListener` compiles and auth mode is controllable. |
| 4 | CRITICAL | Low | Prevent total compromise | Move all secrets to a secret manager / Docker secrets; rotate every exposed credential. | Secrets no longer in repo. |
| 5 | CRITICAL | Medium | Prevent privilege/item abuse | Remove `give`, `lp`, `broadcast` from Redis delivery whitelist; use order-ID→action mapping. | Redis cannot escalate privileges. |
| 6 | CRITICAL | Medium | Preserve donor/staff ranks | Replace rank-sync `clear(NodeType.INHERITANCE)` with protected-group-aware diff logic. | Donor/staff ranks persist. |
| 7 | CRITICAL | Medium | Economy integrity | Read `save-game-balance-to-users-balance` and `game-balance-column`; use separate game_balance column. | Donate and game balances do not overwrite each other. |
| 8 | HIGH | Medium | Prevent account takeover | Implement per-UUID login attempt counter with lockout expiry; enforce `max-login-attempts`. | Brute-force is throttled. |
| 9 | HIGH | Low | Prevent daily reward dupes | Replace `updateDailyReward` with existing atomic `tryClaimDailyReward`. | No double claims. |
| 10 | HIGH | Medium | Scale joins/quits | Offload `isPlayerBanned`, `loadPlayerData`, `insertPlayerIfAbsent` to async tasks; only kick/teleport on main thread. | No main-thread DB stalls. |
| 11 | HIGH | Medium | Scale admin tools | Queue admin logs in memory and flush async; batch entity clears. | Admin actions do not freeze server. |
| 12 | MEDIUM | Low | Improve reliability | Wrap `syncPlayerDataToDb` in try/catch in `onPlayerQuit`. | No exception spam on DB outage. |
| 13 | MEDIUM | Low | Improve UX | Add `Messages#reload()` and call it from admin reload handler. | Language file hot-reload works. |
| 14 | MEDIUM | Low | Prevent reward loss | Handle `addItem` overflow map in `DailyRewardsMenu.giveReward`. | Full inventories notify player. |
| 15 | MEDIUM | Low | Chat safety | Add `ignoreCancelled=true` to `ChatInputCollector.onChat`. | Cancelled chat is not consumed. |
| 16 | MEDIUM | Medium | Accurate target selection | Store target UUID in item persistent data instead of parsing display names. | Punishments/teleports hit correct player. |
| 17 | MEDIUM | Low | Prevent command misuse | Restrict custom punishment to fixed templates (mute/ban/kick/warn) with validated duration. | Staff cannot run arbitrary commands. |
| 18 | MEDIUM | Low | Reduce log noise | Replace `e.printStackTrace()` with plugin logger. | Logs controllable and structured. |
| 19 | LOW | Low | Memory hygiene | Clear `AdminMenu.targets` on admin quit. | No stale target entries. |
| 20 | LOW | Low | CPU hygiene | Movement freeze checks block position only, not yaw/pitch. | Fewer unnecessary `setTo` calls. |
| 21 | LOW | Low | Localization | Load all GUI titles from `messages.get(...)` instead of hard-coded strings. | Consistent translations. |
| 22 | HIGH | Medium | Testability | Add Maven wrapper and unit tests for `DatabaseManager` and `AuthCommandExecutor`. | Regressions caught in CI. |
| 23 | HIGH | Low | Observability | Add Micrometer/Spark metrics hooks and structured logging. | Performance visible. |
| 24 | MEDIUM | Medium | Security | Sign Redis 2FA confirmations with HMAC + nonce. | 2FA cannot be bypassed via Redis. |
| 25 | MEDIUM | Low | Compatibility | Validate Towny rank existence before assignment and report result. | Fewer support tickets. |

### B. Website & API Security (26–60)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 26 | CRITICAL | Low | Prevent total compromise | Remove `site/.env` from Git; inject secrets at runtime; rotate all keys/passwords. | Secrets not in VCS. |
| 27 | CRITICAL | Medium | MFA survives DB breach | Hash TOTP secrets with HMAC; store backup codes as Argon2 hashes; decrypt only ephemerally. | 2FA not bypassable from DB dump. |
| 28 | HIGH | Medium | Prevent CSRF | Issue `csrf_token` cookie and require `X-CSRF-Token` header on state-changing routes. | Cross-site POSTs rejected. |
| 29 | HIGH | Medium | Account recovery | Implement password-reset flow with hashed single-use token, expiry, rate limit, session invalidation. | Users can recover accounts. |
| 30 | HIGH | Medium | Economy integrity | Validate cart first, then atomic `UPDATE ... WHERE balance >= total RETURNING balance` inside transaction. | No race conditions or negative balances. |
| 31 | HIGH | Low | Prevent silent data loss | Abort process startup if PostgreSQL unreachable in production; remove in-memory fallback. | No mock-DB mode in prod. |
| 32 | MEDIUM | Low | Secure cookies | Default `secure=true`; require `USE_INSECURE_COOKIES=true` to opt out; use `SameSite=Lax`. | Sessions over HTTPS only. |
| 33 | MEDIUM | Medium | Stale privileges | Re-query DB role on admin actions; rotate sessions on role change. | Demoted admins lose access. |
| 34 | MEDIUM | Low | Crypto hygiene | Re-hash bcrypt passwords to Argon2id on login; enforce minimum bcrypt cost. | Weak hashes migrate away. |
| 35 | MEDIUM | Medium | Robust rate limiting | Treat Redis as hard dependency for rate limiting; bound fallback map and fail-closed. | DDoS harder to execute. |
| 36 | HIGH | High | Horizontal scale | Add Redis pub/sub fan-out to WebSocket server; make it stateless across nodes. | WebSocket scales horizontally. |
| 37 | MEDIUM | Medium | Connection limits | Track per-IP connections globally in Redis with `INCR`/`EXPIRE`. | Connection exhaustion prevented. |
| 38 | MEDIUM | Low | DB pool sizing | Make `DB_POOL_MAX` configurable; size pools by replica count. | No connection saturation. |
| 39 | MEDIUM | Low | Cleanup off hot path | Move expired session cleanup to cron/pg_cron; index `expires_at`. | Refresh latency stable. |
| 40 | MEDIUM | Low | Account lockout | Global per-user failed-login counter in Redis, lock after N attempts. | Credential stuffing mitigated. |
| 41 | LOW | Low | Info disclosure | Return generic registration message regardless of SMTP config. | Reconnaissance reduced. |
| 42 | MEDIUM | Low | Token privacy | Move verification token to POST body or one-time hashed URL token. | Tokens not logged/referred. |
| 43 | LOW | Low | Mock strictness | Make memory mock return realistic `rowCount`. | Tests more reliable. |
| 44 | MEDIUM | Low | IP spoofing | Parse `x-forwarded-for` right-to-left against `TRUSTED_PROXIES`. | Rate limits/bans use real IP. |
| 45 | MEDIUM | Low | WS DoS | Add timeout around `verifyClient` DB lookup. | Upgrade handshake cannot block. |
| 46 | MEDIUM | Low | XSS hardening | Remove `localStorage.user`; rely on HTTP-only cookies + server fetches. | XSS cannot read auth state. |
| 47 | MEDIUM | Low | CSP | Narrow `connect-src` to explicit origins; add security headers to API responses. | Reduced exfiltration. |
| 48 | LOW | Low | HTML escaping | Use robust escaping helper or React rendering. | Future XSS harder. |
| 49 | MEDIUM | Low | Dependencies | Upgrade `nodemailer` and `next` canary to patched versions. | Known CVEs closed. |
| 50 | MEDIUM | Low | OTP storage | Store Telegram OTPs with bcrypt/argon2 or HMAC; enforce per-user attempt limit. | OTP table not crackable offline. |
| 51 | MEDIUM | Low | Body limits | Configure `bodyParser` size limits per route. | Large-body DoS prevented. |
| 52 | LOW | Low | Privacy | Separate public stats from authenticated leaderboard. | PII not broadcast. |
| 53 | LOW | Low | Path safety | Resolve migrations relative to `__dirname` and validate project-root containment. | No path traversal. |
| 54 | LOW | Low | Client resilience | Add exponential backoff with jitter to `useWebsocketStats`. | Thundering herd avoided. |
| 55 | LOW | Medium | Observability | Adopt Pino/Winston; attach requestId; redact secrets. | Debuggable incidents. |
| 56 | LOW | Low | UI robustness | Defensive parse in `AnimatedCounter`. | No `NaN` display. |
| 57 | LOW | Low | Client perf | Spatial grid or reduced particles on mobile. | Better mobile UX. |
| 58 | MEDIUM | Low | Quantity validation | Server-side `quantity >= 1 && <= MAX_QUANTITY`. | No oversized deductions. |
| 59 | LOW | Low | LimboAuth lookup | SQLite index on `LOWER(NICKNAME)`. | Faster logins. |
| 60 | LOW | Low | WS schema | Validate incoming Redis messages with Zod. | No unexpected broadcast fields. |

### C. Telegram Bot (61–80)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 61 | CRITICAL | Low | Revoke exposed token | Rotate Telegram bot token immediately; store new token as Docker secret. | Bot token not leaked. |
| 62 | CRITICAL | Low | Prevent injection | Escape user data with `html.escape` + HTML parse mode or aiogram formatting helpers. | No Markdown/HTML injection. |
| 63 | HIGH | Medium | Durability | Store pending OTPs in Redis with TTL instead of in-memory dict. | 2FA survives bot restart. |
| 64 | HIGH | Low | Token reuse | Wrap `verify_telegram_token` SELECT + DELETE in transaction. | One-time token enforced. |
| 65 | HIGH | Low | Connection churn | Use shared Redis connection pool initialized once in `main()`. | Lower Redis load. |
| 66 | MEDIUM | Low | Message auth | HMAC-sign Redis messages and verify in bot listener. | Only trusted publishers accepted. |
| 67 | MEDIUM | Low | Input validation | Validate deep-link token format (32-char hex) before DB query. | Cleaner error handling. |
| 68 | MEDIUM | Low | Pool sizing | Configure asyncpg pool `min_size`/`max_size`, SSL, timeout. | No DB pool exhaustion. |
| 69 | MEDIUM | Low | Logging | Structured logging and alerts for repeated Redis failures. | Faster incident response. |
| 70 | MEDIUM | Low | Rate limits | Per-user OTP request rate limit and global pending cap. | Store exhaustion prevented. |
| 71 | LOW | Low | Callback validation | Validate `callback.data` format and player name regex. | No malformed payloads. |
| 72 | LOW | Low | SQLite WAL | Enable WAL mode on SQLite fallback. | Less lock contention. |
| 73 | HIGH | Low | Postgres-only path | Force bot to use PostgreSQL with circuit breaker; eliminate SQLite fallback for bot. | Data consistency. |
| 74 | MEDIUM | Low | Alerts | Alert on repeated connection failures or suspicious OTP volumes. | Faster detection. |
| 75 | LOW | Low | Tests | Add pytest tests for handlers. | Regression safety. |

### D. Infrastructure & Docker (76–110)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 76 | CRITICAL | Low | Secret management | Use Docker secrets or a secrets manager for DB/Redis/JWT/TOTP/bot tokens. | No plaintext secrets. |
| 77 | CRITICAL | Medium | Backups | Add daily backup sidecar (pg_dump, mysqldump, Redis RDB/AOF, world folders) to off-host storage. | Data recoverable. |
| 78 | HIGH | Low | Forwarding consistency | Generate Velocity forwarding secret once, inject into proxy and all backends. | No desync. |
| 79 | HIGH | Medium | Healthchecks | Add native healthchecks to Postgres, Redis, MySQL; use `condition: service_healthy` in depends_on. | Reliable startup ordering. |
| 80 | MEDIUM | Low | Network isolation | Create custom bridge network; remove host port bindings for databases. | Containers isolated. |
| 81 | MEDIUM | Low | Resource limits | Add CPU/memory limits and ulimits for Postgres, Redis, MySQL, Next.js, bot. | Host protected from runaway processes. |
| 82 | MEDIUM | Low | Redis persistence | Enable AOF `appendfsync everysec`; rename dangerous commands. | Minimal data loss. |
| 83 | HIGH | Low | Startup sequencing | Fix `start.bat` to wait for Postgres readiness before launching web/bot/MC. | No race conditions. |
| 84 | MEDIUM | Medium | Containerize MC | Containerize Velocity, lobby, survival; use internal DNS names. | Portable, scalable deploy. |
| 85 | MEDIUM | Low | Monitoring | Add Prometheus node_exporter/cAdvisor + Grafana dashboards. | Resource visibility. |
| 86 | MEDIUM | Low | Logging | Centralized logging (Loki/ELK) with structured JSON logs. | Searchable logs. |
| 87 | MEDIUM | Low | Alerting | PagerDuty/OpsGenie alerts for service down, disk full, DB connections exhausted. | Proactive response. |
| 88 | MEDIUM | Low | CI/CD | GitHub Actions / GitLab CI for build, lint, typecheck, test, image build. | Automated quality gates. |
| 89 | LOW | Low | Read-only rootfs | Run containers with read-only root filesystem where possible. | Reduced attack surface. |
| 90 | LOW | Low | Non-root | Ensure all containers run as non-root user. | Reduced privilege. |
| 91 | HIGH | Medium | TLS everywhere | TLS between proxy↔DB, site↔DB, Redis, internal services. | Encrypted traffic. |
| 92 | MEDIUM | Low | Image pinning | Pin base image digests instead of tags. | Reproducible builds. |
| 93 | LOW | Low | Vulnerability scanning | Trivy/Grype image scans in CI. | Known CVEs blocked. |
| 94 | MEDIUM | Low | IaC | Move Compose to Terraform/Pulumi or k8s manifests for staging/prod. | Repeatable infra. |
| 95 | HIGH | Medium | CDN | CloudFlare or similar CDN for static assets and DDoS protection. | Global performance. |
| 96 | MEDIUM | Medium | WAF | Web Application Firewall rules for common attacks. | Reduced web exploit surface. |
| 97 | LOW | Low | Secrets rotation automation | Scheduled rotation for DB passwords, JWT keys, bot token. | Lower blast radius. |
| 98 | MEDIUM | Low | Backup testing | Monthly restore drills. | Backups actually work. |
| 99 | LOW | Low | Documentation | Update README_FIX with secret injection, backup, and scaling procedures. | Operators informed. |
| 100 | MEDIUM | Low | Resource reservations | Reserve memory/CPU for critical services. | Predictable performance. |

### E. Database Schema & Queries (101–130)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 101 | HIGH | Low | Query performance | Add indexes on `telegram_link_tokens(user_id)`, `telegram_link_tokens(expires_at)`, `telegram_otp_codes(user_id, expires_at)`. | No full scans. |
| 102 | MEDIUM | Low | Incident response | Add indexes on `security_logs(action, created_at)` and `(ip_address, created_at)`. | Fast security queries. |
| 103 | MEDIUM | Low | Audit performance | Add indexes on `audit_logs(target_user_id, created_at)` and `(action, created_at)`. | Fast audit queries. |
| 104 | HIGH | Low | Cleanup | Implement cron/pg_cron job to delete expired sessions/verifications/resets. | Tables bounded. |
| 105 | MEDIUM | Low | TOTP validation | Add CHECK constraint for base32 TOTP secret format. | No malformed 2FA seeds. |
| 106 | MEDIUM | Low | Migration runner | Adopt `dbmate` or `flyway` for both PostgreSQL and SQLite. | Deterministic schema. |
| 107 | MEDIUM | Low | Connection pooling | Add `pgBouncer` between app and Postgres. | Lower connection pressure. |
| 108 | MEDIUM | Medium | Read replicas | Offload read-heavy queries (stats, leaderboards) to read replicas. | Write DB unloaded. |
| 109 | LOW | Low | Soft deletes | Consider soft-delete for bans/users for audit trail. | Historical queries possible. |
| 110 | LOW | Low | Partitioning | Partition large tables (`security_logs`, `audit_logs`) by time. | Query performance at scale. |
| 111 | MEDIUM | Low | SSL enforcement | Require `sslmode=require` for all Postgres clients; MySQL too. | Encrypted DB traffic. |
| 112 | LOW | Low | Least privilege | Use separate DB users for app, bot, LimboAuth, analytics. | Compartmentalized access. |
| 113 | MEDIUM | Low | Schema parity | Automated test that SQLite schema matches PostgreSQL. | No feature breakage on fallback. |
| 114 | LOW | Low | Naming | Rename `users.balance` to `users.donate_balance` for clarity. | Clearer semantics. |
| 115 | LOW | Low | Game balance column | Add `users.game_balance` if game balance is separate. | Economy separation. |
| 116 | MEDIUM | Low | Totp enabled flag | Add `users.totp_enabled` boolean; avoid decrypting seed on profile load. | Faster profile API. |
| 117 | LOW | Low | Backup verification | Weekly `pg_dump` restore test. | Backups valid. |
| 118 | LOW | Low | Query plan monitoring | Enable `auto_explain` and log slow queries. | Query tuning data. |
| 119 | LOW | Low | Connection metrics | Expose DB pool metrics. | Observable saturation. |
| 120 | MEDIUM | Low | Foreign key cascades | Review ON DELETE behavior; some logs use SET NULL which may lose attribution. | Consistent deletion. |
| 121 | LOW | Low | Email normalization | Store lowercase email separately or use CITEXT consistently. | Avoid case issues. |
| 122 | LOW | Low | Phone/TG uniqueness | Confirm `telegram_id` unique constraint is enforced. | No account hijacking via duplicate TG. |
| 123 | LOW | Low | Constraint on rank | CHECK that `rank` is a known group. | DB-enforced rank validity. |
| 124 | LOW | Low | Logging table retention | TTL policy for `security_logs` / `audit_logs`. | Storage bounded. |
| 125 | MEDIUM | Low | Prepared statements | Use parameterized queries everywhere (already mostly true). | SQL injection prevented. |
| 126 | LOW | Low | Stats materialized view | Pre-compute leaderboard in materialized view refreshed periodically. | Faster stats page. |
| 127 | LOW | Low | Connection timeouts | Set statement_timeout appropriate per workload. | No runaway queries. |
| 128 | LOW | Low | Vacuum schedule | Auto-vacuum tuned for high-update tables. | No bloat. |
| 129 | LOW | Low | Row-level security | Consider RLS for multi-tenant/admin reads. | Defense in depth. |
| 130 | LOW | Low | Audit triggers | Auto-log changes to sensitive columns (balance, rank). | Immutable audit trail. |

### F. Minecraft Server Hardening (131–160)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 131 | CRITICAL | Low | Close exploits | Disable `allow-piston-duplication`, `allow-grindstone-overstacking`, `allow-headless-pistons`, `allow-permanent-block-break-exploits`. | No duplication. |
| 132 | HIGH | Medium | Patch vulnerabilities | Upgrade to latest supported Purpur/Paper (1.20.6/1.21.x) and add ViaVersion/ViaBackwards. | Latest security patches. |
| 133 | HIGH | Low | Capacity honesty | Set `server.properties max-players` to match proxy/advertised capacity or deploy shards. | No hidden kick limit. |
| 134 | HIGH | Low | Strong passwords | Set LimboAuth `min-password-length: 12`, `check-password-strength: true`. | Harder brute-force. |
| 135 | HIGH | Low | Forwarding secret | Strong random secret, same across proxy and backends, rotated periodically. | Prevent UUID spoofing. |
| 136 | MEDIUM | Low | Online-mode hardening | Enable `force-key-authentication=true` if online-mode is ever used. | Cryptographic identity proof. |
| 137 | MEDIUM | Low | Disable timings | Set `timings.enabled: false` in production. | No stack fingerprinting. |
| 138 | MEDIUM | Low | Packet limits | Tighten LimboAPI packet length limits. | Auth-limbo DoS harder. |
| 139 | MEDIUM | Low | World access | Firewall backend ports to proxy only. | No direct backend access. |
| 140 | MEDIUM | Low | Resource tuning | Increase RAM, tune `view-distance`/`simulation-distance` for target capacity. | Stable TPS. |
| 141 | MEDIUM | Medium | Sharding | Deploy multiple survival shards behind Velocity with `try` order. | Scale beyond one backend. |
| 142 | MEDIUM | Low | Spark profiling | Keep Spark installed and schedule periodic profiling. | Performance data. |
| 143 | LOW | Low | LuckPerms SSL | Confirm MySQL/Postgres connection uses SSL. | Encrypted perms data. |
| 144 | LOW | Low | LimboAuth mod key | Rotate `verify-key`; disable mod if unused. | No forged mod sessions. |
| 145 | LOW | Low | Geyser/Floodgate | Keep updated; rotate Floodgate key. | Bedrock bridge secure. |
| 146 | LOW | Low | Plugin review | Audit source or bytecode of `LIMYCHAT.jar`, `NinjaCombat.jar`, all unversioned JARs. | No malicious/buggy plugins. |
| 147 | MEDIUM | Low | Duplicate econ providers | Verify only one economy provider is active. | No duplicate balance confusion. |
| 148 | LOW | Low | WorldGuard flags | Review region flags for Towny/economy areas. | No griefing vectors. |
| 149 | LOW | Low | QuickShop config | Verify hopper/piston stealing patches applied. | Shop exploits closed. |
| 150 | LOW | Low | BlueMap access | Restrict web map with authentication or IP whitelist. | Base coords not public. |
| 151 | LOW | Low | DiscordSRV | Review config for token/channel leakage. | No Discord token exposure. |
| 152 | LOW | Low | TAB placeholders | Enable async placeholders and cache heavy ones. | Less TPS impact. |
| 153 | LOW | Low | GrimAC | Keep updated; tune false positives. | Effective anti-cheat. |
| 154 | LOW | Low | SiegeWar | Review war config for grief prevention. | Balanced wars. |
| 155 | LOW | Low | EssentialsX | Review kits/spawn/economy for exploits. | No economy abuse. |
| 156 | LOW | Low | Console access | Restrict RCON/console; use signed commands. | No console takeover. |
| 157 | LOW | Low | Logging | Ship Minecraft logs to central logging. | Correlated incidents. |
| 158 | LOW | Low | Auto-restart | Supervisor/systemd auto-restart for proxy/backends. | High availability. |
| 159 | LOW | Low | Maintenance mode | Implement maintenance flag in proxy. | Controlled restarts. |
| 160 | LOW | Low | Version pinning | Document exact plugin versions and checksums. | Reproducible environment. |

### G. Gameplay & Economy Design (161–190)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 161 | CRITICAL | Medium | Economy integrity | Separate donate balance and in-game balance in DB and UI. | No overwrites/dupes. |
| 162 | HIGH | Low | Daily rewards | Atomic claim with `tryClaimDailyReward`; idempotent. | No duplication. |
| 163 | HIGH | Medium | Tax/econ balance | Cap town taxes; add progressive/nation-level tax brackets. | Balanced economy. |
| 164 | MEDIUM | Medium | Elections | Implement town/nation elections or term limits beyond Towny default. | Engaging governance. |
| 165 | MEDIUM | Medium | Wars | SiegeWar config audit; add war chest/costs to prevent spam wars. | Meaningful wars. |
| 166 | MEDIUM | Low | PvP | Add PvP seasons/arenas with rewards. | Competitive endgame. |
| 167 | MEDIUM | Low | PvE | Add dungeons/world bosses with scalable loot. | PvE progression. |
| 168 | MEDIUM | Low | Skills | Add skill/leveling system (McMMO-like) for long-term progression. | Player retention. |
| 169 | LOW | Low | Crates | Server-side validation of crate rewards; audit randomness. | Fair rewards. |
| 170 | LOW | Low | Shops | Limit QuickShop prices and stock to prevent market manipulation. | Stable market. |
| 171 | LOW | Low | Quests | Introduce daily/weekly quests. | Retention loop. |
| 172 | LOW | Low | Achievements | Track and reward achievements. | Progression visibility. |
| 173 | LOW | Low | Leaderboards | More leaderboards (playtime, kills, towns). | Social competition. |
| 174 | LOW | Low | Events | Scheduled admin events with rewards. | Community engagement. |
| 175 | LOW | Low | Tutorial | Onboarding flow for new players. | Lower churn. |
| 176 | LOW | Low | Referrals | Refer-a-friend rewards. | Organic growth. |
| 177 | LOW | Low | Season resets | Plan seasonal economy/map resets to prevent stagnation. | Long-term health. |
| 178 | LOW | Low | Anti-pay-to-win | Balance donor perks to avoid P2W reputation. | Healthy community. |
| 179 | LOW | Low | Trade system | Secure player-to-player trade UI. | Scam prevention. |
| 180 | LOW | Low | Auction house | Centralized auction with fees. | Market liquidity. |
| 181 | LOW | Low | Bank notes | Implement physical currency alternative with tracking. | Economy depth. |
| 182 | LOW | Low | Bounty system | Player bounties with anti-abuse limits. | Emergent PvP. |
| 183 | LOW | Low | Town upgrades | Tiered town upgrades beyond Towny default. | Long-term goals. |
| 184 | LOW | Low | Nation bonuses | Nation-wide bonuses to encourage alliances. | Diplomacy. |
| 185 | LOW | Low | Custom mobs | Scaling mob difficulty by region. | PvE challenge. |
| 186 | LOW | Low | Resource world | Separate resource world with reset schedule. | Prevent overworld depletion. |
| 187 | LOW | Low | Black market | Limited-time rare goods shop. | Sink for excess currency. |
| 188 | LOW | Low | Voting rewards | Integrate voting sites with anti-alt checks. | Organic traffic. |
| 189 | LOW | Low | Reputation | Player reputation/karma system. | Social moderation. |
| 190 | LOW | Low | Help system | In-game help menu and rules acceptance. | Better UX. |

### H. Testing, CI/CD, Observability (191–200)

| # | Priority | Difficulty | Benefit | Implementation Plan | Expected Result |
|---|----------|------------|---------|---------------------|-----------------|
| 191 | HIGH | Medium | Quality gates | Add GitHub Actions with lint, typecheck, tests, build. | Broken builds blocked. |
| 192 | HIGH | Medium | Java tests | JUnit tests for auth, economy, DB, Redis logic. | Plugin regressions caught. |
| 193 | HIGH | Medium | Site tests | vitest/jest for lib functions and API route integration tests. | Web regressions caught. |
| 194 | MEDIUM | Medium | Bot tests | pytest with mocked Telegram/Redis/DB. | Bot regressions caught. |
| 195 | MEDIUM | Low | E2E tests | Playwright/Cypress for critical user flows. | End-to-end validation. |
| 196 | MEDIUM | Low | Load tests | k6/Artillery for login, checkout, WebSocket. | Capacity known. |
| 197 | MEDIUM | Low | Sentry | Integrate Sentry for frontend/backend/plugin error tracking. | Errors visible. |
| 198 | MEDIUM | Low | Metrics | Prometheus metrics for all services. | Quantitative scaling. |
| 199 | MEDIUM | Low | Alerting | PagerDuty/OpsGenie on critical alerts. | 24/7 response. |
| 200 | MEDIUM | Low | Runbooks | Document incident response, rollback, secret rotation. | Faster recovery. |

---

## PHASE 12 — PRODUCTION READINESS BY SCALE

| Scale | Verdict | Reasoning |
|-------|---------|-----------|
| **100 players** | **NOT READY** (can be ready quickly) | Compile errors must be fixed first; `max-players=20` must be raised; secrets rotated; backups added. After that, a single backend on decent hardware can support ~50–80 active players. |
| **500 players** | **NOT READY** | Requires multiple backends or shards, async DB I/O, connection pooler, and DDoS protection. Current single-node design cannot hold 500 concurrent players. |
| **1 000 players** | **NOT READY** | Requires containerized Linux infrastructure, multiple survival shards, read replicas, Redis Sentinel, CDN, monitoring, and professional ops. |
| **5 000 players** | **NOT READY** | Requires multi-proxy architecture, sharded databases, message queue, global load balancing, and a dedicated SRE team. |
| **10 000 players** | **NOT READY** | Requires enterprise-grade Minecraft hosting, multi-region proxies, autoscaling, separate auth microservice, and full observability. |
| **50 000 players** | **NOT READY** | Requires near-complete architectural rebuild, cloud-native stack, 24/7 NOC, and significant infrastructure investment. |

---

## FINAL SCORING

| Category | Score /100 | Rationale |
|----------|------------|-----------|
| **Architecture** | 45 | Clear monolith but no horizontal scaling path; sync I/O on main thread; single-node everything. |
| **Code Quality** | 42 | Compile errors, missing methods, `e.printStackTrace()`, hard-coded strings, no tests. |
| **Security** | 35 | Secrets in plaintext, MFA reversible, no CSRF, no brute-force, offline-mode proxy, weak forwarding. |
| **Performance** | 40 | Synchronous DB on join/quit, single WS node, fixed DB pool, no cache layer, outdated server. |
| **Scalability** | 25 | Single proxy/backend; no sharding; no read replicas; cannot scale past ~80 players without major rework. |
| **Maintainability** | 45 | Some recent refactoring intent, but missing tests, missing migration runner, mixed configs, poor docs. |
| **Infrastructure** | 38 | No backups, no monitoring, no resource limits, no custom network, secrets on disk. |
| **DevOps** | 35 | No CI/CD, no tests, no IaC, manual start scripts, no deployment automation. |
| **Database** | 52 | Reasonable schema but missing indexes, no cleanup scheduler, SQLite fallback collision, no SSL. |
| **Gameplay** | 55 | Towny/Economy/RP foundation is solid, but economy overwrite and dupes undermine integrity. |
| **Minecraft Integration** | 48 | Correct API usage in places, but rank sync wipes groups, outdated version, exploits re-enabled. |
| **Plugin Compatibility** | 50 | Standard plugin set, but unversioned custom JARs and outdated core version create risk. |
| **Overall LIMYWORLD Score** | **42 / 100** | Heavy penalty for compile blockers, secrets exposure, economy bugs, and lack of scaling path. |

---

## IMMEDIATE ACTION PLAN (NEXT 48 HOURS)

1. **Fix compile errors** in `LimyTownHelper.java` and `PlayerListener.java`.
2. **Rotate all secrets**: Telegram bot token, PostgreSQL password, JWT secrets, TOTP key, Velocity forwarding secret, LimboAuth DB password.
3. **Remove secrets from Git** and add `.env` files to `.gitignore`.
4. **Fix economy overwrite**: separate donate and game balances.
5. **Fix rank sync** to preserve protected groups.
6. **Disable duplication exploits** in `paper-global.yml`.
7. **Raise `max-players`** to match intended capacity.
8. **Enable backups** for databases and world folders.
9. **Add brute-force lockout** to `/login`.
10. **Use atomic daily reward claim**.

---

## DETAILED AGENT REPORTS

The full machine-generated deep-dive reports are available for reference:

- `/mnt/d/LIMYWORLD/.kimchi/docs/java_plugin_audit.md` — Java plugin static/concurrency/security audit.
- `/mnt/d/LIMYWORLD/.kimchi/docs/site_audit.md` — Next.js site/API/WebSocket audit.
- `/mnt/d/LIMYWORLD/.kimchi/docs/infrastructure_db_audit.md` — Docker, database, Telegram bot, and server config audit.

---

*End of LIMYWORLD OMEGA AUDIT PROTOCOL V10 final report.*
