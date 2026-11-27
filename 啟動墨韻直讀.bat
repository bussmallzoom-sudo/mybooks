@echo off
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist "node_modules\electron\dist\electron.exe" (
  echo [Error] Electron not found. Please run npm install first.
  pause
  exit /b 1
)
start "" "node_modules\electron\dist\electron.exe" .
