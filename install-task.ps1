$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
$taskName = 'LXMusicSourceKeeper'
$runner = Join-Path $dir 'run-keeper.ps1'

$action = New-ScheduledTaskAction `
  -Execute 'powershell.exe' `
  -Argument ('-NoProfile -ExecutionPolicy Bypass -File "' + $runner + '"') `
  -WorkingDirectory $dir

$trigger = New-ScheduledTaskTrigger `
  -Once -At (Get-Date).AddMinutes(2) `
  -RepetitionInterval (New-TimeSpan -Hours 3) `
  -RepetitionDuration (New-TimeSpan -Days 3650)

$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "[OK] Scheduled task $taskName registered, runs every 3 hours."
Write-Host "Log file: $dir\keeper.log"
