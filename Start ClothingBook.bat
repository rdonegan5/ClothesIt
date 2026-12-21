@echo off
rem Starts ClothingBook on this PC and opens it in its own window.
rem Leave this window open while you use it; close it to stop ClothingBook.
rem   "Start ClothingBook.bat" --lan   also lets a phone on the same Wi-Fi open it (location needs https).
title ClothingBook
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo ClothingBook needs Node.js to run on this PC.
  echo Install the LTS version from https://nodejs.org and then start this again.
  pause
  exit /b 1
)
echo Starting ClothingBook. Close this window to stop it.
echo.
node scripts\serve.mjs --open %*
if errorlevel 1 pause
