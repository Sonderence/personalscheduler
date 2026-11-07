$ErrorActionPreference = 'Stop'
$keyRoot = Join-Path $env:USERPROFILE 'Spiketail-Backup-Keys'
New-Item -ItemType Directory -Path $keyRoot -Force | Out-Null
if ((Get-Item -LiteralPath $keyRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Key folder must not be a link.' }
if (Test-Path -LiteralPath (Join-Path $keyRoot 'identity.txt')) { throw 'A recovery key already exists. Do not overwrite it.' }
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $keyRoot /inheritance:r /grant:r "*${sid}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Could not restrict key-folder permissions.' }
# Ubuntu's signed package repository supplies age; the private key is never printed.
$commands = 'set -eu; apt-get update -qq >/dev/null; apt-get install -y age >/dev/null 2>&1; umask 077; age-keygen -o /keys/identity.txt 2>/dev/null; age-keygen -y /keys/identity.txt > /keys/recipient.txt; printf spiketail-fixture-only > /keys/fixture.txt; age -R /keys/recipient.txt -o /keys/fixture.age /keys/fixture.txt; age -d -i /keys/identity.txt -o /keys/fixture-restored.txt /keys/fixture.age; cmp /keys/fixture.txt /keys/fixture-restored.txt; rm /keys/fixture.txt /keys/fixture.age /keys/fixture-restored.txt'
& docker run --rm --mount "type=bind,source=$keyRoot,target=/keys" ubuntu:24.04 sh -c $commands
if ($LASTEXITCODE -ne 0) { throw 'Key creation or recovery test failed. Inspect the key folder before retrying; do not overwrite an existing key.' }
Write-Output 'Recovery key created and fixture encryption/decryption verified.'
Write-Output 'Save identity.txt in a secure password manager or separate encrypted offline destination. Never put it in GitHub or chat.'
Write-Output 'The public recipient for the GitHub variable is:'
Get-Content -LiteralPath (Join-Path $keyRoot 'recipient.txt')
