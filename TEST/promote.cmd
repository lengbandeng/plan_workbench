@echo off
chcp 65001 >nul
title Promote TEST build to production
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0promote.ps1"
pause