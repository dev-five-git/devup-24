#!/bin/sh
# Container smoke: docker/smoke.sh <image> [host port]
# Starts the image as devup24 with a fresh volume and checks what an installer sees:
# the first-run screen, the docker-exec commands it shows, the setup code, data kept over a
# restart, and the container stopping when the API stops.
set -eu
image="$1"
port="${2:-13000}"
name=devup24
volume="devup24-smoke-$$"
base="http://127.0.0.1:$port"

fail() {
  echo "FAIL: $*"
  docker logs "$name" 2>&1 | tail -30
  exit 1
}
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

wait_ready() {
  for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$name" 2>/dev/null)" = healthy ] && return 0
    sleep 1
  done
  fail "not healthy in 60s"
}

docker run -d --name "$name" -p "$port:3000" -v "$volume:/data" "$image" >/dev/null
wait_ready
echo "ok healthy"

code=$(curl -s -o /dev/null -w '%{http_code}' "$base/login")
[ "$code" = 200 ] || [ "$code" = 307 ] || fail "/login $code"
echo "ok /login $code"

status=$(curl -s "$base/api/setup")
echo "$status" | grep -q '"needsSetup":true' || fail "needsSetup: $status"
echo "$status" | grep -q 'docker exec devup24 devup24 setup-code' || fail "setup command: $status"
echo "ok first run shows: docker exec devup24 devup24 setup-code"

setup=$(docker exec "$name" devup24 setup-code)
echo "$setup" | grep -Eq '[0-9A-Z]{8}' || fail "setup-code printed: $setup"
echo "ok setup-code"

docker exec "$name" ls -l /data/devup24.db >/dev/null || fail "no /data/devup24.db"
key=$(docker exec "$name" cat /data/secret.key) || fail "no /data/secret.key"
docker restart "$name" >/dev/null
wait_ready
[ "$(docker exec "$name" cat /data/secret.key)" = "$key" ] || fail "another secret.key after restart"
docker exec "$name" devup24 setup-code >/dev/null || fail "setup-code after restart"
echo "ok restart keeps /data"

# NFR-004, through the real server: 60 a minute for a visitor the proxy names, then 429.
# Without X-Forwarded-For everyone comes from Docker's one inner address: 600 there.
last_of_61() {
  path="$1"
  shift
  for i in $(seq 1 61); do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$@" "$base$(printf "$path" "$i")")
    [ "$i" = 61 ] || [ "$code" = 404 ] || fail "$path request $i: $code" >&2
  done
  echo "$code"
}
code=$(last_of_61 '/api/public/status/none?n=%d' -H 'X-Forwarded-For: 203.0.113.9')
[ "$code" = 429 ] || fail "61st status request: $code"
page=$(curl -s -w '%{http_code}' -H 'X-Forwarded-For: 203.0.113.9' "$base/status/none")
case "$page" in
  *'다시 열 수 있습니다'*429) ;;
  *) fail "status page past the limit: $(echo "$page" | tail -c 300)" ;;
esac
code=$(last_of_61 '/api/public/status/none?n=%d')
[ "$code" = 404 ] || fail "61st status request without X-Forwarded-For: $code"
code=$(last_of_61 '/api/push/%064d')
[ "$code" = 429 ] || fail "61st unknown signal: $code"
code=$(curl -s -o /dev/null -w '%{http_code}' "$base/login")
[ "$code" = 200 ] || [ "$code" = 307 ] || fail "/login past the limit: $code"
echo "ok 60 requests a minute"

docker exec "$name" sh -c 'kill $(pidof devup24 | cut -d" " -f1)'
for _ in $(seq 1 15); do
  [ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.State.Running}}' "$name")" = false ] || fail "still running after the API stopped"
echo "ok container stops with the API"
echo "smoke passed"
