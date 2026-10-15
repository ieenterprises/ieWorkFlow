@echo off
title ieWorkFlow Desktop Workstation
echo ========================================================
echo   Launching ieWorkFlow Desktop Workstation & Browser
echo ========================================================
echo.
cd /d "%~dp0"
node electron/start-desktop.js
pause
