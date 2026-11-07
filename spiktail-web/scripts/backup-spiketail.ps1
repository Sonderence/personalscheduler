[CmdletBinding()]
param(
    [string]$BackupRoot = (Join-Path $env:USERPROFILE 'Spiketail-Backups\automated'),
    [switch]$ForceFull
)
$ErrorActionPreference = 'Stop'
$projectRef = 'plhegoyhfccgqrampfzy'
$root = [IO.Path]::GetFullPath($BackupRoot).TrimEnd('\')
if ($root -match '(?i)(^|\\)(OneDrive[^\\]*|\.git)(\\|$)' -or $root -eq [IO.Path]::GetPathRoot($root).TrimEnd('\')) {
    throw 'Choose a dedicated local backup folder outside OneDrive and Git.'
}
New-Item -ItemType Directory -Path $root -Force | Out-Null
if ((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Backup root must not be a link.' }
$lock = $null
$previousDirectory = Get-Location
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Write-JsonFile($Path, $Value) {
    [IO.File]::WriteAllText($Path, (ConvertTo-Json -InputObject $Value -Depth 30), $utf8)
}
function Invoke-Supabase([string[]]$CliArguments, [switch]$Query) {
    # Capture output privately. Never persist provider errors, which can contain data.
    $oldPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $captured = & $script:npxPath --yes supabase@3.0.0 @CliArguments --agent yes 2>&1
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $oldPreference }
    if ($code -ne 0) { throw 'Supabase operation failed. Check CLI login, connectivity and Docker. No backup files were expired.' }
    if ($Query) {
        $text = ($captured | ForEach-Object { $_.ToString() }) -join "`n"
        $jsonStart = $text.IndexOf('{')
        if ($jsonStart -lt 0) { throw 'Query result format was not recognized.' }
        $parsed = $text.Substring($jsonStart) | ConvertFrom-Json
        if ($null -eq $parsed.rows) { throw 'Query rows missing.' }
        return ,@($parsed.rows)
    }
}
function New-ManagedFolder([string]$Prefix) {
    $path = Join-Path $root ($Prefix + '-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ') + '-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $path | Out-Null
    Write-JsonFile (Join-Path $path 'managed.json') @{ project=$projectRef; createdAt=[DateTime]::UtcNow.ToString('o') }
    return $path
}
function Complete-Folder([string]$Path) {
    Get-ChildItem -LiteralPath $Path -File | Where-Object { $_.Name -notin @('checksums.csv','complete.json') } |
        Get-FileHash -Algorithm SHA256 | Select-Object @{Name='File';Expression={Split-Path $_.Path -Leaf}},Hash |
        Export-Csv -LiteralPath (Join-Path $Path 'checksums.csv') -NoTypeInformation
    Write-JsonFile (Join-Path $Path 'complete.json') @{project=$projectRef;completedAt=[DateTime]::UtcNow.ToString('o')}
}
try {
    $lock = [IO.File]::Open((Join-Path $root '.backup.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    Set-Location $root
    $script:npxPath = (Get-Command npx.cmd -ErrorAction Stop).Source
    & docker info --format '{{.ServerVersion}}' *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. No backup files were expired.' }

    # Kept separately from weekly snapshots, including deletions since the snapshot.
    $ledger = New-ManagedFolder 'ledger'
    $rows = Invoke-Supabase -Query -CliArguments @('db','query',"--remote=$projectRef",'--read-only','--output-format','json','select user_id, deleted_at from public.account_deletion_ledger order by deleted_at, user_id')
    Write-JsonFile (Join-Path $ledger 'deletions.json') @{project=$projectRef;exportedAt=[DateTime]::UtcNow.ToString('o');rows=@($rows)}
    Complete-Folder $ledger

    $completed = @(Get-ChildItem -LiteralPath $root -Directory -Filter 'snapshot-*' | Where-Object {
        $marker = Join-Path $_.FullName 'complete.json'
        if (Test-Path -LiteralPath $marker) {
            $meta = Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
            $meta.project -eq $projectRef -and [DateTimeOffset]::Parse($meta.completedAt) -gt [DateTimeOffset]::UtcNow.AddDays(-7)
        }
    })
    $didFull = $ForceFull -or $completed.Count -eq 0
    if ($didFull) {
        $snapshot = New-ManagedFolder 'snapshot'
        Invoke-Supabase -CliArguments @('db','dump',"--remote=$projectRef",'--yes','--role-only','--file',(Join-Path $snapshot 'roles.sql'))
        Invoke-Supabase -CliArguments @('db','dump',"--remote=$projectRef",'--yes','--file',(Join-Path $snapshot 'schema.sql'))
        Invoke-Supabase -CliArguments @('db','dump',"--remote=$projectRef",'--yes','--data-only','--use-copy','--exclude','storage.buckets_vectors','--exclude','storage.vector_indexes','--file',(Join-Path $snapshot 'data.sql'))
        foreach ($file in @('roles.sql','schema.sql','data.sql')) {
            if ((Get-Item -LiteralPath (Join-Path $snapshot $file)).Length -eq 0) { throw 'An export file is empty.' }
        }
        # The default CLI schema export omits custom triggers in managed schemas.
        $triggerRows = Invoke-Supabase -Query -CliArguments @('db','query',"--remote=$projectRef",'--read-only','--output-format','json',"select pg_get_triggerdef(t.oid) || ';' as definition from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace join pg_proc p on p.oid=t.tgfoid join pg_namespace f on f.oid=p.pronamespace where not t.tgisinternal and n.nspname in ('auth','storage') and f.nspname='public' order by n.nspname,c.relname,t.tgname")
        [IO.File]::WriteAllText((Join-Path $snapshot 'managed-schema-triggers.sql'), (($triggerRows | ForEach-Object { $_.definition }) -join "`n"), $utf8)
        Copy-Item -LiteralPath (Join-Path $ledger 'deletions.json') -Destination (Join-Path $snapshot 'deletions-at-backup.json')
        Complete-Folder $snapshot
    }

    # Delete only this script's recognized, marked directories inside the verified root.
    foreach ($directory in Get-ChildItem -LiteralPath $root -Directory) {
        if ($directory.Name -notmatch '^(snapshot|ledger)-\d{8}T\d{9}Z-[a-f0-9]{32}$') { continue }
        if ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing cleanup of a linked directory.' }
        $resolved = [IO.Path]::GetFullPath($directory.FullName)
        if (-not $resolved.StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Cleanup target outside backup root.' }
        $marker = Join-Path $resolved 'managed.json'
        if (-not (Test-Path -LiteralPath $marker)) { continue }
        $metadata = Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
        if ($metadata.project -eq $projectRef -and [DateTimeOffset]::Parse($metadata.createdAt) -lt [DateTimeOffset]::UtcNow.AddDays(-90)) {
            if (Get-ChildItem -LiteralPath $resolved -Recurse -Force | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) { throw 'Refusing cleanup containing links.' }
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
    Write-JsonFile (Join-Path $root 'status.json') @{success=$true;checkedAt=[DateTime]::UtcNow.ToString('o');fullBackup=[bool]$didFull;ledgerExport=$true}
    Write-Output 'Backup run succeeded. Deletion ledger saved; weekly snapshot is current.'
} catch {
    Write-Verbose $_.ScriptStackTrace
    Write-JsonFile (Join-Path $root 'status.json') @{success=$false;checkedAt=[DateTime]::UtcNow.ToString('o');message='Backup failed. Review Docker, Supabase login and connectivity; retry manually.'}
    throw 'Backup failed. No secrets or database output were written to the status file. Retry after checking Docker and Supabase login.'
} finally {
    Set-Location $previousDirectory
    if ($lock) { $lock.Dispose() }
}
