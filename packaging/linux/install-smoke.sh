#!/usr/bin/env bash
# Linux install smoke (systemd, root via sudo): packaging/linux/install-smoke.sh <folder>
# Installs the folder as the devup24 service and checks install, first setup with the code
# from the journal, Ping as the service user, sudo devup24 commands, update keeping the data,
# uninstall keeping the data, and purge.
set -euo pipefail
dir="$(cd "$1" && pwd)"
base=http://127.0.0.1:3000
jar="$(mktemp)"

fail() {
  echo "FAIL: $*"
  sudo systemctl status devup24 --no-pager || true
  sudo journalctl -u devup24 --no-pager | tail -40 || true
  exit 1
}
wait_up() {
  for _ in $(seq 1 60); do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$base/login" || true)
    if [ "$code" = 200 ] || [ "$code" = 307 ]; then return 0; fi
    sleep 1
  done
  fail "screens not up on 3000"
}
api() {
  curl -s -b "$jar" -c "$jar" -H 'content-type: application/json' -X "$1" "$base$2" ${3:+-d "$3"}
}

sudo "$dir/install.sh"
systemctl is-active --quiet devup24 || fail "service not active"
wait_up
echo "ok installed and running"

# Output is captured first and matched with here-strings, never "| grep -q" under pipefail.
status=$(api GET /api/setup)
grep -q '"setupCodeCommand":"sudo devup24 setup-code"' <<< "$status" || fail "command: $status"
echo "ok screens show sudo devup24 setup-code"

# /var/lib/devup24 is 750 devup24: look inside it as root.
[ "$(sudo stat -c %U /var/lib/devup24/devup24.db)" = devup24 ] || fail "db owner"
[ "$(sudo stat -c '%U %a' /var/lib/devup24/secret.key)" = "devup24 600" ] || fail "secret.key owner and mode"
out=$(sudo devup24 setup-code) || fail "sudo devup24 setup-code exited $?"
grep -q "첫 설정 코드" <<< "$out" || fail "sudo devup24 setup-code: $out"
if devup24 setup-code 2> /dev/null; then fail "ran without sudo"; fi
others=$(sudo find /var/lib/devup24 ! -user devup24)
[ -z "$others" ] || fail "not owned by devup24: $others"
echo "ok sudo devup24 keeps the data owned by devup24"

# The service printed a first code to the journal; sudo devup24 setup-code above replaced it,
# so the one that counts is the code that command printed.
journal=$(sudo journalctl -u devup24 --no-pager)
grep -q '설정 코드' <<< "$journal" || fail "no setup code in the journal"
code=$(grep -oE '설정 코드: [0-9]+' <<< "$out" | grep -oE '[0-9]+$')
[ -n "$code" ] || fail "no code from sudo devup24 setup-code: $out"
me=$(api POST /api/setup "{\"setupCode\":\"$code\",\"username\":\"admin\",\"password\":\"devup24-pass!\"}")
grep -q '"username":"admin"' <<< "$me" || fail "setup: $me"
customers=$(api GET /api/customers)
customer=$(grep -oE '"id":[0-9]+' <<< "$customers" | head -1 | cut -d: -f2)
api POST /api/monitors "{\"customerId\":$customer,\"kind\":\"ping\",\"name\":\"ping\",\"target\":\"127.0.0.1\",\"intervalSeconds\":20,\"timeoutSeconds\":5,\"failureThreshold\":1,\"recoveryThreshold\":1,\"channelIds\":[],\"tagNames\":[]}" > /dev/null
for _ in $(seq 1 30); do
  monitors=$(api GET /api/monitors)
  grep -q '"message":"Ping 응답 1/1"' <<< "$monitors" && break
  sleep 1
done
grep -q '"message":"Ping 응답 1/1"' <<< "$monitors" || fail "ping: $monitors"
echo "ok first setup and Ping as the service user"

sudo "$dir/install.sh"
wait_up
status=$(api GET /api/setup)
grep -q '"needsSetup":false' <<< "$status" || fail "update lost the admin: $status"
monitors=$(api GET /api/monitors)
grep -q '"name":"ping"' <<< "$monitors" || fail "update lost the monitors: $monitors"
echo "ok update keeps data and login"

sudo "$dir/install.sh" --uninstall
systemctl is-active --quiet devup24 && fail "still running after uninstall"
[ ! -e /opt/devup24 ] && [ ! -e /usr/local/bin/devup24 ] || fail "program left after uninstall"
sudo test -f /var/lib/devup24/devup24.db || fail "uninstall removed the data"
sudo test -f /var/lib/devup24/secret.key || fail "uninstall removed secret.key"
echo "ok uninstall keeps the data"

sudo "$dir/install.sh" --purge
[ ! -e /var/lib/devup24 ] || fail "purge left the data"
id devup24 > /dev/null 2>&1 && fail "purge left the user"
echo "ok purge"
echo "install smoke passed"
