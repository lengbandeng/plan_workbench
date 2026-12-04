@echo off
chcp 65001 >nul
title Rollback production to previous build
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0rollback.ps1"
pause