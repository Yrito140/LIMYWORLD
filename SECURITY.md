# Security notes

## Secrets: single source of truth

All credentials live in **one root `.env`** file (never committed). Every
other `.env` consumed by a service (`site/.env`, `limyworld_bot/.env`) is
*generated* from it:

```sh
cp .env.example .env      # first time only, then fill in real secrets
./scripts/generate-env.sh # (re)generates site/.env and limyworld_bot/.env
```

Do not hand-edit `site/.env` or `limyworld_bot/.env` — edit the root `.env`
and re-run the script. This is what previously caused a Redis password
mismatch between the site and the bot: the two files were maintained by hand
and drifted out of sync.

`docker-compose.yml` reads the root `.env` directly (via `env_file: .env` and
`${VAR}` substitution), so containers always see the same values as the
root file without any extra step.

## Incident: backups committed to git history (2026-07-09)

A `backups/<timestamp>/` directory containing PostgreSQL/MySQL dumps, Redis
snapshot metadata, and Minecraft server data (including hashed passwords and
TOTP tokens for real user accounts, in `backups/20260709_141310/limyworld.sql`)
was committed to the repository. It has been:

1. Removed from the working tree and added to `.gitignore`.
2. Purged from the **entire git history** with `git filter-repo` (a plain
   `git rm` is not sufficient — the blobs remain reachable from old commits
   until history itself is rewritten).
3. Force-pushed to `origin/main`, replacing the public history.

**Anyone who previously cloned this repository must re-clone it.** The old
history (with the exposed dump) may still exist in local clones, forks, or
CI caches created before the rewrite; those copies should be deleted.

### Required secret rotation

Because the exposed dump contained real `password_hash` and `totp_token`
values, and the repository's `.env` handling previously risked drift between
services, rotate the following on any environment that used values matching
what was in that history:

| Secret | Where it's used | Action |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | Postgres container, `DATABASE_URL` | Generate new value, update root `.env`, run `generate-env.sh`, restart `postgres`/`websocket`/site/bot |
| `MYSQL_ROOT_PASSWORD` / `MYSQL_PASSWORD` | MySQL (LuckPerms) | Generate new value, update root `.env`, restart `mysql` |
| `REDIS_PASSWORD` | Redis, `REDIS_URL` | Generate new value, update root `.env`, run `generate-env.sh`, restart `redis`/site/bot |
| `RCON_PASSWORD` | Minecraft server RCON | Generate new value, update `server.properties` / root `.env` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Site session/auth tokens | Generate new value — this invalidates all existing sessions, which is expected |
| `TOTP_ENCRYPTION_KEY` | Encrypts stored TOTP secrets | Rotating this requires re-encrypting stored TOTP secrets or forcing users to re-enroll 2FA |
| `BACKUP_CODES_PEPPER` | TOTP backup codes | Rotating invalidates existing backup codes |
| `BOT_TOKEN` / Telegram bot token | Telegram bot | Revoke and regenerate via @BotFather |
| All `users.password_hash` in the exposed dump | Site accounts | Force a password reset for accounts that existed as of the dump date, since the hashes were exposed |

Generate new random values with:

```sh
openssl rand -hex 32        # for JWT/TOTP/pepper secrets
openssl rand -base64 24     # for database/redis passwords
```

After rotating, update the root `.env` on every environment (dev, staging,
production) and re-run `./scripts/generate-env.sh` in each, then restart the
affected services. This repository does not have direct access to any
production host, so production rotation must be performed by whoever
operates that server — this document exists so that operator can follow a
concrete checklist.

## Reporting

If you find a security issue in this repository, do not open a public issue
with exploit details. Contact the project maintainer directly.
