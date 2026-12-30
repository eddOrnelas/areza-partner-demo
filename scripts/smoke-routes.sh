#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${SMOKE_PORT:-3099}"
export PORT
node "$ROOT/server.js" &
PID=$!
cleanup() { kill "$PID" 2>/dev/null || true; }
trap cleanup EXIT
sleep 0.6

check() {
  local path="$1"
  local code="$2"
  local got
  got=$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}${path}")
  if [[ "$got" != "$code" ]]; then
    echo "FAIL $path expected $code got $got" >&2
    exit 1
  fi
  echo "OK $path -> $got"
}

for path in / /shop /catalog /cart /checkout /orders /product /catalog.html /api/health; do
  check "$path" 200
done
check /no-such-partner-page 404

echo 'smoke-routes: OK'