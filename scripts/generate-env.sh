#!/bin/sh
# Renders site/.env and limyworld_bot/.env from the root .env, using the
# *.env.template files as the single source of truth for which variables
# each service consumes. This guarantees every service gets the same
# POSTGRES_PASSWORD / REDIS_PASSWORD / etc. and prevents drift such as the
# Redis password mismatch that used to occur when .env files were edited
# by hand in multiple places.
#
# Usage:
#   1. Copy .env.example to .env at the repo root and fill in real secrets.
#   2. Run: ./scripts/generate-env.sh
#   3. site/.env and limyworld_bot/.env are (re)generated. Do not edit them
#      by hand — edit the root .env and re-run this script instead.
set -eu

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Error: root .env not found. Copy .env.example to .env and fill in secrets first." >&2
  exit 1
fi

# Export every variable defined in .env so the renderer can see it.
set -a
# shellcheck disable=SC1091
. ./.env
set +a

# Render a ${VAR} template to a target file using Node (avoids depending on
# `envsubst`/gettext, which is not always preinstalled).
render() {
  template="$1"
  target="$2"
  node -e '
    const fs = require("fs");
    const [tpl, out] = process.argv.slice(1);
    const src = fs.readFileSync(tpl, "utf8");
    const rendered = src.replace(/\$\{([A-Z0-9_]+)\}/g, (m, name) => {
      if (!(name in process.env)) return m;
      return process.env[name];
    });
    fs.writeFileSync(out, rendered);
  ' "$template" "$target"
  echo "Wrote $target from $template"
}

render "site/.env.template" "site/.env"
render "limyworld_bot/.env.template" "limyworld_bot/.env"

echo "Done. site/.env and limyworld_bot/.env now mirror the root .env."
