#!/usr/bin/env bash
set -euo pipefail
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo ""
echo "============================================================"
echo "  OPES CDMS Desktop Edition - Linux Setup"
echo "  Powered by OPES Health Systems"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js 22 LTS is required to run this offline package."
  echo "    Install Node.js 22 from https://nodejs.org/ and re-run this script."
  exit 1
fi

if [ ! -d "node_modules/electron" ]; then
  echo "[1/3] Installing desktop runtime and local SQLite engine..."
  npm install
  echo "[2/3] Rebuilding SQLite database driver for Electron..."
  npm run rebuild
fi

echo "[3/3] Creating desktop application launcher entry..."
mkdir -p "$HOME/.local/share/applications"
cat > "$HOME/.local/share/applications/opes-cdms.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=OPES CDMS
Comment=Offline Clinical Document Management System (Powered by OPES Health Systems)
Exec=bash -c "cd '$APP_DIR' && npx electron ."
Icon=$APP_DIR/assets/icon.png
Terminal=false
Categories=Office;MedicalSoftware;
EOF
chmod +x "$HOME/.local/share/applications/opes-cdms.desktop" || true

echo "Starting OPES CDMS Desktop..."
exec npx electron .
