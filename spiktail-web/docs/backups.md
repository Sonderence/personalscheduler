# Local backup routine

This computer-dependent routine is a secondary copy. The [hosted encrypted backup workflow](hosted-backups.md) is the intended primary routine once configured, merged and verified. Until then, hosted backups are not active.

The Windows scripts use the existing Supabase CLI login for the current Windows user. They never store keys or passwords in the repository. Treat the exports as private account data. Windows device encryption must remain enabled. This is local recovery protection, not an off-device or disaster-recovery service.

## Install

From the application folder run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/install-backup-schedule.ps1`. This invocation changes no global execution policy. Docker must already be running and `npx.cmd` must be available. If the CLI session expires, sign in again interactively with `npx.cmd --yes supabase@3.0.0 login`, then rerun the backup. Do not add credentials to a scheduled command.

The installer restricts `%USERPROFILE%\Spiketail-Backups\automated` to the current user and Windows SYSTEM, copies the runner there and performs a first full backup before registering the task. It does not change the original manual backup folder. Only the dedicated default automation folder is supported by the installer.

Windows Task Scheduler task **Spiketail private database backups** runs daily at 9 AM local time using the signed-in user's session, without saving a Windows password. It retries failures twice at 30-minute intervals, limits execution to one hour and avoids overlapping runs. The computer must be on, the user signed in, Docker running and network available. Missed runs can run later when conditions permit. There is no guarantee of daily coverage when the machine is unavailable. No failure emails are configured.

## Files and expiry

Each successful run independently saves the deletion ledger as `ledger-*/deletions.json`. A full snapshot is created when none has completed in the previous seven days, or when `-ForceFull` is supplied. Each snapshot contains roles, schema, data excluding the two managed vector-storage tables, a custom public-function trigger supplement for Auth/Storage schemas, a ledger copy and SHA-256 checksums. A complete marker is written last. Exports are separate database operations, not a single atomic snapshot; avoid database changes during pre-migration captures.

After successful capture, only recognized directories bearing this project's management marker and older than 90 days are deleted. Cleanup rejects links and paths outside the dedicated root and does not delete unrelated manual copies. Failed runs preserve older copies. Expiry depends on successful runs, so prolonged failures can exceed 90 days and need manual review. Partial exports also require review. Checksums detect file changes but do not establish restorability.

Review `status.json` weekly and after migrations. It stores only success, time and operational flags, with no customer data or provider error bodies. In Task Scheduler check Last Run Time and Last Run Result. A successful manual run does not establish that the unattended task can access the CLI login. Test the task once from Task Scheduler and verify its result before relying on it.

Run an extra snapshot before migrations:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$env:USERPROFILE\Spiketail-Backups\automated\backup-spiketail.ps1" -ForceFull
```

## Restore limits

Test restore periodically in a disconnected local database or isolated project. Disable jobs, authentication and outbound mail before loading data. Restore roles, schema and data as rehearsed; review and reapply missing custom managed-schema triggers from the supplement. Check important record counts, content, constraints and actual app behavior. The default CLI schema dump omits managed-schema customizations, which is why the supplement is included.

Use the newest independent deletion-ledger export, including post-snapshot deletions, to remove deleted accounts before restoring public access. Daily ledger snapshots leave a possible gap of up to one day under normal operation, longer when runs are missed. Do not expose a restore until that gap is reconciled. Original manual exports, test Docker volumes, copies and downloaded attachments are outside this script's expiry scope and need their own cleanup.

Storage file contents, Edge Function secrets, Vault encryption-root recovery, provider settings and support email are not recovered by these scripts. Document their recovery separately. Do not treat the local disk as an independent backup against computer loss or theft. A protected second destination is an outstanding recovery improvement.

## Verification

`powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/backup-powershell.test.ps1` exercises weekly/full selection, independent ledger capture, checksums, failure preservation and constrained expiry using fake CLI responses and fixture files. It does not connect to production or register a task.

Provider procedure: [Supabase backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).
