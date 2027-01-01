#!/usr/bin/env bash
# OPES CDMS Desktop — Optional Linux UFW Firewall Helper
# Opens local hospital LAN ports ONLY for RFC1918 private subnets (default: 192.168.0.0/16).
# Usage: sudo ./open-firewall-linux.sh [SUBNET_CIDR]
# Example: sudo ./open-firewall-linux.sh 10.20.0.0/16
set -euo pipefail

SUBNET="${1:-192.168.0.0/16}"

if ! command -v ufw >/dev/null 2>&1; then
  echo "[!] ufw not installed. If using firewalld or nftables, allow UDP 41234 and TCP 47821 from ${SUBNET}."
  exit 0
fi

echo "Allowing OPES CDMS LAN ports from ${SUBNET}..."
ufw allow from "${SUBNET}" to any port 41234 proto udp comment "OPES CDMS LAN Discovery"
ufw allow from "${SUBNET}" to any port 47821 proto tcp comment "OPES CDMS Peer Sync & QR"
ufw status numbered
echo "[OK] OPES CDMS LAN firewall rules added for ${SUBNET}."
