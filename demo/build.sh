#!/usr/bin/env bash
# Builds the static 체험판 into <out dir>: demo/build.sh <out dir>
# Needs apps/front/dist (bun run build). Builds the 체험판 API (apis/api/src/demo.rs, example data
# in memory), starts it and the screens on spare ports, follows every link (demo/crawl.mjs) and
# stops them again.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$(mkdir -p "$1" && cd "$1" && pwd)"
api_port=18000
web_port=13000
logs="$(mktemp -d)"
api_pid=""
web_pid=""
stop() {
  for p in $web_pid $api_pid; do kill "$p" 2>/dev/null || true; done
}
trap stop EXIT
wait_for() {
  for _ in $(seq 1 60); do
    curl -s -o /dev/null "$1" && return 0
    sleep 1
  done
  echo "not up: $1" >&2
  cat "$logs"/*.log >&2
  exit 1
}
# Its own target folder, so target/debug/api stays the real server.
(cd "$root" && cargo build --locked --features demo --target-dir target/demo)
# DEVUP24_CONTAINER: the screens give the Docker commands, the install the 체험판 points to.
start_api() {
  env "$@" PORT=$api_port DEVUP24_CONTAINER=1 "$root/target/demo/debug/api" > "$logs/api.log" 2>&1 &
  api_pid=$!
  wait_for "http://127.0.0.1:$api_port/api/setup"
}

# 처음 설정 as it looks before anyone has set up: saved now, shown in the 체험판 as it is.
start_api DEVUP24_DEMO_SETUP=1
(cd "$root/apps/front" && DEVUP24_API_URL="http://127.0.0.1:$api_port" exec node_modules/.bin/vinext start --port $web_port > "$logs/front.log" 2>&1) &
web_pid=$!
# DEVUP24_BASE_PATH: the path the front was built under (/devup-24 for GitHub Pages).
web="http://127.0.0.1:$web_port${DEVUP24_BASE_PATH:-}"
wait_for "$web/setup"
# As a link reader, like demo/crawl.mjs: the title in <head>.
curl -sf -A 'facebookexternalhit/1.1' "$web/setup" > "$logs/setup.html"
kill "$api_pid"
wait "$api_pid" 2>/dev/null || true

now=$(node -p 'Date.now()')
start_api DEVUP24_DEMO_NOW="$now"
cookie=$(curl -s -D - -o /dev/null -H 'content-type: application/json' \
  -d '{"username":"admin","password":"devup24-demo!","remember":true}' \
  "http://127.0.0.1:$api_port/api/auth/login" | grep -i '^set-cookie' | head -1 | sed 's/^[^:]*: //; s/;.*//' | tr -d '\r')
rm -rf "$out"
mkdir -p "$out"
DEMO_NOW="$now" DEMO_SETUP_HTML="$logs/setup.html" \
  node "$root/demo/crawl.mjs" "http://127.0.0.1:$web_port" "$cookie" "$out"
