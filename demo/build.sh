#!/usr/bin/env bash
# Builds the static 체험판 into <out dir>: demo/build.sh <out dir> [targets base]
# Needs target/debug/api (cargo build) and apps/front/dist (bun run build). Starts the example
# services, a fresh API and the screens on spare ports, fills in example data, follows every
# link (demo/crawl.mjs) and stops them again.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$(mkdir -p "$1" && cd "$1" && pwd)"
targets="${2:-http://127.0.0.1:18080}"
api_port=18000
web_port=13000
data="$(mktemp -d)"
pids=()
stop() {
  for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done
}
trap stop EXIT
wait_for() {
  for _ in $(seq 1 60); do
    curl -s -o /dev/null "$1" && return 0
    sleep 1
  done
  echo "not up: $1" >&2
  exit 1
}

target_port=$(node -e 'const u=new URL(process.argv[1]); console.log(u.port||80)' "$targets")
node "$root/demo/targets.mjs" "$target_port" > "$data/targets.log" 2>&1 &
pids+=($!)
# DEVUP24_CONTAINER: the screens give the Docker commands, the install the 체험판 points to.
(cd "$root/apis/api" && PORT=$api_port DEVUP24_DATA_DIR="$data" DEVUP24_CONTAINER=1 exec ../../target/debug/api > "$data/api.log" 2>&1) &
pids+=($!)
wait_for "http://127.0.0.1:$api_port/api/setup"
code=$(grep -oE '설정 코드: [0-9]+' "$data/api.log" | tail -1 | grep -oE '[0-9]+$')
(cd "$root/apps/front" && DEVUP24_API_URL="http://127.0.0.1:$api_port" exec node_modules/.bin/vinext start --port $web_port > "$data/front.log" 2>&1) &
pids+=($!)
# DEVUP24_BASE_PATH: the path the front was built under (/devup-24 for GitHub Pages).
web="http://127.0.0.1:$web_port${DEVUP24_BASE_PATH:-}"
wait_for "$web/login"
# 처음 설정 as it looks before anyone has set up: saved now, shown in the 체험판 as it is.
curl -sf "$web/setup" > "$data/setup.html"
seeded=$(node "$root/demo/seed.mjs" "http://127.0.0.1:$api_port" "$code" "$data/devup24.db" "$targets")
echo "$seeded"
now=$(node -e 'console.log(JSON.parse(process.argv[1]).now)' "$seeded")
cookie=$(curl -s -D - -o /dev/null -H 'content-type: application/json' \
  -d '{"username":"admin","password":"devup24-demo!","remember":true}' \
  "http://127.0.0.1:$api_port/api/auth/login" | grep -i '^set-cookie' | head -1 | sed 's/^[^:]*: //; s/;.*//' | tr -d '\r')
rm -rf "$out"
mkdir -p "$out"
DEMO_NOW="$now" DEMO_SETUP_HTML="$data/setup.html" \
  node "$root/demo/crawl.mjs" "http://127.0.0.1:$web_port" "$cookie" "$out"
