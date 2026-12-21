#!/usr/bin/env bash
# Release folder smoke: scripts/bundle-smoke.sh <folder> [port]
# Runs the folder's devup24 with a fresh data/ and checks what someone who downloaded it sees:
# the screens on PORT, the first-run setup with "devup24 setup-code", the commands working
# beside the running server, and devup24 stopping when the screens stop.
set -euo pipefail
dir="$(cd "$1" && pwd)"
port="${2:-13100}"
api_port=$((port + 5000))
base="http://127.0.0.1:$port"
exe="$dir/devup24"
[ -f "$exe.exe" ] && exe="$exe.exe"
log="$(mktemp)"

fail() {
  echo "FAIL: $*"
  tail -40 "$log"
  exit 1
}
stop() {
  [ -n "${pid:-}" ] && kill "$pid" 2>/dev/null || true
  wait "${pid:-}" 2>/dev/null || true
}
trap stop EXIT

rm -rf "$dir/data"
PORT="$port" DEVUP24_API_PORT="$api_port" "$exe" > "$log" 2>&1 &
pid=$!
code=000
for _ in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$base/login" || true)
  if [ "$code" = 200 ] || [ "$code" = 307 ]; then break; fi
  kill -0 "$pid" 2>/dev/null || fail "devup24 exited"
  sleep 1
done
[ "$code" = 200 ] || [ "$code" = 307 ] || fail "/login $code"
echo "ok screens on $port ($code)"

grep -q "첫 설정 코드" "$log" || fail "no setup code in the log"
status=$(curl -s "$base/api/setup")
echo "$status" | grep -q '"needsSetup":true' || fail "needsSetup: $status"
echo "$status" | grep -q '"setupCodeCommand":"devup24 setup-code"' || fail "command: $status"
echo "ok first run"

for asset in /fonts/PretendardVariable.woff2 /icons/bell.svg; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$base$asset")
  [ "$code" = 200 ] || fail "$asset $code"
done
echo "ok static files"

[ -f "$dir/data/devup24.db" ] || fail "no data/devup24.db beside the binary"
(cd / && "$exe" setup-code) | grep -q "첫 설정 코드" || fail "setup-code from another folder"
echo "ok setup-code uses the folder's data/"

# The screens stop: devup24 follows within 15s and says why.
if command -v taskkill > /dev/null; then
  taskkill //F //IM node.exe > /dev/null
else
  pkill -f "$dir/web/server.js"
fi
for _ in $(seq 1 15); do
  kill -0 "$pid" 2>/dev/null || break
  sleep 1
done
kill -0 "$pid" 2>/dev/null && fail "devup24 still running after the screens stopped"
rc=0
wait "$pid" || rc=$?
pid=
[ "$rc" != 0 ] || fail "devup24 exited 0 after the screens stopped"
grep -q "화면 서버가 멈췄습니다" "$log" || fail "no reason in the log"
echo "ok devup24 stops with the screens (exit $rc)"
echo "bundle smoke passed"
