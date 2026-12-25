@echo off
setlocal
cd /d "%~dp0.."
if not exist ".next\BUILD_ID" (
  echo Run npm ci and npm run build in Synote first.
  pause
  exit /b 1
)
title Synote - 127.0.0.1:4236
echo Paste your Claude API key below. Input is masked and kept in this session only.
echo Press Enter without a key to use the current environment or the demo.
powershell.exe -NoProfile -Command "$key = Read-Host 'ANTHROPIC_API_KEY' -AsSecureString; if ($key.Length) { $env:ANTHROPIC_API_KEY = ([System.Net.NetworkCredential]::new('', $key)).Password.Trim(); $env:ANTHROPIC_BASE_URL = 'https://api.anthropic.com' }; $key.Dispose(); node.exe node_modules/next/dist/bin/next start -H 127.0.0.1 -p 4236; exit $LASTEXITCODE"
if errorlevel 1 pause
