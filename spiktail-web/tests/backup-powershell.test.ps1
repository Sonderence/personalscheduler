$ErrorActionPreference = 'Stop'
$testRoot = Join-Path ([IO.Path]::GetTempPath()) ('bt' + [Guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Path $testRoot | Out-Null
$fakeCli = Join-Path $testRoot 'fake-cli.ps1'
@'
param([Parameter(ValueFromRemainingArguments=$true)][string[]]$Arguments)
$global:LASTEXITCODE=0
if ($env:SPIKETAIL_BACKUP_TEST_FAIL -eq 'yes') { $global:LASTEXITCODE=1; return }
if ($Arguments -contains 'query') { Write-Output '{"rows":[]}'; return }
$index=[Array]::IndexOf($Arguments,'--file')
if ($index -lt 0) { throw 'Missing export destination' }
[IO.File]::WriteAllText($Arguments[$index+1],'-- fixture export only')
'@ | Set-Content -LiteralPath $fakeCli
function Get-Command {
    param([string]$Name)
    if ($Name -eq 'npx.cmd') { return [pscustomobject]@{Source=$fakeCli} }
    Microsoft.PowerShell.Core\Get-Command -Name $Name
}
function docker { $global:LASTEXITCODE=0; 'test-engine' }
$root = Join-Path $testRoot 'backups'
$runner = Join-Path $PSScriptRoot '..\scripts\backup-spiketail.ps1'
function Assert-True($Condition, $Message) { if (-not $Condition) { throw $Message } }
& $runner -BackupRoot $root -ForceFull
$snapshots = @(Get-ChildItem -LiteralPath $root -Directory -Filter 'snapshot-*')
Assert-True ($snapshots.Count -eq 1) 'Expected first snapshot'
Assert-True (Test-Path (Join-Path $snapshots[0].FullName 'managed-schema-triggers.sql')) 'Missing trigger supplement'
Assert-True (Test-Path (Join-Path $snapshots[0].FullName 'checksums.csv')) 'Missing checksums'
& $runner -BackupRoot $root
Assert-True (@(Get-ChildItem $root -Directory -Filter 'snapshot-*').Count -eq 1) 'Unnecessary second weekly backup'
Assert-True (@(Get-ChildItem $root -Directory -Filter 'ledger-*').Count -eq 2) 'Ledger must be independent each run'
$old = Join-Path $root ('snapshot-20000101T000000000Z-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $old | Out-Null
@{project='plhegoyhfccgqrampfzy';createdAt='2000-01-01T00:00:00Z'} | ConvertTo-Json | Set-Content (Join-Path $old 'managed.json')
$unmanaged = Join-Path $root 'keep-manual-backup'
New-Item -ItemType Directory -Path $unmanaged | Out-Null
$env:SPIKETAIL_BACKUP_TEST_FAIL='yes'
$failed=$false
try { & $runner -BackupRoot $root } catch { $failed=$true }
Remove-Item Env:\SPIKETAIL_BACKUP_TEST_FAIL
Assert-True $failed 'Expected failure to stop backup'
Assert-True (Test-Path $old) 'Failed backup must not expire old copies'
& $runner -BackupRoot $root
Assert-True (-not (Test-Path $old)) 'Successful backup must expire marked old copy'
Assert-True (Test-Path $unmanaged) 'Manual copies must never be removed'
Write-Output 'PASS: weekly snapshot, daily ledger, checksums, failure handling and scoped expiry.'
# Retain small fixture-only test files in the temporary directory for inspection.
