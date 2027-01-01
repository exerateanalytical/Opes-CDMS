# OPES CDMS Desktop — Optional Windows Defender Firewall Helper (Run as Administrator)
# Opens local Private-network LAN ports ONLY (never Public profile):
#   - UDP 41234: Automatic workstation discovery on same Wi-Fi/Ethernet subnet
#   - TCP 47821: AES-256-GCM peer sync, Shared Folder queue & Mobile QR handoff

$ErrorActionPreference = 'Stop'

Write-Host "Configuring Windows Defender Firewall rules for OPES CDMS LAN (Private profile only)..." -ForegroundColor Cyan

$rules = @(
  @{ Name = 'OPES CDMS LAN Discovery (UDP 41234)'; Protocol = 'UDP'; LocalPort = 41234 },
  @{ Name = 'OPES CDMS Peer Sync & QR (TCP 47821)'; Protocol = 'TCP'; LocalPort = 47821 }
)

foreach ($r in $rules) {
  $existing = Get-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue
  if ($existing) {
    Remove-NetFirewallRule -DisplayName $r.Name | Out-Null
  }
  New-NetFirewallRule `
    -DisplayName $r.Name `
    -Direction Inbound `
    -Action Allow `
    -Protocol $r.Protocol `
    -LocalPort $r.LocalPort `
    -Profile Private `
    -RemoteAddress LocalSubnet `
    -Description 'Allows local hospital subnet discovery and encrypted peer sync for OPES CDMS Desktop.' | Out-Null
  Write-Host "  [OK] $($r.Name)" -ForegroundColor Green
}

Write-Host "Done. Verify inside OPES CDMS -> LAN Hub that workstations discover each other." -ForegroundColor Cyan
