#!/usr/bin/env bash
# Runs every test. Uses its own container, port and volume, so real data is never touched.
set -euo pipefail
cd "$(dirname "$0")/.."

export CRESCODE_PORT="${CRESCODE_TEST_PORT:-8091}"
export CRESCODE_URL="http://127.0.0.1:$CRESCODE_PORT"
compose() { docker compose -p crescode-test "$@"; }
node_box() { docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/w" -w "/w/$1" node:24-slim "${@:2}"; }
scripts/pack-plugins.py >/dev/null
logs=$(mktemp -d)
cleanup() { compose down -v >/dev/null 2>&1 || true; rm -rf "$logs"; }
trap cleanup EXIT

for dir in frontend e2e; do
  [ -d "$dir/node_modules" ] || node_box "$dir" npm ci --no-audit --no-fund
done

backend() {
  docker run --rm -v "$PWD/backend:/src:ro" -w /src python:3.13-slim sh -c \
    'pip install -q --root-user-action=ignore -r requirements-dev.txt && PYTHONDONTWRITEBYTECODE=1 python -m pytest -q -p no:cacheprovider'
}
frontend() { node_box frontend sh -c 'npx tsc --noEmit && npx vitest run'; }
start() { compose up -d --build --wait; }

# Every project with its design, in a stable order.
snapshot() {
  compose exec -T app python -c '
import json, urllib.request as u
get = lambda path: json.load(u.urlopen("http://127.0.0.1:8000/api/projects" + path))
print(json.dumps([get("/" + i) for i in sorted(p["id"] for p in get(""))]))'
}
# Comparing nothing with nothing would pass, so there must be something.
existing_projects() {
  local found
  found=$(snapshot) && [ -n "$found" ] && [ "$found" != "[]" ] && echo "$found" && return
  echo "no projects to compare" >&2
  return 1
}
survives_restart() {
  local before after
  before=$(existing_projects) || return 1
  compose down
  compose up -d --wait
  after=$(snapshot)
  [ "$before" = "$after" ] || { echo "data changed after a restart"; return 1; }
}
backup_round_trip() {
  local before
  before=$(existing_projects) || return 1
  compose exec -T app python -m app.backup dump > "$logs/backup.db"
  compose down -v
  compose run --rm -T app python -m app.backup restore < "$logs/backup.db"
  compose up -d --wait
  [ "$before" = "$(snapshot)" ] || { echo "restored data differs"; return 1; }
}

failed=0
report() { # name, exit code
  if [ "$2" -eq 0 ]; then echo "PASS  $1"; else echo "FAIL  $1"; cat "$logs/$1"; failed=1; fi
}
check() { local code=0; "$1" >"$logs/$1" 2>&1 || code=$?; report "$1" "$code"; return "$code"; }

backend >"$logs/backend" 2>&1 & backend_pid=$!
frontend >"$logs/frontend" 2>&1 & frontend_pid=$!
if check start; then
  browser() { (cd e2e && node node_modules/@playwright/test/cli.js test); }
  check browser || true
  check survives_restart || true
  check backup_round_trip || true
fi
code=0; wait "$backend_pid" || code=$?; report backend "$code"
code=0; wait "$frontend_pid" || code=$?; report frontend "$code"
exit "$failed"
