[CmdletBinding()]
param([string]$BackupRoot = (Join-Path $env:USERPROFILE 'Spiketail-Backups\automated'))
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($BackupRoot).TrimEnd('\')
$expected = [IO.Path]::GetFullPath((Join-Path $env:USERPROFILE 'Spiketail-Backups\automated')).TrimEnd('\')
if ($root -ne $expected) { throw 'This installer uses only the dedicated Spiketail-Backups\automated folder.' }
New-Item -ItemType Directory -Path $root -Force | Out-Null
if ((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Backup folder must not be a link.' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$sid = $identity.User.Value
# Restrict the new automation folder; original manual backups are not modified.
& icacls.exe $root /inheritance:r /grant:r "*${sid}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict backup-folder permissions.' }
$runner = Join-Path $root 'backup-spiketail.ps1'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'backup-spiketail.ps1') -Destination $runner -Force

# Never register a schedule until a real first run has succeeded.
& $runner -BackupRoot $root -ForceFull
$status = Get-Content -LiteralPath (Join-Path $root 'status.json') -Raw | ConvertFrom-Json
if (-not $status.success) { throw 'First backup did not succeed; schedule not installed.' }

$taskName = 'Spiketail private database backups'
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$argument = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $runner + '" -BackupRoot "' + $root + '"'
if ($existing -and $existing.Actions.Arguments -ne $argument) { throw 'A different task uses this name; no existing task was replaced.' }
$action = New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'powershell.exe') -Argument $argument
if (-not (Test-Path -LiteralPath $action.Execute)) {
    $action = New-ScheduledTaskAction -Execute (Join-Path $PSHOME 'pwsh.exe') -Argument $argument
}
$trigger = New-ScheduledTaskTrigger -Daily -At '9:00AM'
$principal = New-ScheduledTaskPrincipal -UserId $identity.Name -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1) -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Daily deletion-ledger export; full database export at least every seven days. Requires this user signed in, Docker running, and Supabase CLI login. Managed copies expire after 90 days following successful runs.' -Force | Out-Null
Write-Output 'Installed: daily at 9 AM local time while you are signed in. Keep Docker running. Review status.json weekly and after database changes.'
