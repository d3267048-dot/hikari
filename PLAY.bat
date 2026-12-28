@echo off
chcp 65001 >nul
title Hikari
cd /d "%~dp0"
if not exist "index.html" (
  echo Сначала распакуй весь архив в папку, потом запусти PLAY.bat оттуда.
  pause
  exit /b
)
echo Игра открывается в браузере. Не закрывай это окно, пока играешь.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
