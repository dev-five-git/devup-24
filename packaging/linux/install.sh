#!/bin/sh
# Devup24 Linux install: run from the unpacked folder as root.
#
#   sudo ./install.sh             install or update, start the devup24 service
#   sudo ./install.sh --uninstall stop and remove the program (data stays)
#   sudo ./install.sh --purge     also delete the data in /var/lib/devup24
#
# Program in /opt/devup24, data in /var/lib/devup24, settings in /etc/devup24.env (PORT etc.),
# runs as the devup24 user under systemd. "sudo devup24 ..." runs admin commands as that user
# against the same data.
set -eu

PREFIX=/opt/devup24
DATA=/var/lib/devup24
ENV_FILE=/etc/devup24.env
UNIT=/etc/systemd/system/devup24.service
WRAPPER=/usr/local/bin/devup24
USER_NAME=devup24
here="$(cd "$(dirname "$0")" && pwd)"

if [ "$(id -u)" != 0 ]; then
  echo "root 권한이 필요합니다: sudo $0 $*" >&2
  exit 1
fi
command -v systemctl > /dev/null || {
  echo "systemd가 없는 시스템입니다. 폴더에서 ./devup24를 직접 실행하거나 Docker 이미지를 쓰세요." >&2
  exit 1
}

remove() {
  systemctl disable --now devup24 > /dev/null 2>&1 || true
  rm -f "$UNIT" "$WRAPPER"
  systemctl daemon-reload
  rm -rf "$PREFIX"
}

case "${1:-}" in
  --uninstall)
    remove
    echo "Devup24를 지웠습니다. 데이터는 $DATA 에 남아 있습니다."
    exit 0
    ;;
  --purge)
    remove
    rm -rf "$DATA" "$ENV_FILE"
    userdel "$USER_NAME" 2> /dev/null || true
    echo "Devup24와 데이터를 모두 지웠습니다."
    exit 0
    ;;
  "") ;;
  *)
    echo "사용법: sudo $0 [--uninstall | --purge]" >&2
    exit 2
    ;;
esac

if [ ! -x "$here/devup24" ] || [ ! -f "$here/web/server.js" ]; then
  echo "압축을 푼 devup24 폴더 안에서 실행하세요." >&2
  exit 1
fi
if [ "$here" = "$PREFIX" ]; then
  echo "$PREFIX 안에서는 실행할 수 없습니다. 새로 받은 폴더에서 실행하세요." >&2
  exit 1
fi

id "$USER_NAME" > /dev/null 2>&1 ||
  useradd --system --home-dir "$DATA" --no-create-home --shell /usr/sbin/nologin "$USER_NAME"
mkdir -p "$DATA"
chown "$USER_NAME:$USER_NAME" "$DATA"
chmod 750 "$DATA"

# Update: stop, replace the program, keep the data and settings.
systemctl stop devup24 > /dev/null 2>&1 || true
rm -rf "$PREFIX"
mkdir -p "$PREFIX"
cp -R "$here/devup24" "$here/web" "$PREFIX/"
[ -f "$here/README.txt" ] && cp "$here/README.txt" "$PREFIX/"
[ -f "$here/LICENSE" ] && cp "$here/LICENSE" "$PREFIX/"
chown -R root:root "$PREFIX"
chmod -R a+rX "$PREFIX"

[ -f "$ENV_FILE" ] || cat > "$ENV_FILE" << 'EOF'
# Devup24 settings; apply with: sudo systemctl restart devup24
# PORT=3000
# DEVUP24_API_PORT=8000
# DEVUP24_SECURE_COOKIES=1
EOF

cat > "$UNIT" << EOF
[Unit]
Description=Devup24 service monitoring
After=network-online.target
Wants=network-online.target

[Service]
User=$USER_NAME
Group=$USER_NAME
Environment=DEVUP24_DATA_DIR=$DATA
Environment="DEVUP24_COMMAND=sudo devup24"
EnvironmentFile=-$ENV_FILE
ExecStart=$PREFIX/devup24
Restart=always
RestartSec=3
# Ping opens a raw ICMP socket where unprivileged ping is off.
AmbientCapabilities=CAP_NET_RAW
CapabilityBoundingSet=CAP_NET_RAW
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA

[Install]
WantedBy=multi-user.target
EOF

# Admin commands run as the service user, so the data files keep their owner.
cat > "$WRAPPER" << EOF
#!/bin/sh
if [ "\$(id -u)" != 0 ]; then
  echo "sudo devup24 \$* 처럼 sudo를 붙여 실행하세요." >&2
  exit 1
fi
exec runuser -u $USER_NAME -- env DEVUP24_DATA_DIR=$DATA $PREFIX/devup24 "\$@"
EOF
chmod 755 "$WRAPPER"

systemctl daemon-reload
systemctl enable --now devup24 > /dev/null
port=$(sed -n 's/^PORT=//p' "$ENV_FILE" | tail -1)
echo "Devup24를 설치했습니다: http://$(hostname):${port:-3000}"
echo "첫 설정 코드: sudo journalctl -u devup24 | grep '설정 코드' (다시 만들기: sudo devup24 setup-code)"
