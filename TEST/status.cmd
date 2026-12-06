@echo off
chcp 65001 >nul
title Status snapshot - plan workbench
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0status.ps1" %*
echo.
pause