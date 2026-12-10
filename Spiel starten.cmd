@echo off
title Polizeiwache-Simulator
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js fehlt. Bitte einmalig Node.js LTS von https://nodejs.org installieren
  echo  und dann diese Datei erneut starten.
  echo.
  start "" "https://nodejs.org/de/download"
  pause
  exit /b 1
)
:start
node server\main.js
if %errorlevel%==3 (
  echo  Update installiert, Spiel startet neu ...
  goto start
)
pause
