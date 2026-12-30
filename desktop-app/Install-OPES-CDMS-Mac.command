#!/bin/bash
set -e
cd "$(dirname "$0")"

echo ""
echo "============================================================"
echo "  OPES CDMS Desktop Edition - macOS Setup"
echo "  Powered by OPES Health Systems"
echo "============================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js 22 LTS is required to run this offline package."
  echo "    Download it from: https://nodejs.org/"
  echo "    Then double-click Install-OPES-CDMS-Mac.command again."
  echo ""
  read -r -p "Press Enter to close..." _
  exit 1
fi

if [ ! -d "node_modules/electron" ]; then
  echo "[1/2] Installing desktop runtime and local SQLite engine..."
  npm install
  echo "[2/2] Rebuilding SQLite database driver for Electron..."
  npm run rebuild
fi

echo "Starting OPES CDMS Desktop..."
exec npx electron .
