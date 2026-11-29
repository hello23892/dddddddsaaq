#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Daewon Today — ThinkPad X220 Linux + Tailscale Funnel One-Command Setup
# ==============================================================================
# Optional: set APP_PIN before running to protect /api/riro/* on the public web:
#   APP_PIN=1234 bash x220-server/setup-x220.sh
# ==============================================================================

PORT="${PORT:-8088}"
APP_PIN="${APP_PIN:-}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RUN_USER="${SUDO_USER:-$USER}"
PYTHON_BIN="$(command -v python3)"

echo "=== [1/4] Checking Python 3 & Tailscale ==="
if [ -z "${PYTHON_BIN}" ]; then
  echo "ERROR: python3 not found. Install with: sudo apt update && sudo apt install -y python3"
  exit 1
fi

if ! command -v tailscale >/dev/null 2>&1; then
  echo "Installing Tailscale..."
  curl -fsSL https://tailscale.com/install.sh | sh
fi

if ! tailscale status >/dev/null 2>&1; then
  echo "Tailscale is not logged in yet. Running 'sudo tailscale up'..."
  sudo tailscale up
fi

echo "=== [2/4] Creating systemd service (daewon-today.service) ==="
SERVICE_FILE="/etc/systemd/system/daewon-today.service"
sudo tee "${SERVICE_FILE}" >/dev/null <<EOF
[Unit]
Description=Daewon Today (대원국제중학교) PWA & Riroschool Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${PROJECT_DIR}
Environment="HOST=127.0.0.1"
Environment="PORT=${PORT}"
Environment="APP_PIN=${APP_PIN}"
ExecStart=${PYTHON_BIN} ${SCRIPT_DIR}/server.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

echo "=== [3/4] Enabling and starting daewon-today service ==="
sudo systemctl daemon-reload
sudo systemctl enable --now daewon-today.service
sleep 1
sudo systemctl --no-pager status daewon-today.service | head -n 12

echo "=== [4/4] Exposing on surface web via Tailscale Funnel (HTTPS) ==="
# Note: Make sure MagicDNS, HTTPS Certificates, and Funnel are enabled in
# https://login.tailscale.com/admin/dns
sudo tailscale funnel --bg "${PORT}"

echo ""
echo "================================================================"
echo "  대원 투데이 X220 서버 + Tailscale Funnel 설정 완료!"
echo "================================================================"
tailscale funnel status || true
echo ""
echo "위 https://...ts.net 주소를 iPhone 13 mini Safari로 열고"
echo "[공유(□↑) -> 홈 화면에 추가] 를 누르세요!"
if [ -n "${APP_PIN}" ]; then
  echo "보안 PIN이 설정되어 있습니다. 앱 설정 탭의 '서버 접속 PIN'에 입력하세요."
fi
