#!/bin/sh
# Runs the API and the screens together; when either stops, the other is stopped too and the
# container exits with that code, so `restart: always` brings both back.
set -u

PORT=8000 devup24 &
api=$!
PORT="${PORT:-3000}" HOSTNAME=0.0.0.0 node /app/front/server.js &
front=$!

stop() {
  kill -TERM "$api" "$front" 2>/dev/null
}
trap 'stop; wait; exit 0' TERM INT

while kill -0 "$api" 2>/dev/null && kill -0 "$front" 2>/dev/null; do
  sleep 1
done
if kill -0 "$api" 2>/dev/null; then wait "$front"; code=$?; else wait "$api"; code=$?; fi
stop
wait
exit "$code"
