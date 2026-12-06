@echo off
chcp 65001 >nul
title Baseline check - plan workbench
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0check.ps1"
set "RC=%ERRORLEVEL%"
echo.
if not "%RC%"=="0" echo [FAIL] Baseline check found problems. See the messages above.
pause
exit /b %RC%