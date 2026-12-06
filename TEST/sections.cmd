@echo off
chcp 65001 >nul
title Section index - plan workbench
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sections.ps1" %*
echo.
pause