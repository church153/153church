@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"

set "SCRIPT_DIR=%~dp0"
set "LOG_FILE=%SCRIPT_DIR%update_videos.log"
set "LAST_RUN_FILE=%SCRIPT_DIR%last_run.txt"
set "SCHEDULED_MODE=0"
set "FORCE_MODE=0"

for %%A in (%*) do (
  if /I "%%~A"=="--scheduled" set "SCHEDULED_MODE=1"
  if /I "%%~A"=="--force" set "FORCE_MODE=1"
)

for /f "usebackq tokens=1,2,3" %%A in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH HH:mm:ss'"`) do (
  set "TODAY=%%A"
  set "CUR_HOUR=%%B"
  set "CUR_TIME=%%C"
)

if not defined TODAY (
  echo [ERROR] Failed to read system date/time.
  exit /b 1
)

call :log "=== Run started (scheduled=%SCHEDULED_MODE%, force=%FORCE_MODE%) ==="

rem 1. When triggered by scheduler (especially logon), only run at or after 10:00 AM
if "%SCHEDULED_MODE%"=="1" if "%FORCE_MODE%"=="0" (
  if 1%CUR_HOUR% LSS 110 (
    call :log "[SKIP] Current time %CUR_TIME% is before 10:00 AM."
    exit /b 0
  )
)

rem 2. Prevent duplicate runs/commits on the same date unless --force is passed
if "%FORCE_MODE%"=="0" if exist "%LAST_RUN_FILE%" (
  set "LAST_RUN="
  set /p LAST_RUN=<"%LAST_RUN_FILE%"
  for /f "tokens=* delims= " %%X in ("!LAST_RUN!") do set "LAST_RUN=%%X"
  if "!LAST_RUN!"=="%TODAY%" (
    call :log "[SKIP] Already updated today (%TODAY%). Use --force to override."
    exit /b 0
  )
)

rem 3. Locate Python
set "PYTHON_CMD="
where python >nul 2>&1 && set "PYTHON_CMD=python"
if not defined PYTHON_CMD (
  where py >nul 2>&1 && set "PYTHON_CMD=py -3"
)
if not defined PYTHON_CMD (
  call :log "[ERROR] Python executable not found in PATH."
  exit /b 1
)

rem 4. Fetch latest YouTube videos and shorts
call :log "[INFO] Running fetch_youtube.py..."
%PYTHON_CMD% "%SCRIPT_DIR%fetch_youtube.py" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  call :log "[ERROR] fetch_youtube.py failed."
  exit /b 1
)

rem 5. Locate Git and verify repository
set "GIT_EXE="
for /f "delims=" %%G in ('where git 2^>nul') do (
  if not defined GIT_EXE set "GIT_EXE=%%G"
)
if not defined GIT_EXE if exist "%ProgramFiles%\Git\cmd\git.exe" set "GIT_EXE=%ProgramFiles%\Git\cmd\git.exe"
if not defined GIT_EXE if exist "%ProgramFiles(x86)%\Git\cmd\git.exe" set "GIT_EXE=%ProgramFiles(x86)%\Git\cmd\git.exe"
if not defined GIT_EXE if exist "%LocalAppData%\Programs\Git\cmd\git.exe" set "GIT_EXE=%LocalAppData%\Programs\Git\cmd\git.exe"

if not defined GIT_EXE (
  call :log "[WARN] Git is not installed. videos.json was updated locally, but GitHub push was skipped."
  exit /b 2
)

if not exist "%SCRIPT_DIR%.git" (
  call :log "[WARN] .git directory not found. Connect this folder to https://github.com/church153/153church.git to enable auto-push."
  exit /b 2
)

rem 6. Commit and push only if videos.json has changes
set "HAS_CHANGES="
for /f "delims=" %%S in ('"%GIT_EXE%" status --porcelain -- videos.json 2^>nul') do (
  set "HAS_CHANGES=1"
)

if not defined HAS_CHANGES (
  call :log "[OK] No changes in videos.json. Skipping commit and push."
  >"%LAST_RUN_FILE%" echo %TODAY%
  exit /b 0
)

set "CUR_BRANCH=main"
for /f "delims=" %%B in ('"%GIT_EXE%" rev-parse --abbrev-ref HEAD 2^>nul') do (
  if not "%%B"=="" set "CUR_BRANCH=%%B"
)

call :log "[INFO] Changes detected in videos.json. Committing and pushing to origin/%CUR_BRANCH%..."
"%GIT_EXE%" add -- videos.json >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  call :log "[ERROR] git add failed."
  exit /b 1
)

"%GIT_EXE%" commit -m "chore: update YouTube videos (%TODAY%)" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  call :log "[ERROR] git commit failed."
  exit /b 1
)

"%GIT_EXE%" push origin "%CUR_BRANCH%" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
  call :log "[ERROR] git push failed. Check GitHub credentials or remote configuration."
  exit /b 1
)

>"%LAST_RUN_FILE%" echo %TODAY%
call :log "[OK] Successfully committed and pushed videos.json (%TODAY%)."
exit /b 0

:log
set "MSG=%~1"
echo [%TODAY% %CUR_TIME%] %MSG%
>>"%LOG_FILE%" echo [%TODAY% %CUR_TIME%] %MSG%
exit /b 0
