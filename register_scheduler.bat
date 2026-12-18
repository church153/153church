@echo off
setlocal

cd /d "%~dp0"

echo [153Church] Registering Windows Task Scheduler job...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0register_scheduler.ps1"
if errorlevel 1 (
  echo [ERROR] Failed to register scheduled task.
  if /I not "%~1"=="--no-pause" pause
  exit /b 1
)

echo.
echo [DONE] Scheduled task registered (Daily 10:00 AM + Logon after 10:00 AM).
if /I not "%~1"=="--no-pause" pause
exit /b 0
