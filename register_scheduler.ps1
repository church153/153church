# Registers Windows Task Scheduler task for daily 10:00 AM + post-10:00 AM logon sync.
$ErrorActionPreference = 'Stop'

$TaskName = '153Church-UpdateYouTubeVideos'
$ProjectDir = $PSScriptRoot
$BatchPath = Join-Path $ProjectDir 'update_videos.bat'

if (-not (Test-Path $BatchPath)) {
    throw "update_videos.bat not found at: $BatchPath"
}

$CurrentUser = if ($env:USERDOMAIN) { "$($env:USERDOMAIN)\$($env:USERNAME)" } else { $env:USERNAME }

$Action = New-ScheduledTaskAction `
    -Execute 'cmd.exe' `
    -Argument "/c `"`"$BatchPath`" --scheduled`"" `
    -WorkingDirectory $ProjectDir

# Trigger 1: Daily at 10:00 AM
$DailyTrigger = New-ScheduledTaskTrigger -Daily -At '10:00'

# Trigger 2: At current user logon (with 30s delay for network readiness; batch enforces >= 10:00 AM)
$LogonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $CurrentUser
$LogonTrigger.Delay = 'PT30S'

$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RunOnlyIfNetworkAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 10) `
    -MultipleInstances IgnoreNew

$Description = '매일 오전 10시 및 오전 10시 이후 PC 로그온 시 153교회 유튜브 최신 영상(일반 3개+쇼츠 6개)을 수집하여 GitHub에 자동 반영합니다.'

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger @($DailyTrigger, $LogonTrigger) `
    -Settings $Settings `
    -Description $Description `
    -Force | Out-Null

$Registered = Get-ScheduledTask -TaskName $TaskName
Write-Host "[OK] 작업 스케줄러 등록 완료: $($Registered.TaskName)" -ForegroundColor Green
Write-Host " - 실행 파일: $BatchPath --scheduled"
Write-Host " - 트리거 1: 매일 오전 10:00"
Write-Host " - 트리거 2: 로그온 시 ($CurrentUser, 30초 지연 후 오전 10시 이후일 때만 실행)"
