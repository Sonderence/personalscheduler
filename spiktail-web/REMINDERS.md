# Event and task reminders — free hosting setup

This version uses **Supabase Cron + one Edge Function**, not a paid Render scheduled job. Keep your existing Render, Supabase, and Resend services on their Free plans. No upgrade, paid cron service, or always-on Render instance is required.

If you stopped after adding the VAPID variables in Render: **keep those keys and keep `REMINDERS_ENABLED=false` there for now.** You do not need to regenerate keys or rerun the reminder migration if it already succeeded. Continue with step 5 below once this revised PR is merged and Render has deployed it.

## Free-plan limits

- Supabase currently includes 500,000 Edge Function invocations/month on Free. A once-per-minute job uses about 43,200–44,640/month, plus device-verification requests. These share your project's allowance. See [Supabase pricing](https://supabase.com/pricing).
- Resend Free currently includes 100 emails/day and 3,000/month, shared with verification/recovery emails and other apps using the same Resend account. This implementation additionally caps **reminder email attempts across the whole Spiketail project** at **50/day and 1,000/month**, using UTC boundaries. When that budget is exhausted, additional email reminders are skipped; device and in-app channels continue. Failed attempts/retries can consume the budget. This leaves headroom but cannot reserve provider capacity used by other apps. See [Resend pricing](https://resend.com/pricing).
- The app never changes a provider plan, enables pay-as-you-go, or creates paid services. Keep the provider accounts on Free and do not enable paid add-ons. This is a target of $0 additional infrastructure cost within free allowances, not a promise of unlimited usage or uninterrupted delivery. Your existing domain renewal is separate.
- Free Supabase projects can pause after inactivity, and free plans have resource limits. Review the Supabase usage dashboard and function logs as access grows. No SMS is used.

## Setup, in order

### Reminder control updates

New accounts start with the master reminder switch and all delivery channels off. Existing explicit settings are preserved, including legacy channel opt-ins. Task reminders are optional and off on every task until selected in its Add/Edit dialog. A daily task uses its scheduled date and chosen local time; repeating daily/weekly tasks remind on incomplete, non-skipped occurrences. A global task uses a specific reminder date and time. Each task has one reminder; email and Both remain Premium/Pro features. Completing, deleting, moving or rescheduling a task is revalidated before delivery. Quiet hours, DST behavior, five-minute freshness, account isolation, deduplication, and the existing free delivery budgets apply to tasks too. No overdue nagging or automatic carryover reminders are added.

For this update, deploy the current Edge Function bundle as well as Render. No SQL migration, new secret, or new service is needed.

The account's Event reminders switch pauses all three event delivery channels immediately when saved, while keeping channel choices and event reminder timings. The daily agenda banner is a separate setting. Older accounts keep their existing behavior until the switch is turned off. No new SQL migration is required; deploy the updated `spiketail-reminders` Edge Function as well as the web server so background email and device delivery honor the switch.

Time-zone dropdowns initially use the device's time zone. Saved choices remain selected across sign-ins and devices. The account time zone controls quiet hours; each event has its own time zone, initially taken from the device creating it. Selecting another zone anchors that event's reminder time to that zone.

### 1. Prepare the database

Back up your project first. In a **new Supabase SQL Editor query**, paste the contents of `supabase/migrations/202611020001_event_reminders.sql` and run it once after the existing migrations. Paste SQL contents, not the path. If it already succeeded, do not rerun it. This revision does not require a replacement table migration.

### 2. Generate notification keys if you have not already

From PowerShell:

```powershell
cd "C:\Users\pwrig\OneDrive\Documents\ChatGPT\Code\repository\spiktail-web"
npm.cmd run reminders:keys
```

Keep the same key pair across Render and Supabase. Private keys stay in server/Edge Function secret settings, never frontend code, GitHub, or chat.

### 3. Merge the revised feature and let Render deploy

Review PR #14 and its checks. Keep reminders disabled while deploying this revision. The normal web service still handles account settings and in-app display; it no longer needs to be awake to schedule reminders or verify background push.

### 4. Keep your existing Render variables

In Render → Spiketail web service → Environment:

| Key | Value |
| --- | --- |
| `REMINDERS_ENABLED` | `false` until step 8 |
| `VAPID_PUBLIC_KEY` | Your existing generated public key |
| `VAPID_PRIVATE_KEY` | Your existing generated private key |
| `VAPID_SUBJECT` | `https://spiketailtasks.com` |

Retain your existing Supabase, Resend, origin, and authentication variables. **Do not create a Render Cron Job, Background Worker, or paid instance.** Adding environment values alone does not create any of those services.

### 5. Add secrets in Supabase Edge Functions

Open your Supabase project → **Edge Functions → Secrets**. Add these values privately there:

| Secret | Value |
| --- | --- |
| `APP_ORIGIN` | `https://spiketailtasks.com` (no trailing slash) |
| `RESEND_API_KEY` | Same existing value used in Render |
| `MAIL_FROM` | Same existing verified sender used in Render |
| `VAPID_PUBLIC_KEY` | Same public key as Render |
| `VAPID_PRIVATE_KEY` | Same private key as Render |
| `VAPID_SUBJECT` | `https://spiketailtasks.com` |
| `REMINDERS_ENABLED` | `false` for now |
| `REMINDER_CRON_SECRET` | A new random secret generated below |

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` automatically inside hosted functions; do not put these in browser code or rename reserved Supabase variables.

Generate the **separate cron secret** locally:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy that output into `REMINDER_CRON_SECRET` in Supabase Secrets. It is not the VAPID private key. Keep it private; you will copy the same cron secret into Vault in step 7. Do not paste it into a chat, command argument, or committed file.

### 6. Deploy the function from your local project

Open PowerShell in the app directory. These commands use the Supabase CLI and its API bundler; **Docker is not required**:

```powershell
cd "C:\Users\pwrig\OneDrive\Documents\ChatGPT\Code\repository\spiktail-web"
npm.cmd run reminders:bundle
npx.cmd --yes supabase@3.0.0 login
npx.cmd --yes supabase@3.0.0 functions deploy spiketail-reminders --remote=YOUR_PROJECT_REF --use-api
```

Replace `YOUR_PROJECT_REF` with the identifier between `https://` and `.supabase.co` in your project's Supabase URL. The CLI login opens its own secure authentication flow; do not share its access token here. If this checkout predates the revised PR, update it first using your normal Git workflow.

The committed `supabase/config.toml` sets `verify_jwt=false` **only for this function** because it authenticates custom scoped credentials itself: a strong cron secret or a signed five-minute device ticket. Do not remove those code-level checks, and do not disable JWT verification for unrelated functions.

### 7. Configure the scheduler in Supabase

In your Supabase project, open **Vault** (under its integrations/database area) and add two secrets through the dashboard:

| Vault secret name | Value |
| --- | --- |
| `spiketail_project_url` | Your `https://YOUR_PROJECT_REF.supabase.co` URL, without a trailing slash |
| `spiketail_reminder_cron_secret` | Exactly the same value as Edge Functions' `REMINDER_CRON_SECRET` |

Then open `supabase/setup/schedule-reminders.sql` locally:

```powershell
notepad ".\supabase\setup\schedule-reminders.sql"
```

Paste its contents into a **new SQL Editor query** and run it. It enables the needed extensions and creates the `spiketail-event-reminders` job every minute. The SQL contains only Vault secret names, not your private values. Rerunning this setup updates the same named job instead of creating duplicates.

Open Supabase → **Cron** to see the job and its execution history. Open Edge Functions → **spiketail-reminders → Logs** to see worker results. A successful Cron HTTP submission alone does not prove the function returned HTTP 200; check the function's status/logs too. Supabase's [scheduling documentation](https://supabase.com/docs/guides/functions/schedule-functions) describes the underlying Cron/Vault/HTTP integration.

### 8. Enable and test

1. In **Supabase Edge Functions Secrets**, change `REMINDERS_ENABLED` to `true`.
2. In **Render Environment**, change `REMINDERS_ENABLED` to `true`, then save and deploy. The name must be uppercase. Both switches are required; neither upgrades a service.
3. Sign in → Account settings → Notifications & reminders. Enable the desired channels and save. All channels initially default off.
4. Enable on this device, grant permission, and send a test notification. On iPhone/iPad first install Spiketail as a Home Screen web app.
5. Create an event a few minutes ahead with an at-start reminder. Wait for a scheduled run and, for in-app cards, up to another 30 seconds for a visible-tab poll. Verify device delivery with the tab closed, then eligible email delivery in Resend. Explicitly choose Email or Both on the event to send email.
6. Test editing/deleting events, recurring exceptions, logout, and a second device. Logout, password changes, access revocation, and the 36-hour inactivity deadline invalidate device tickets. Actual device/Resend smoke checks are still required after deployment; automated tests do not contact providers.

## Pause safely

- Set `REMINDERS_ENABLED=false` in **both** Supabase Edge Function Secrets and Render. Redeploy Render.
- To stop scheduled invocations entirely, run this in SQL Editor:

  ```sql
  select cron.unschedule('spiketail-event-reminders');
  ```

No event data or preferences are deleted. To resume, rerun the schedule setup and enable both switches. Rotating the cron secret requires updating it in both Edge Function Secrets and Vault. Keep your VAPID pair unchanged unless intentionally re-registering devices.

## Behavior and implementation

Free supports one reminder time/event; Premium three; Pro five. Each time uses Notification, Email, or Both. Notification follows device/in-app toggles; email also requires a paid Spiketail entitlement and email opt-in. Provider Free plans and Spiketail subscription tiers are separate concepts. Existing events do not acquire reminders automatically. Defaults apply to new events only; existing saved reminders remain editable. The existing daily agenda banner remains independent. Task reminders, emailed agenda digests, and Pro presets remain later phases.

Reminder times store an IANA time zone and survive travel. Recurring events use wall-clock time in that zone: fall-back repeats choose the earlier instant, and nonexistent spring-forward times are skipped. Quiet hours skip reminders instead of postponing them. Delivery is minute-level and best-effort; network/OS/Focus settings can prevent it. Jobs older than five minutes are dropped; at-start alerts expire one minute after the event starts.

The server-only outbox retains stable per-account/occurrence/time/channel/device keys, short leases, revalidation of current event/access/tier data, and up to four retry attempts within the freshness window. Resend retries use idempotency keys. Web Push uses stable notification tags. End-to-end exactly-once delivery is not guaranteed. Device registration is bound to a session, and logout clears existing alerts in that browser. The worker uses actual entitlements, not a temporary owner tier preview.

Background verification uses a signed ticket valid for at most five minutes and bound to the device's current session. Supabase checks session expiry/revocation, account access, quiet hours, and privacy before the service worker displays it. This request sends no Render cookies, service-role credentials, or VAPID private key and grants no access to calendar data. No request to the sleeping Render service is needed. If verification is unavailable, display fails closed. Notification details are hidden by default. The service worker never caches private account data.

A 45-second worker budget and a shared invocation throttle limit overlapping runs. Free Edge Functions also have CPU/memory limits; this version targets a small private group. Growing calendars/account counts should be measured before increasing usage. Logs contain aggregate counts or generic failure markers, never addresses, event titles, tokens, or keys. Delivery rows expire after 30 days via scheduled cleanup. Account deletion cascades settings, devices, and deliveries; provider backups/logs retain their separate policies.

## Development checks

The same tested server/shared source is packaged into `supabase/functions/_shared/reminder-core.js`. Run `npm.cmd run reminders:bundle` after changing it; CI checks that the committed bundle matches. Do not hand-edit the bundle. No secrets are read by the build.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run reminders:bundle -- --check
npm.cmd run test:browser
npx.cmd --yes deno test --allow-env=ECE_KEYLOG,DEBUG,FORCE_COLOR,NO_COLOR --config supabase/functions/spiketail-reminders/deno.json supabase/functions/spiketail-reminders/runtime_test.ts
```

Deno tests exercise the actual deployed bundle, scoped authentication, and Web Push encryption/signing without sending notifications. The optional `npm.cmd run reminders:run` command remains for a manual local scan, not a paid hosting requirement; use it only if the Supabase schedule is paused to avoid competing workers. Future native clients can reuse the reminder model, entitlements, and schedules through a native delivery adapter.
