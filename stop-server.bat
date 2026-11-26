@echo off
title Society360 - Server Stopper
echo ========================================================
echo   Stopping Society360 Local Application Server...
echo ========================================================
cd /d "%~dp0"
node scripts\server-control.js stop
echo ========================================================
pause
