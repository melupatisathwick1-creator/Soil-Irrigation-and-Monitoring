@echo off
title SoilSense Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.5 or newer is required to run SoilSense.
  echo Install it from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)
echo Starting SoilSense... your browser will open at http://localhost:3000
node server\server.js --open
pause
