@echo off
setlocal EnableExtensions
title OPES CDMS Desktop Installer
cd /d "%~dp0"

echo.
echo ============================================================
echo   OPES CDMS Desktop Edition - Windows Setup
echo   Powered by OPES Health Systems
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js 22 LTS is required to run this offline package.
  echo     Download it from: https://nodejs.org/
  echo     After installing Node.js, double-click this file again.
  echo.
  echo     Alternatively, open https://opescdms.com in Chrome or Edge
  echo     and click the Install App icon in the address bar.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\electron" (
  echo [1/3] Installing desktop runtime and local SQLite engine...
  call npm install
  if errorlevel 1 (
    echo [!] npm install failed. Check your internet connection and retry.
    pause
    exit /b 1
  )
  echo [2/3] Rebuilding SQLite database driver for Electron...
  call npm run rebuild
  if errorlevel 1 (
    echo [!] Native rebuild failed. You may need Visual Studio Build Tools.
    pause
    exit /b 1
  )
) else (
  echo [1/3] Desktop runtime already installed.
)

echo [3/3] Creating OPES CDMS Desktop shortcut...
powershell -NoProfile -Command ^
  "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\OPES CDMS.lnk');" ^
  "$s.TargetPath='cmd.exe';" ^
  "$s.Arguments='/c cd /d \"' + '%~dp0'.TrimEnd('\') + '\" && npx electron .';" ^
  "$s.WorkingDirectory='%~dp0'.TrimEnd('\');" ^
  "$s.IconLocation='%~dp0assets\icon.png';" ^
  "$s.Save()" >nul 2>nul

echo.
echo Starting OPES CDMS Desktop...
start "" cmd /c "npx electron ."
exit /b 0
