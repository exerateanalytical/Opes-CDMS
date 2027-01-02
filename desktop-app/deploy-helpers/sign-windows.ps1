<#
.SYNOPSIS
  OPES CDMS Desktop — Turnkey Windows Code-Signing Helper (Authenticode / Azure Trusted Signing)
.DESCRIPTION
  Signs OPES-CDMS-Setup-*.exe and OPES-CDMS-Portable-*.exe with SHA-256 + RFC3161 timestamping
  so Windows Defender SmartScreen displays your verified hospital/organization publisher name
  instead of "Unknown publisher".

  Supports two modes:
    1) PFX Certificate (DigiCert, Sectigo, SSL.com, or internal Hospital Enterprise CA):
       .\sign-windows.ps1 -TargetDir .\release -PfxPath C:\certs\opes.pfx -PfxPassword $env:CSC_KEY_PASSWORD
    2) Microsoft Azure Trusted Signing (recommended — ~$9.99/mo, instant SmartScreen trust):
       .\sign-windows.ps1 -TargetDir .\release -TrustedSigningDlib "C:\Tools\Azure.CodeSigning.Dlib.dll" -MetadataJson ".\trusted-signing-metadata.json"
#>
[CmdletBinding()]
param(
  [string]$TargetDir = ".\release",
  [string]$PfxPath = $env:CSC_LINK,
  [string]$PfxPassword = $env:CSC_KEY_PASSWORD,
  [string]$TrustedSigningDlib = $env:AZURE_SIGNING_DLIB,
  [string]$MetadataJson = $env:AZURE_SIGNING_METADATA,
  [string]$TimestampUrl = "http://timestamp.digicert.com"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-SignTool {
  $cmd = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $kitRoot = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
  if (Test-Path $kitRoot) {
    $found = Get-ChildItem -Path $kitRoot -Recurse -Filter "signtool.exe" -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "\\x64\\" } |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($found) { return $found.FullName }
  }
  throw "signtool.exe not found. Install the Windows 10/11 SDK (Signing Tools for Desktop Apps) first."
}

if (-not (Test-Path $TargetDir)) {
  throw "Target directory not found: $TargetDir"
}

$exes = Get-ChildItem -Path $TargetDir -Filter "OPES-CDMS-*.exe" -File
if (-not $exes -or $exes.Count -eq 0) {
  throw "No OPES-CDMS-*.exe installers found in $TargetDir"
}

$signTool = Resolve-SignTool
Write-Host "[OPES-SIGN] Using signtool: $signTool" -ForegroundColor Cyan

foreach ($exe in $exes) {
  Write-Host "[OPES-SIGN] Signing $($exe.Name)..." -ForegroundColor Cyan
  if ($TrustedSigningDlib -and $MetadataJson) {
    & $signTool sign /v /debug /fd SHA256 /tr "http://timestamp.acs.microsoft.com" /td SHA256 `
      /dlib $TrustedSigningDlib /dmdf $MetadataJson $exe.FullName
  } elseif ($PfxPath) {
    if (-not (Test-Path $PfxPath)) {
      throw "PFX certificate file not found: $PfxPath"
    }
    $args = @("sign", "/v", "/fd", "SHA256", "/tr", $TimestampUrl, "/td", "SHA256", "/f", $PfxPath)
    if ($PfxPassword) {
      $args += @("/p", $PfxPassword)
    }
    $args += $exe.FullName
    & $signTool @args
  } else {
    throw "Specify either -PfxPath (or CSC_LINK) OR -TrustedSigningDlib + -MetadataJson."
  }
  if ($LASTEXITCODE -ne 0) {
    throw "signtool failed for $($exe.Name) with exit code $LASTEXITCODE"
  }

  & $signTool verify /pa /v $exe.FullName
  if ($LASTEXITCODE -ne 0) {
    throw "Signature verification failed for $($exe.Name)"
  }
  $hash = (Get-FileHash -Path $exe.FullName -Algorithm SHA256).Hash.ToLower()
  Write-Host "[OPES-SIGN] OK $($exe.Name) · SHA256=$hash" -ForegroundColor Green
}

Write-Host "[OPES-SIGN] All Windows installers signed and verified cleanly." -ForegroundColor Green
