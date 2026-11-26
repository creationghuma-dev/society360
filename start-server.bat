@echo off
title Society360 - Server Starter
echo ========================================================
echo   Starting Society360 Local Application Server...
echo ========================================================
cd /d "%~dp0"
node scripts\server-control.js start
if %ERRORLEVEL% equ 0 (
  echo Launching application in default browser...
  start http://127.0.0.1:3000
)
echo.
echo Server is running in the background.
echo To turn OFF the server, double-click: stop-server.bat
echo ========================================================
pause
