@echo off
rem Starts ClothesIt on this PC and opens it in its own window.
rem Leave this window open while you use it; close it to stop ClothesIt.
rem   "Start ClothesIt.bat" --lan   also lets a phone on the same Wi-Fi open it (location needs https).
title ClothesIt
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo ClothesIt needs Node.js to run on this PC.
  echo Install the LTS version from https://nodejs.org and then start this again.
  pause
  exit /b 1
)
echo Starting ClothesIt. Close this window to stop it.
echo.
node scripts\serve.mjs --open %*
if errorlevel 1 pause
