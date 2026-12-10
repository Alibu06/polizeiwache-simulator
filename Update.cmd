@echo off
title Polizeiwache-Simulator - Update
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js fehlt. Bitte einmalig Node.js LTS von https://nodejs.org installieren.
  pause
  exit /b 1
)
echo  Bitte das Spiel vorher schliessen.
node tools\update-cli.js
echo.
pause
