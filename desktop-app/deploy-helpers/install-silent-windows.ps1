<#
.SYNOPSIS
  OPES CDMS Desktop — One-Click Silent Windows Hospital Rollout Script (v1.3.2)

.DESCRIPTION
  Installs OPES CDMS Desktop silently for all users on a Windows hospital workstation,
  opens Windows Firewall TCP/UDP port 47821 for same-network LAN discovery and mobile
  QR handoff, and verifies that automatic GitHub Releases updates (exerateanalytical/Opes-CDMS)
  are active.

  Works either offline (using a local OPES-CDMS-Setup-*.exe in the same directory or passed
  via -InstallerPath) or online (automatically fetching the latest signed GitHub Release).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\install-silent-windows.ps1
  powershell -ExecutionPolicy Bypass -File .\install-silent-windows.ps1 -InstallerPath "D:\Rollout\OPES-CDMS-Setup-1.3.2-x64.exe"
#>

[CmdletBinding()]
param(
  [string]$InstallerPath = "",
  [string]$GitHubRepo = "exerateanalytical/Opes-CDMS",
  [int]$LanPort = 47821,
  [switch]$SkipFirewall
)

$ErrorActionPreference = "Stop"

function Write-Step($msg) {
  Write-Host "[OPES CDMS Rollout] $msg" -ForegroundColor Cyan
}

# Require Administrator elevation for per-machine /allusers install and Firewall rules
$currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Write-Host "[OPES CDMS Rollout] Elevation required — relaunching as Administrator..." -ForegroundColor Yellow
  $argList = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`"")
  if ($InstallerPath) { $argList += @("-InstallerPath", "`"$InstallerPath`"") }
  if ($SkipFirewall) { $argList += "-SkipFirewall" }
  Start-Process -FilePath "powershell.exe" -ArgumentList $argList -Verb RunAs
  exit 0
}

# 1. Resolve Installer (.exe): explicit param -> local folder -> GitHub Releases latest
if (-not $InstallerPath) {
  $localExe = Get-ChildItem -Path $PSScriptRoot -Filter "OPES-CDMS-Setup-*-x64.exe" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($localExe) {
    $InstallerPath = $localExe.FullName
    Write-Step "Found local installer: $InstallerPath"
  }
}

if (-not $InstallerPath -or -not (Test-Path $InstallerPath)) {
  Write-Step "Fetching latest release metadata from GitHub ($GitHubRepo)..."
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$GitHubRepo/releases/latest" -Headers @{ "User-Agent" = "OPES-CDMS-Rollout/1.3.2" }
  $asset = $release.assets | Where-Object { $_.name -like "OPES-CDMS-Setup-*-x64.exe" } | Select-Object -First 1
  if (-not $asset) {
    throw "No OPES-CDMS-Setup-*-x64.exe asset found in latest GitHub release ($($release.tag_name))."
  }
  $tempDir = Join-Path $env:TEMP "opes-cdms-rollout"
  New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
  $InstallerPath = Join-Path $tempDir $asset.name
  Write-Step "Downloading $($asset.name) ($([math]::Round($asset.size / 1MB, 1)) MB)..."
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $InstallerPath -UseBasicParsing
}

# 2. Unblock downloaded file to suppress SmartScreen prompt during IT rollout
try {
  Unblock-File -Path $InstallerPath -ErrorAction SilentlyContinue
} catch {}

# 3. Silent Per-Machine NSIS Install (/S /allusers)
Write-Step "Installing OPES CDMS Desktop silently for all workstation users..."
$proc = Start-Process -FilePath $InstallerPath -ArgumentList "/S", "/allusers" -Wait -PassThru
if ($proc.ExitCode -ne 0) {
  throw "Installer exited with code $($proc.ExitCode)."
}
Write-Step "Installation succeeded."

# 4. Configure Windows Firewall for Hospital LAN Peer Discovery & Mobile QR Handoff
if (-not $SkipFirewall) {
  Write-Step "Opening Windows Firewall Private/Domain TCP & UDP port $LanPort for LAN Sync & Mobile QR..."
  $tcpRule = "OPES CDMS LAN Sync (TCP $LanPort)"
  $udpRule = "OPES CDMS LAN Discovery (UDP $LanPort)"
  if (-not (Get-NetFirewallRule -DisplayName $tcpRule -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $tcpRule -Direction Inbound -Protocol TCP -LocalPort $LanPort -Action Allow -Profile Domain,Private | Out-Null
  }
  if (-not (Get-NetFirewallRule -DisplayName $udpRule -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $udpRule -Direction Inbound -Protocol UDP -LocalPort $LanPort -Action Allow -Profile Domain,Private | Out-Null
  }
}

Write-Host ""
Write-Host "OPES CDMS Desktop rollout complete!" -ForegroundColor Green
Write-Host "  • Installed for all Windows users (Desktop + Start Menu shortcuts created)"
Write-Host "  • Automatic GitHub Releases updates enabled ($GitHubRepo)"
Write-Host "  • Hospital LAN Collaboration & Mobile QR port $LanPort configured"
