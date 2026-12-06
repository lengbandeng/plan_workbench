@echo off
setlocal

rem Find node: prefer PATH, fall back to the DSH bundled runtime.
set "NODE="
for %%I in (node.exe) do if exist "%%~$PATH:I" set "NODE=%%~$PATH:I"
if not defined NODE if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "NODE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"

if not defined NODE (
  echo [ERROR] node.exe not found.
  echo   Put node on PATH, or make sure this exists:
  echo   %USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe
  exit /b 1
)

"%NODE%" "%~dp0run.js" %*
set "RC=%ERRORLEVEL%"

rem Print the current versions / sizes / diff / counts so nobody has to type them by hand.
if exist "%~dp0..\status.ps1" (
  echo.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\status.ps1" -Compact
)

exit /b %RC%