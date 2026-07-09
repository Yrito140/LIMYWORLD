#!/bin/sh
# LIMYWORLD backup script — runs once per day inside the backup sidecar.
# Image is postgres:16-alpine, so we install mysql-client and redis on first run.
set -eu

# Idempotent install of extra clients (postgresql client tools are preinstalled).
if ! command -v mysqldump >/dev/null 2>&1 || ! command -v redis-cli >/dev/null 2>&1; then
  apk add --no-cache mysql-client redis >/dev/null 2>&1 || true
fi

run_backup() {
  DATE=$(date +%Y%m%d_%H%M%S)
  OUT=/archive/$DATE
  mkdir -p "$OUT"

  echo "[backup $DATE] starting"

  # PostgreSQL
  if [ -n "${POSTGRES_PASSWORD:-}" ]; then
    PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
      -h postgres -U postgres -d limyworld \
      > "$OUT/limyworld.sql" \
      && echo "[backup $DATE] postgres OK" \
      || echo "[backup $DATE] postgres FAILED"
  else
    echo "[backup $DATE] postgres skipped (no POSTGRES_PASSWORD)"
  fi

  # MySQL (LuckPerms)
  if [ -n "${MYSQL_PASSWORD:-}" ]; then
    mysqldump \
      -h mysql -u lp_user -p"$MYSQL_PASSWORD" limyworld_lp \
      > "$OUT/limyworld_lp.sql" \
      && echo "[backup $DATE] mysql OK" \
      || echo "[backup $DATE] mysql FAILED"
  else
    echo "[backup $DATE] mysql skipped (no MYSQL_PASSWORD)"
  fi

  # Redis snapshot (RDB via SAVE)
  if [ -n "${REDIS_PASSWORD:-}" ]; then
    redis-cli -h redis -a "$REDIS_PASSWORD" --no-auth-warning SAVE >/dev/null \
      && redis-cli -h redis -a "$REDIS_PASSWORD" --no-auth-warning \
           --rdb "$OUT/redis.rdb" \
        && echo "[backup $DATE] redis OK" \
        || echo "[backup $DATE] redis FAILED"
  else
    echo "[backup $DATE] redis skipped (no REDIS_PASSWORD)"
  fi

  # Minecraft data (optional, best-effort)
  if [ -d /mcdata ]; then
    cp -r /mcdata "$OUT/mcdata" 2>/dev/null \
      && echo "[backup $DATE] mcdata OK" \
      || echo "[backup $DATE] mcdata partial"
  fi

  echo "[backup $DATE] done"
}

# Main loop — run once on start, then every 24h.
while true; do
  run_backup
  sleep 86400
done
