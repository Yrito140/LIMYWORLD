# LIMYWORLD Site & WebSocket Backend Security / Architecture Audit

**Scope:** `/mnt/d/LIMYWORLD/site/src/` (Next.js app + standalone WebSocket server), `package.json`, `docker-compose.yml`
**Date:** 2026-07-09
**Auditor:** Principal Security Engineer / Principal Software Architect

---

## Executive Summary

The codebase shows deliberate security effort (Argon2id password hashing, refresh-token rotation, TOTP, email verification, CSP, origin checks, rate-limit fallback, input validation). However, several **critical/high-severity** issues remain that break the security model at scale: a hard-coded production database password and JWT/TOTP secrets committed in `.env`, unencrypted TOTP secrets and backup codes stored reversibly in the database, no global CSRF protection, no password reset flow, missing SameSite/Secure cookie enforcement in development-derived deployments, a non-atomic mock checkout that refunds balance on validation failure, and a single-node WebSocket server that cannot scale horizontally. The project is **not production-ready** as-is.

---

## Findings

### 1. Production secrets committed in plain text

```
SEVERITY: CRITICAL
CATEGORY: SECURITY / SECRETS MANAGEMENT
FILE: /mnt/d/LIMYWORLD/site/.env
CLASS: N/A
METHOD: N/A
DESCRIPTION: The `.env` file contains hard-coded production-grade secrets: `DATABASE_URL` password (`limyworld_secure_pass_2026`), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BACKUP_CODES_PEPPER`, and `TOTP_ENCRYPTION_KEY`. The file is in the repo working tree and the values are not placeholders.
ROOT CAUSE: Secrets were generated and saved directly into `.env` instead of being injected at deploy time from a secret manager.
EXPLOITABILITY: Critical
IMPACT: Anyone with repository access (or any path disclosure / file read) can impersonate any user, forge tokens, decrypt TOTP secrets, and access the production database. At 100–50k users this is a total compromise.
FIX: Remove `/mnt/d/LIMYWORLD/site/.env` from Git immediately (`git rm --cached`). Rotate all secrets. Inject secrets via Docker secrets / Kubernetes secrets / vault at runtime. Verify `.env` is in `.gitignore`.
CODE EXAMPLE: N/A (do not store secrets in source)
```

---

### 2. TOTP secrets are encrypted but recoverable from the database

```
SEVERITY: CRITICAL
CATEGORY: SECURITY / MFA
FILE: /mnt/d/LIMYWORLD/site/src/lib/totp.ts
CLASS: encrypt()/decrypt()
METHOD: encrypt(), decrypt(), getEncryptionKey()
DESCRIPTION: TOTP shared secrets and backup codes are encrypted with AES-256-CBC using a key derived from `TOTP_ENCRYPTION_KEY`. The server can decrypt them at any time, so a database breach exposes all second factors after the single key is stolen.
ROOT CAUSE: Symmetric encryption of MFA secrets instead of hashing them. The `decrypt()` function is used during login (`check2fa` in login route) to recover the raw TOTP seed.
EXPLOITABILITY: High
IMPACT: A SQL injection or DB dump gives the attacker the ability to decrypt TOTP secrets and generate valid 2FA codes for every user, bypassing MFA globally.
FIX: Store TOTP secrets hashed with an HMAC using a key only the server knows (e.g. `HMAC-SHA256(secret, TOTP_HMAC_KEY)`). Keep the original secret only ephemerally during enrollment QR generation. Backup codes must be stored as bcrypt/argon2 hashes or at least HMAC values; never encrypt-and-store reversible.
CODE EXAMPLE:
  // Enrollment only: show QR once, then store hashed secret
  const hashedSecret = crypto.createHmac('sha256', TOTP_HMAC_KEY).update(secret).digest('hex')
  await query('UPDATE users SET totp_hash = $1 WHERE id = $2', [hashedSecret, userId])
  // Verify: recompute HMAC of submitted secret, compare
```

---

### 3. No Cross-Site Request Forgery (CSRF) protection for state-changing API calls

```
SEVERITY: HIGH
CATEGORY: SECURITY / API / CSRF
FILE: /mnt/d/LIMYWORLD/site/src/app/api/profile/password/route.ts
CLASS: N/A
METHOD: PUT()
DESCRIPTION: All mutating endpoints (login, register, profile/password, profile/email, profile/totp, admin, checkout) rely only on the `Cookie` header for authentication and accept JSON bodies with no synchronizer token or `Origin`/`Referer` validation. SameSite=Strict mitigates cross-site POSTs from modern browsers but does not protect same-site or degraded-user-agent scenarios.
ROOT CAUSE: No CSRF middleware and no per-session anti-CSRF token.
EXPLOITABILITY: Medium/High
IMPACT: An attacker can force a logged-in admin to change roles, ban users, change emails/passwords, or perform purchases if they can get the victim to visit a malicious page on the same effective site or bypass SameSite.
FIX: Add a CSRF token pattern: issue `csrf_token` (Double-Submit Cookie or session-bound) and require it in `X-CSRF-Token` header for all state-changing POST/PUT/DELETE requests.
CODE EXAMPLE:
  // middleware.ts
  response.cookies.set('csrf_token', crypto.randomBytes(32).toString('hex'), { sameSite: 'strict', httpOnly: false })
  // API handler
  if (req.headers.get('x-csrf-token') !== req.cookies.get('csrf_token')?.value) return new NextResponse('CSRF', { status: 403 })
```

---

### 4. No password reset / forgot-password flow

```
SEVERITY: HIGH
CATEGORY: SECURITY / AUTHENTICATION
FILE: /mnt/d/LIMYWORLD/site/src/app/login/page.tsx
CLASS: LoginContent
METHOD: N/A
DESCRIPTION: The login page links to `/support` for "Forgot password?" but no password-reset API or page exists. Users cannot recover accounts, leading to weak support workarounds or account abandonment.
ROOT CAUSE: Feature not implemented.
EXPLOITABILITY: Low (functional gap)
IMPACT: Account recovery is impossible; support load increases; users may re-register and lose purchases/balance linkage.
FIX: Implement a secure password-reset flow: generate a single-use random token, hash it in the DB with expiry, send a signed link, verify hash, enforce rate limits, invalidate sessions on success.
```

---

### 5. Mock checkout refunds balance after partial validation failures

```
SEVERITY: HIGH
CATEGORY: SECURITY / ECONOMY / API
FILE: /mnt/d/LIMYWORLD/site/src/app/api/checkout/mock/route.ts
CLASS: N/A
METHOD: handleCheckout()
DESCRIPTION: The handler deducts the full balance first, then validates per-item nicknames and builds commands. If a nickname is invalid the balance is refunded. This creates an exploitable window where the balance is debited before all inputs are validated, and the "refund" pattern is fragile and non-atomic.
ROOT CAUSE: Validation occurs after `UPDATE users SET balance = balance - $1` instead of before; no transaction wrapper.
EXPLOITABILITY: Medium
IMPACT: Concurrent or malformed requests can produce inconsistent balances, accidental negative balances, or race conditions in economy. At scale this is a financial integrity issue.
FIX: Validate all cart items, nicknames, and quantities first. Then run the balance update inside a PostgreSQL transaction (`BEGIN ... COMMIT`) or use a conditional `UPDATE` as the only mutation. Never refund after the fact as a control flow mechanism.
CODE EXAMPLE:
  // 1. validate everything
  // 2. single atomic update
  const updateRes = await query('UPDATE users SET balance = balance - $1 WHERE id = $2 AND balance >= $1 RETURNING balance', [totalPrice, user.userId])
  if (updateRes.rowCount === 0) return NextResponse.json({ error: 'Insufficient balance' }, { status: 400 })
```

---

### 6. SQLite / in-memory fallback is enabled in production path

```
SEVERITY: HIGH
CATEGORY: SECURITY / DATABASE / AVAILABILITY
FILE: /mnt/d/LIMYWORLD/site/src/lib/db.ts
CLASS: N/A
METHOD: initDb(), query()
DESCRIPTION: `db.ts` falls back to SQLite and then to an in-memory mock when PostgreSQL is unreachable, even though it logs a fatal error in `production`. The fallback in-memory database returns synthetic users and silently accepts mutations, meaning a misconfigured `DATABASE_URL` can make the site appear to work while data is discarded.
ROOT CAUSE: `isProduction` only throws after the SQLite fallback path is already attempted; the code structure still permits memory fallback for missing packages.
EXPLOITABILITY: Medium
IMPACT: In production a transient PostgreSQL outage or misconfiguration can silently switch the site to a mock DB, losing registrations, purchases, and sessions. At 50k concurrent users this is catastrophic data loss.
FIX: In production mode, abort process startup immediately if PostgreSQL is unreachable. Remove the in-memory fallback entirely from production builds; keep it only for isolated unit tests.
CODE EXAMPLE:
  if (isProduction && pgUnavailable) { process.exit(1) }
```

---

### 7. Cookie `secure` flag is conditional and SameSite=Strict breaks expected cross-origin flows

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / SESSION
FILE: /mnt/d/LIMYWORLD/site/src/lib/auth.ts
CLASS: N/A
METHOD: setTokenCookies()
DESCRIPTION: `secure` is set only when `NODE_ENV === 'production'` or `USE_SECURE_COOKIES === 'true'`. Cookies are `SameSite=strict`. If the site is served behind a reverse proxy without setting `NODE_ENV=production`, cookies are transmitted over HTTP. SameSite=Strict also blocks top-level POST navigations from external origins (e.g., payment provider callbacks), although this app does not yet implement those.
ROOT CAUSE: Hard-coded environment-based secure flag and unconditional strict SameSite.
EXPLOITABILITY: Medium
IMPACT: Session tokens may be sent over plaintext HTTP in misconfigured staging / on-prem deploys. Future payment integrations will break.
FIX: Default `secure` to true and require explicit opt-out via `USE_INSECURE_COOKIES=true`. Use `SameSite=Lax` unless a specific endpoint needs cross-origin POST navigation, in which case use a separate short-lived callback cookie.
CODE EXAMPLE:
  const isSecure = process.env.USE_INSECURE_COOKIES !== 'true'
  sameSite: 'lax'
```

---

### 8. Refresh endpoint exposes user existence and performs DB lookup even after rotation failure

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / API / INFORMATION DISCLOSURE
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/refresh/route.ts
CLASS: N/A
METHOD: POST()
DESCRIPTION: After `getAuthenticatedUserOrRefresh` returns a user, the handler queries `users` and returns 404 if the user was deleted. This discloses whether a user ID exists. Also, rotation may have succeeded (new cookies issued) but the subsequent DB query can fail, leaving cookies set with no matching user.
ROOT CAUSE: Extra DB lookup after rotation.
EXPLOITABILITY: Low/Medium
IMPACT: User enumeration via refresh token; inconsistent session state.
FIX: Embed `nickname`, `email`, `role` claims directly in the refresh JWT (already partially there) and return them without a separate user lookup, or perform the lookup first and rotate atomically.
```

---

### 9. Admin endpoint authorisation relies solely on JWT role claim without re-validating DB role

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / AUTHORIZATION
FILE: /mnt/d/LIMYWORLD/site/src/app/api/admin/route.ts
CLASS: N/A
METHOD: POST()
DESCRIPTION: `getAuthenticatedUserOrRefresh` returns a `UserPayload` whose `role` comes from the JWT. If an admin is demoted, existing access tokens (15-minute lifetime) still grant admin rights until expiry, and refresh tokens (7-day lifetime) keep re-issuing admin tokens.
ROOT CAUSE: Role claim is not re-checked against the database on privileged actions.
EXPLOITABILITY: Medium
IMPACT: A demoted moderator/admin retains privileged capabilities for up to the token lifetime or until refresh is blocked.
FIX: On every admin action, query the DB for the current role: `SELECT role FROM users WHERE id = $1` and reject if not `ADMIN`/`MODERATOR`. Also rotate sessions on role changes and revoke old sessions.
```

---

### 10. `bcryptjs` remains a dependency alongside `argon2` and fallback comparison accepts weak hashes

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / CRYPTOGRAPHY
FILE: /mnt/d/LIMYWORLD/site/src/lib/auth.ts
CLASS: N/A
METHOD: verifyPassword(), hashPassword()
DESCRIPTION: `verifyPassword` detects `$2a$`/`$2b$` hashes and falls back to `bcryptjs`. This is needed for LimboAuth compatibility, but there is no policy forcing migration away from bcrypt, and `bcryptjs` is slower than native argon2 in JS. The fallback path also swallows exceptions and returns false, which is correct but hides DoS attempts.
ROOT CAUSE: Legacy compatibility without migration deadline or work-factor floor.
EXPLOITABILITY: Low
IMPACT: Persisted weak/old bcrypt hashes may have low cost factors. Long-term cryptographic agility becomes technical debt.
FIX: Add a migration check that re-hashes bcrypt passwords to Argon2id on successful login and stores `legacy_hash_type` for monitoring. Enforce a minimum bcrypt cost (e.g., 10) before accepting legacy hashes.
```

---

### 11. Rate limiter silently bypasses when Redis is unavailable

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / AVAILABILITY / RATE LIMITING
FILE: /mnt/d/LIMYWORLD/site/src/lib/rate-limiter.ts
CLASS: N/A
METHOD: rateLimit()
DESCRIPTION: If Redis is not in `connect`/`ready`/`connecting` state, the limiter falls back to an in-memory Map. The Map is unbounded (until cleanup), process-local, and does not share counters across horizontally scaled Next.js instances.
ROOT CAUSE: Redis failures are tolerated by bypassing global rate limiting.
EXPLOITABILITY: Medium
IMPACT: Under Redis outage or DDoS, per-instance rate limits are trivially evaded by distributing requests across many pods. The memory Map can also grow unbounded during an attack.
FIX: Treat Redis as a hard dependency for rate limiting in production, or use a shared store. Bound the fallback map strictly and fail closed (return 429) when capacity is exceeded.
```

---

### 12. WebSocket server is a single Node process and cannot scale horizontally

```
SEVERITY: HIGH
CATEGORY: PERFORMANCE / SCALABILITY / ARCHITECTURE
FILE: /mnt/d/LIMYWORLD/site/src/websocket/server.js
CLASS: N/A
METHOD: N/A
DESCRIPTION: The standalone WebSocket server holds all client sockets in a local `Set` and broadcasts by iterating over it. Running more than one replica will split the audience; clients connected to different nodes will not receive the same messages unless an external pub/sub fan-out layer is added.
ROOT CAUSE: In-memory client registry instead of a shared broker.
EXPLOITABILITY: N/A (scalability)
IMPACT: A single process will hit the Node.js event-loop / file-descriptor limit well before 50k concurrent connections. Horizontal scaling shards the broadcast, breaking the stats feed.
FIX: Use Redis pub/sub or a message queue to fan-out `stats_update` messages to all WebSocket worker nodes, or migrate to a horizontally scalable gateway (e.g., Socket.IO with Redis adapter, or NATS).
CODE EXAMPLE:
  // Each node subscribes to a broadcast channel
  redisSub.subscribe('limyworld:ws:broadcast')
  redisSub.on('message', (_, msg) => { localClients.forEach(c => c.send(msg)) })
```

---

### 13. WebSocket connection limit is per-process, not per-IP globally

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / WEBSOCKET / SCALABILITY
FILE: /mnt/d/LIMYWORLD/site/src/websocket/server.js
CLASS: N/A
METHOD: wss.on('connection')
DESCRIPTION: `connectionsByIp` is a local `Map`. With a load balancer distributing connections across multiple WebSocket nodes, a single client can exceed `WS_MAX_CONNECTIONS_PER_IP` on each node.
ROOT CAUSE: No shared IP connection counter.
EXPLOITABILITY: Medium
IMPACT: A single attacker can open `WS_MAX_CONNECTIONS_PER_IP × node_count` connections, exhausting file descriptors and memory across the cluster.
FIX: Use Redis or a shared cache (e.g., `INCR`/`EXPIRE`) to track active connection counts per IP across all nodes. Accept only after checking the global count.
```

---

### 14. PostgreSQL connection pool size is fixed at 20 and WS server uses a separate pool

```
SEVERITY: MEDIUM
CATEGORY: PERFORMANCE / DATABASE
FILE: /mnt/d/LIMYWORLD/site/src/lib/db.ts
CLASS: N/A
METHOD: N/A
DESCRIPTION: The Next.js `pg.Pool` is hard-coded to `max: 20`. The standalone WebSocket server creates its own pool (also no explicit `max`). At high concurrency (5k–50k) the default pool will saturate, and having two independent pools (Next.js + WS) doubles the connection count to Postgres.
ROOT CAUSE: Hard-coded pool size and independent pools per service.
EXPLOCUSABILITY: N/A (scalability)
IMPACT: Request queuing, latency spikes, and eventual 500 errors under load. No observability into waiting clients.
FIX: Make `DB_POOL_MAX` configurable. Size pools based on expected load (e.g., `max = floor(DB_MAX_CONNECTIONS / (next_replicas + ws_replicas)) - headroom`). Add `pgBouncer` or a similar pooler in front of Postgres.
CODE EXAMPLE:
  max: parseInt(process.env.DB_POOL_MAX || '20', 10)
```

---

### 15. `query()` helper runs `DELETE FROM user_sessions WHERE expires_at < $1` on every refresh rotation

```
SEVERITY: MEDIUM
CATEGORY: PERFORMANCE / DATABASE
FILE: /mnt/d/LIMYWORLD/site/src/lib/auth.ts
CLASS: N/A
METHOD: validateSessionAndRotate()
DESCRIPTION: Every refresh request triggers a full table scan delete of expired sessions (`expires_at < now()`). With many sessions this becomes expensive and blocks concurrent rotation.
ROOT CAUSE: Cleanup piggy-backed on the hot refresh path.
EXPLOITABILITY: N/A (performance)
IMPACT: Latency increases linearly with session table size; under refresh storms (5k+ users) this can dominate DB load.
FIX: Move cleanup to a background cron job or Postgres `pg_cron` / scheduled Vercel cron. Index `user_sessions(expires_at)` if not already indexed.
```

---

### 16. Login brute-force protection uses IP and identifier but misses global per-identifier lockout

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / AUTHENTICATION
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/login/route.ts
CLASS: N/A
METHOD: POST()
DESCRIPTION: Rate limits are `login_ip:${ip}` (5 per 15 min) and `login_user:${identifier}` (5 per 15 min). An attacker can rotate IPs to bypass the per-identifier limit because there is no global account lockout after repeated failed passwords across IPs.
ROOT CAUSE: Rate limiting keyed only by IP and identifier independently.
EXPLOITABILITY: Medium
IMPACT: Credential stuffing distributed across proxies can still test many passwords per account.
FIX: Maintain a global per-account failed-attempt counter in Redis, independent of IP. Lock the account temporarily after N failures (e.g., 10 within 1 hour) and notify the user.
```

---

### 17. Registration success message leaks whether SMTP is configured

```
SEVERITY: LOW
CATEGORY: SECURITY / INFORMATION DISCLOSURE
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/register/route.ts
CLASS: N/A
METHOD: POST()
DESCRIPTION: When SMTP is not configured, the API returns a success response saying "Письмо будет отправлено после настройки почтового сервера". This confirms to any visitor that outbound email is disabled.
ROOT CAUSE: Different success message branches based on SMTP configuration.
EXPLOITABILITY: Low
IMPACT: Reconnaissance for targeted abuse; users may not understand the account is unverified.
FIX: Return a generic "If the email is valid, a verification link has been sent" message in all cases, and log the local URL internally only.
```

---

### 18. Email verification token is passed as a query parameter and may be logged

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / SESSION / PRIVACY
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/verify/route.ts
CLASS: N/A
METHOD: GET()
DESCRIPTION: Verification links use `/api/auth/verify?token=...`. Reverse-proxy access logs, browser history, and referrer headers will capture the raw secret token before it is hashed.
ROOT CAUSE: Token transmitted in URL.
EXPLOITABILITY: Medium
IMPACT: Token leakage via logs/referrers can allow account takeover if the token is reused or not expired promptly.
FIX: Send tokens via POST body where possible, or at least use one-time tokens that are deleted on first use and hashed on storage. Add HMAC signature to links if they must be in URLs.
```

---

### 19. `queryMemory` fallback allows arbitrary-looking updates to return `rowCount: 1`

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / DATABASE / TESTING
FILE: /mnt/d/LIMYWORLD/site/src/lib/db.ts
CLASS: N/A
METHOD: queryMemory()
DESCRIPTION: The in-memory mock returns `rowCount: 1` for any `UPDATE users` query regardless of predicate. Tests or degraded production could see false positives.
ROOT CAUSE: Mock implementation is too permissive.
EXPLOITABILITY: Low
IMPACT: Degraded-mode behaviour differs from real database, hiding bugs during development and potentially causing incorrect logic if memory fallback ever activates in production.
FIX: Make the memory mock stricter or disable it outside unit tests.
```

---

### 20. `x-forwarded-for` parsing trusts first element when chain contains comma

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / NETWORKING
FILE: /mnt/d/LIMYWORLD/site/src/lib/ip.ts
CLASS: N/A
METHOD: getClientIp()
DESCRIPTION: When `TRUSTED_PROXIES` is set and `x-forwarded-for` contains a comma, the code takes the left-most entry. In most deployments the left-most value is the client-supplied, untrusted original IP; the right-most value from the trusted proxy is the correct one.
ROOT CAUSE: Misinterpretation of X-Forwarded-For ordering.
EXPLOITABILITY: Medium
IMPACT: Attackers can spoof their IP to bypass IP-based rate limits, ban evasion, or pollute security logs.
FIX: When using `TRUSTED_PROXIES`, validate the full chain and return the right-most IP from a trusted proxy (usually the entry immediately before the last trusted proxy). If that is not feasible, ignore `x-forwarded-for` and rely on the connection IP, as the code already does by default.
```

---

### 21. WebSocket server `verifyClient` performs DB lookup synchronously-ish and can block

```
SEVERITY: MEDIUM
CATEGORY: PERFORMANCE / WEBSOCKET
FILE: /mnt/d/LIMYWORLD/site/src/websocket/server.js
CLASS: N/A
METHOD: verifyClient()
DESCRIPTION: `verifyClient` accepts a callback. The implementation queries the DB for an active session before allowing the upgrade. If the DB is slow, pending upgrades accumulate and can exhaust file descriptors / memory.
ROOT CAUSE: Synchronous-feeling DB verification during the upgrade handshake without timeout.
EXPLOITABILITY: Medium
IMPACT: Slowloris-style attack on WebSocket upgrades during DB pressure.
FIX: Add a short timeout around the session lookup in `verifyClient`, and reject upgrades if the DB is unavailable. Consider moving authentication to the first message after upgrade for anonymous stats connections.
```

---

### 22. Client-side `localStorage` stores user nickname and is used for auth state

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / CLIENT-SIDE
FILE: /mnt/d/LIMYWORLD/site/src/app/login/page.tsx
CLASS: LoginContent
METHOD: handleSubmit()
DESCRIPTION: After login, the client stores `user` in `localStorage` and dispatches `auth_change`. This is only UI state, but components such as `Navbar` and `ShopPage` use it to decide whether to show the profile link or fetch `/api/profile`. `localStorage` is accessible to any XSS payload.
ROOT CAUSE: Client-side auth state mirror in a storage accessible to JavaScript.
EXPLOITABILITY: Low/Medium
IMPACT: XSS can read or manipulate the cached user object, though it cannot steal HTTP-only cookies. It can cause UI confusion (e.g., showing admin UI to a non-admin).
FIX: Treat `localStorage.user` as a cache hint only; always re-validate server-side. Do not expose role decisions to client-only code. Add integrity checks or use a short-lived session flag from a `SameSite=Strict` non-httpOnly cookie if needed.
```

---

### 23. Missing `Content-Security-Policy` for API routes and `connect-src` allows `ws:`/`wss:` anywhere

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / XSS / CSP
FILE: /mnt/d/LIMYWORLD/site/src/middleware.ts
CLASS: N/A
METHOD: middleware()
DESCRIPTION: CSP is set only for page routes (matcher excludes `api`, `_next/static`, `_next/image`, `favicon.ico`). `connect-src 'self' ws: wss:` permits WebSocket connections to any host, weakening CSP's ability to restrict exfiltration.
ROOT CAUSE: Broad `connect-src` directive and API routes not covered.
EXPLOITABILITY: Low/Medium
IMPACT: A successful XSS can open WebSockets or fetch to arbitrary origins. API responses do not inherit the page CSP.
FIX: Narrow `connect-src` to the explicit API origin and WebSocket origin (e.g., `'self' wss://stats.limyworld.ru https://api.limyworld.ru`). Add security headers to API responses too (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
```

---

### 24. `escapeHtml` helper uses type assertion that can miss tags

```
SEVERITY: LOW
CATEGORY: SECURITY / XSS
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/register/route.ts
CLASS: N/A
METHOD: escapeHtml()
DESCRIPTION: The replacement map is typed with `as` and the fallback returns the tag unchanged. While current usage covers `&<>'"`, the pattern is fragile for future additions (e.g., backticks for IE legacy).
ROOT CAUSE: Manual escaping with type assertion.
EXPLOITABILITY: Low
IMPACT: Future maintainers may introduce bypasses.
FIX: Replace manual escaping with a small helper that maps all known HTML entities, or use a templating library that escapes by default (e.g., React components rendered to string via `renderToStaticMarkup`).
```

---

### 25. `next` canary dependency exposes known PostCSS XSS advisory

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / DEPENDENCIES
FILE: /mnt/d/LIMYWORLD/site/package.json
CLASS: N/A
METHOD: N/A
DESCRIPTION: `npm audit` reports a moderate PostCSS XSS vulnerability (`GHSA-qx2v-qp2m-jg93`) via the installed `next@canary` version, plus a high-severity nodemailer issue (`GHSA-mm7p-fcc7-pg87` and others).
ROOT CAUSE: Pinned/older transitive dependencies.
EXPLOITABILITY: Medium
IMPACT: The PostCSS issue could affect server-rendered CSS stringification; nodemailer issues can lead to SMTP injection or unintended recipients.
FIX: Upgrade `nodemailer` to `^9.0.3` (or latest). Update `next` canary to a version bundling PostCSS `>=8.5.10`. Re-run `npm audit` after updates.
```

---

### 26. Telegram 2FA OTP uses SHA-256 and short 6-digit code with no account lockout per user

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / MFA
FILE: /mnt/d/LIMYWORLD/site/src/app/api/auth/login/route.ts
CLASS: N/A
METHOD: check2fa()
DESCRIPTION: Telegram OTP codes are 6 digits and stored as SHA-256 hashes. They are deleted after use, but there is no per-user brute-force lockout for Telegram OTP (only a per-user TOTP rate limit applies later, and the `2fa:${userId}` limit is checked only when `code` is provided). An attacker can request many codes and brute-force the 1,000,000 space offline if the DB is compromised because SHA-256 is fast.
ROOT CAUSE: Fast hash for short-lived OTP; no global account lockout.
EXPLOITABILITY: Medium
IMPACT: If an attacker obtains the OTP table, all Telegram OTPs can be cracked offline quickly.
FIX: Store Telegram OTPs with `bcrypt` or `argon2` (acceptable because they are short-lived and few), or use HMAC with a server secret. Enforce a strict global per-user attempt limit and expire codes aggressively.
```

---

### 27. No request body size limits on JSON API routes

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / API / DOS
FILE: /mnt/d/LIMYWORLD/site/src/app/api/checkout/mock/route.ts
CLASS: N/A
METHOD: POST()
DESCRIPTION: API routes call `req.json()` without size limits. A malicious client can POST a multi-megabyte JSON body to consume memory and CPU.
ROOT CAUSE: Next.js default body parser limits not configured.
EXPLOITABILITY: Medium
IMPACT: Memory exhaustion and latency spikes; amplification vector.
FIX: Configure `bodyParser: { sizeLimit: '1mb' }` in `next.config.ts` or validate `Content-Length` before parsing. Apply stricter limits to specific routes (e.g., login/register 32 KB).
```

---

### 28. WebSocket `stats_update` broadcasts contain full top-wealth player list and PII

```
SEVERITY: LOW
CATEGORY: SECURITY / PRIVACY
FILE: /mnt/d/LIMYWORLD/site/src/websocket/server.js
CLASS: N/A
METHOD: refreshDbStats()
DESCRIPTION: Public stats broadcasts include `topWealth` with nicknames, balances, and ranks, plus `latestRegistrations` with nicknames. This is intentional public leaderboard data but may be considered PII under some regulations.
ROOT CAUSE: Public leaderboard included in the same broadcast as server stats.
EXPLOITABILITY: Low
IMPACT: Mass exposure of player financial/registration data to unauthenticated WebSocket clients.
FIX: Provide a public stats endpoint that excludes detailed wealth/registration data, and require authentication for the detailed leaderboard. Document the data classification.
```

---

### 29. Docker Compose binds PostgreSQL, Redis, MySQL to loopback but uses plain passwords from `.env`

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / INFRASTRUCTURE
FILE: /mnt/d/LIMYWORLD/docker-compose.yml
CLASS: N/A
METHOD: N/A
DESCRIPTION: Services bind to `127.0.0.1`, which is good, but passwords come from `${POSTGRES_PASSWORD}`, etc., which are stored in the same `.env` file as the application secrets. The WebSocket container mounts the host's `limyworldstart` directory.
ROOT CAUSE: Single shared `.env` and host bind mount.
EXPLOITABILITY: Low/Medium
IMPACT: Secret sprawl; anyone with host access gets all credentials. Bind mounts can expose host files to the container.
FIX: Use Docker secrets or mount a read-only secrets file. Separate application secrets from infrastructure passwords. Avoid host bind mounts where possible; use named volumes.
```

---

### 30. Test script is a no-op

```
SEVERITY: LOW
CATEGORY: ARCHITECTURE / QUALITY
FILE: /mnt/d/LIMYWORLD/site/package.json
CLASS: N/A
METHOD: N/A
DESCRIPTION: `"test": "echo 'no tests' && exit 0"`. No automated tests exist for authentication, rate limiting, checkout, or WebSocket behaviour.
ROOT CAUSE: Tests not written.
EXPLOITABILITY: N/A
IMPACT: Regressions in security-critical code are not caught. Refactors are high-risk.
FIX: Add unit tests for `auth.ts`, `totp.ts`, `rate-limiter.ts`, and integration tests for all auth/profile/admin/checkout routes using `vitest` or `jest` with an in-memory or test-container database.
```

---

### 31. Missing `HttpOnly` / `Secure`/`SameSite` flags on client-side `localStorage` mirror

```
SEVERITY: LOW
CATEGORY: SECURITY / CLIENT-SIDE
FILE: /mnt/d/LIMYWORLD/site/src/components/layout/Navbar.tsx
CLASS: Navbar
METHOD: useEffect()
DESCRIPTION: The navbar fetches `/api/profile` on every mount and writes `user` to `localStorage`. Because `localStorage` is accessible to JavaScript, any successful XSS can read the nickname and trigger UI confusion.
ROOT CAUSE: Client-side session mirror.
EXPLOITABILITY: Low
IMPACT: Information disclosure and UI state manipulation under XSS.
FIX: Remove the `localStorage` mirror entirely; rely on HTTP-only cookies and SSR/server fetches for auth state. If client-side optimistic UI is needed, store only a non-sensitive boolean flag derived from a separate short-lived cookie.
```

---

### 32. Profile endpoint decrypts TOTP token on every load to compute `hasTotp`

```
SEVERITY: LOW
CATEGORY: SECURITY / PERFORMANCE
FILE: /mnt/d/LIMYWORLD/site/src/app/api/profile/route.ts
CLASS: N/A
METHOD: GET()
DESCRIPTION: The handler calls `decrypt(userData.totp_token)` on every profile fetch to determine whether 2FA is enabled. This performs unnecessary cryptographic work and exposes the plaintext seed in memory on every request.
ROOT CAUSE: No separate boolean `totp_enabled` column.
EXPLOITABILITY: Low
IMPACT: Minor performance hit and increased memory exposure of secrets.
FIX: Add a non-null boolean column `totp_enabled` updated only during 2FA setup/disable. Use it for the API response; decrypt only during login or TOTP management.
```

---

### 33. SQLite migration path resolution walks outside project root

```
SEVERITY: LOW
CATEGORY: SECURITY / PATH TRAVERSAL
FILE: /mnt/d/LIMYWORLD/site/src/lib/db.ts
CLASS: N/A
METHOD: resolveMigrationPath()
DESCRIPTION: The function tries `../db/migrations/`, `./db/migrations/`, `./site/../db/migrations/`, and `./site/db/migrations/`. If `process.cwd()` is attacker-influenced or the working directory changes, migrations could be loaded from unexpected paths.
ROOT CAUSE: Heuristic path traversal for migration discovery.
EXPLOITABILITY: Low
IMPACT: Potential loading of untrusted SQL migration files.
FIX: Resolve migrations relative to a known anchor file (`__dirname` or `import.meta.url`) and validate the resolved path is within the project root.
```

---

### 34. `useWebsocketStats` reconnects unconditionally with no backoff cap or jitter

```
SEVERITY: LOW
CATEGORY: PERFORMANCE / CLIENT-SIDE
FILE: /mnt/d/LIMYWORLD/site/src/hooks/useWebsocketStats.ts
CLASS: N/A
METHOD: useWebsocketStats()
DESCRIPTION: On close/error the hook reconnects every 5 seconds forever. During server outages, thousands of clients will hammer the server in lock-step.
ROOT CAUSE: Fixed reconnect interval.
EXPLOITABILITY: Low
IMPACT: Thundering herd on recovery; unnecessary battery/data usage on clients.
FIX: Implement exponential backoff with jitter (e.g., 1s, 2s, 4s ... 60s cap). Stop reconnecting after repeated failures and surface an offline state to the user.
```

---

### 35. No request id / correlation id / structured logging

```
SEVERITY: LOW
CATEGORY: ARCHITECTURE / OBSERVABILITY
FILE: /mnt/d/LIMYWORLD/site/src/lib/db.ts
CLASS: N/A
METHOD: N/A
DESCRIPTION: Logs are emitted to `console.*` with ad-hoc strings. There is no trace/correlation ID, no log level control, and no integration with a structured logger (e.g., Pino, Winston).
ROOT CAUSE: Default console logging.
EXPLOITABILITY: N/A
IMPACT: Hard to debug incidents, impossible to trace a request across Next.js API, WebSocket, and Redis; sensitive data may be logged inadvertently.
FIX: Adopt a structured logger, attach a `requestId` to every request, and redact tokens/passwords from logs.
```

---

### 36. `AnimatedCounter` uses `parseFloat` on string uptime and can render `NaN`

```
SEVERITY: LOW
CATEGORY: RELIABILITY / UI
FILE: /mnt/d/LIMYWORLD/site/src/components/sections/StatisticsSection.tsx
CLASS: AnimatedCounter
METHOD: useEffect()
DESCRIPTION: Uptime is a string like `"99.8%"`; `parseFloat` returns `99.8` which works, but any non-numeric string (e.g., "up") becomes `NaN`, breaking the counter.
ROOT CAUSE: Unsafe numeric coercion.
EXPLOITABILITY: None
IMPACT: UI crash or misleading display if the WebSocket server sends an unexpected uptime format.
FIX: Defensively parse and fall back to the raw string when conversion fails.
```

---

### 37. `ParticleBackground` canvas animation runs on every page with O(n²) neighbour checks

```
SEVERITY: LOW
CATEGORY: PERFORMANCE / UI
FILE: /mnt/d/LIMYWORLD/site/src/components/ui/ParticleBackground.tsx
CLASS: ParticleBackground
METHOD: useEffect()
DESCRIPTION: The particle canvas computes distances between all 60 particles (1,770 comparisons per frame) on every animation frame. On low-end devices this wastes CPU/GPU.
ROOT CAUSE: Naïve O(n²) collision/distance loop.
EXPLOITABILITY: None
IMPACT: Battery drain and jank, especially on mobile. Irrelevant to server scalability but affects perceived performance.
FIX: Use a spatial grid or limit neighbour checks; reduce particle count on mobile/low-power mode.
```

---

### 38. Cart allows unlimited quantity and no server-side quantity validation

```
SEVERITY: MEDIUM
CATEGORY: SECURITY / API / ECONOMY
FILE: /mnt/d/LIMYWORLD/site/src/app/api/checkout/mock/route.ts
CLASS: N/A
METHOD: handleCheckout()
DESCRIPTION: The server trusts `item.quantity` from the client and only multiplies by the server-side price. There is no upper bound on quantity, integer overflow/underflow check, or stock limit.
ROOT CAUSE: No validation of `quantity` beyond existence.
EXPLOITABILITY: Medium
IMPACT: A client can send huge quantities causing large balance deductions, integer edge cases, or oversized Redis payloads. Negative quantities are blocked by the UI but not the API.
FIX: Validate `quantity` is an integer `>= 1` and `<= MAX_QUANTITY` (e.g., 100). Reject cart totals exceeding a configurable maximum.
```

---

### 39. `findLimboAuthUser` opens the LimboAuth SQLite DB read-only but queries `LOWER(NICKNAME)`

```
SEVERITY: LOW
CATEGORY: PERFORMANCE / DATABASE
FILE: /mnt/d/LIMYWORLD/site/src/lib/limboauth.ts
CLASS: N/A
METHOD: findLimboAuthUser()
DESCRIPTION: The query uses `LOWER(NICKNAME) = LOWER(?)`. Without a functional index on `LOWER(NICKNAME)` every login for a LimboAuth-backed user performs a full table scan.
ROOT CAUSE: Case-insensitive lookup without indexed expression.
EXPLOITABILITY: N/A
IMPACT: Login latency increases with the number of LimboAuth records; moderate DoS vector.
FIX: Create a SQLite index `CREATE INDEX idx_auth_nickname_lower ON "AUTH"(LOWER("NICKNAME"))` or normalise nicknames to lowercase in a separate column.
```

---

### 40. WebSocket server does not validate incoming JSON schema

```
SEVERITY: LOW
CATEGORY: SECURITY / WEBSOCKET
FILE: /mnt/d/LIMYWORLD/site/src/websocket/server.js
CLASS: N/A
METHOD: redisSub.on('message')
DESCRIPTION: Messages from Redis `limyworld:stats` are parsed and individual fields are sanitised, but there is no strict schema validation. Extra fields are silently passed through to clients.
ROOT CAUSE: Best-effort sanitisation without schema.
EXPLOITABILITY: Low
IMPACT: A compromised publisher can inject unexpected fields into the broadcast, potentially causing client parsing errors or XSS if the client renders fields unsafely.
FIX: Use a schema validator (e.g., Zod in the WS server) and reject/ignore messages that do not conform.
```

---

## Scalability Notes (100 / 500 / 1k / 5k / 10k / 50k concurrent users)

| Users | Concern |
|-------|---------|
| 100 | Works on a single Next.js + WS container. |
| 500 | PostgreSQL pool (20) may become tight if many long-running queries; Redis fallback rate-limiter becomes inconsistent if scaled to >1 instance. |
| 1k | WS single-process broadcast loop + heartbeat `O(n)` every 30s starts to matter. Consider clustering. |
| 5k | DB cleanup-on-refresh (finding 35) becomes noticeable. WS per-IP limits are local-only; horizontal scaling breaks limits. Need `pgBouncer`. |
| 10k | Single WS node approaches OS file-descriptor / Node event-loop limits. Need horizontal WS workers with shared pub/sub. |
| 50k | Next.js serverless/functions need caching/CDN and read replicas. WS needs dedicated broker (Redis pub/sub fan-out per node + load-balanced sticky upgrades). DB needs connection pooling and query optimisation. Checkout must be transactional and idempotent. |

---

## Site Sub-score

**Site sub-score: 58 / 100**

Rationale: Solid fundamentals (Argon2, refresh rotation, TOTP concept, CSP, rate limiting attempt) are offset by critical secrets management, reversible MFA storage, missing CSRF, no password reset, non-atomic economy, single-node WebSocket architecture, and dependency vulnerabilities.

---

## Top 10 Critical / High Issues

1. **Hard-coded production secrets in `.env`** (CRITICAL) — total compromise of tokens, database, and MFA encryption.
2. **TOTP secrets stored reversibly** (CRITICAL) — database breach defeats 2FA globally.
3. **No CSRF protection** (HIGH) — state-changing endpoints vulnerable to cross-site request forgery.
4. **No password reset flow** (HIGH) — impossible account recovery, support burden, account loss.
5. **Mock checkout deducts balance before validation** (HIGH) — economy integrity risk, race conditions.
6. **SQLite / in-memory DB fallback in production** (HIGH) — silent data loss under misconfiguration.
7. **Single-node WebSocket server cannot scale horizontally** (HIGH) — broadcast breaks and connections cap out before 50k users.
8. **Conditional `Secure` cookie flag + strict SameSite** (MEDIUM-HIGH) — session tokens over HTTP in misconfigured deploys; breaks future payment callbacks.
9. **Admin authorisation uses stale JWT role claim** (MEDIUM) — demoted admins retain privileges.
10. **Rate limiter bypasses to per-process memory on Redis failure** (MEDIUM) — distributed attacks evade limits.

---

## Verification Run

- `npm run typecheck` — passed (`tsc --noEmit` completed with no errors).
- `npm run lint` — timed out after 120 seconds; no results available.
- `npm audit` — reported 1 high (nodemailer) and 2 moderate (postcss via next canary) vulnerabilities.

---

*End of audit report.*
