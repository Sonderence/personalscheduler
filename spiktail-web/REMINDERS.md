# Event reminders

The initial release supports opt-in Web Push, in-app cards, and Premium/Pro email reminders. Free has one reminder time per event, Premium three, and Pro five. Each time can use Notification, Email, or both; Notification follows the account's device/in-app toggles. No public monthly email quota is introduced. Task reminders, emailed agenda digests, and Pro presets are later phases.

Existing events have no reminders until edited. Account defaults apply to new events only. Changing defaults does not rewrite existing events. The existing daily agenda banner is independent.

## Before enabling

1. Back up the Supabase database using your existing backup/export process.
2. Open a **new query** in Supabase SQL Editor. Paste the **contents**, not the filename, of `supabase/migrations/202611020001_event_reminders.sql` and run it once, after the existing migrations. It creates server-only tables/functions without changing existing calendar data. Do not replace or rerun older migrations.
3. Generate a VAPID key pair **locally**, from `spiktail-web`:

   ```powershell
   npm.cmd run reminders:keys
   ```

   Keep the private key in server environment settings only. Do not paste it into chat, commit it, or prefix it with `VITE_`. Keep the same pair across deployments; rotating it requires devices to register again.

4. Configure the web service and scheduled worker:

   ```dotenv
   REMINDERS_ENABLED=true
   VAPID_PUBLIC_KEY=<generated public key>
   VAPID_PRIVATE_KEY=<generated private key; server only>
   VAPID_SUBJECT=https://spiketailtasks.com
   ```

   The web service retains its current environment variables. The worker also needs `NODE_ENV=production`, `APP_ORIGIN=https://spiketailtasks.com`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, and `MAIL_FROM`. Reuse existing values through Render's private environment settings. Neither Supabase's service-role key nor Resend/VAPID private keys enter the frontend. The public VAPID key is returned by the authenticated settings endpoint.

## Render scheduled job

Create a separate **Cron Job** connected to the same repository and deployment branch:

| Field | Value |
| --- | --- |
| Root directory | `spiktail-web` |
| Build command | `npm ci --omit=dev` |
| Command | `npm run reminders:run` |
| Schedule | `* * * * *` (every minute; Render uses UTC) |
| Environment | Server variables listed above |

This is separate from the web service. Do not run the scheduler inside a browser tab or depend on a sleeping web server to schedule reminders. Render cron is paid compute; review its [current pricing and scheduling documentation](https://render.com/docs/cronjobs) before creating it. A minute schedule provides minute-level reminders, not second-level precision.

Apply the migration before enabling the web service and cron job. Deploy the web version with `REMINDERS_ENABLED` unset/false if infrastructure is not ready: existing calendar features continue working and notification settings state that reminders are not enabled. Enabling the flag requires the migration and VAPID configuration. Set the flag false and suspend the cron job to stop reminder delivery without deleting calendar data.

## Local checks

Start the usual API and Vite terminals. Set the reminder variables in the ignored server `.env`, restart the API, then run `npm.cmd run reminders:run` in a third terminal whenever testing a due reminder. The command runs one scan and exits; production's cron invokes it each minute. No real provider emails/push messages are sent by automated tests.

1. Sign in; visit Account settings → Notifications & reminders. All new delivery toggles default off.
2. Enable in-app reminders, save, and create an event a few minutes ahead with an at-start reminder. Confirm a quiet card appears after the worker scan and visible-tab poll (up to another 30 seconds). Open event navigates to that event's Day view. Dismiss does not change the event.
3. Enable on this device, accept browser permission, and send a test notification. Create a future event, close its tab, and verify device delivery. On iPhone/iPad install the Home Screen web app first. Permissions are per browser/device; denied permission must be changed through the browser's site settings. The preview at `/try` never registers push or sends email.
4. While previewing Premium/Pro, enable email and use Email or both on an event. Verify delivery in Resend and your verified account inbox. Security/recovery email remains independent of reminder preferences.
5. Edit, move, or delete the event before its reminder. Also test deleting one recurring occurrence and disconnecting/logging out of a device. Confirm cancelled work does not deliver. Changing your password revokes all device sessions.
6. Check Free/Premium/Pro previews for the 1/3/5 caps and disabled Free email controls. Background deliveries use the **actual account entitlement**, not a temporary owner preview; the owner remains Pro. For future real subscriptions, update the existing server/database `account_access` entitlement authority rather than trusting client tier values.

## Delivery and privacy behavior

- Reminder times store an explicit IANA time zone per event. Travel does not move an existing reminder's scheduled instant. Series follow wall-clock time in that zone. A repeated fall-back wall time uses its earlier occurrence; a nonexistent spring-forward wall time is skipped. The event editor displays the zone.
- Quiet hours use the settings time zone. Reminders due inside quiet hours are skipped, not postponed or replayed in a morning burst. Equal start/end disables the quiet interval. System Focus settings may independently silence notifications.
- A bounded five-minute catch-up window tolerates brief outages; at-start reminders expire one minute after the start. Older notifications are dropped. Network/browser/OS policies can delay or prevent delivery. This is not an exact alarm service.
- The worker expands at most a four-week lead window, preserves recurring exceptions, and rechecks current event data, account access, tier, and toggles before sending. Edits committed after a provider has accepted a message cannot retract that message.
- A database outbox has unique account/occurrence/time/channel/device keys. Leases prevent concurrent claims. Transient failures retry up to four attempts with backoff inside the freshness window. Resend idempotency keys protect email retries; stable notification tags replace repeated device alerts. End-to-end exactly-once delivery is not guaranteed by push networks.
- Initial abuse guardrails are 60 reminder emails/account/hour and 120 pushes/device/hour, independent of security email limits. Excess jobs fail rather than flooding recipients. Monitor counts before changing these operational limits or offering public paid quotas.
- Push subscriptions are encrypted by the Web Push protocol in transit and stored only in server-accessible database tables. They are bound to application sessions: logout, password change, session expiry, and account deletion invalidate them. Session checks never extend the 36-hour inactivity period. Account email can continue after logout when explicitly enabled.
- Device notification details are hidden by default. The notification service worker checks the signed-in device again before displaying a queued message; if it cannot verify the session, it fails closed. This also means a sleeping/unavailable web API can prevent display: use an always-available production web service for reliable push verification. The service worker never caches private account data.
- In-app claims are once per account, across open tabs/devices. Device notifications go to each registered device, as enabled. Only three cards are shown at once; they can be dismissed without interrupting work.
- Delivery rows expire after 30 days via worker cleanup. Account deletion cascades settings, devices, and delivery rows. Logs contain counts only, never titles, addresses, credentials, or endpoint URLs. Hosting/email/push providers retain their own operational logs under their policies.

## Operations and future native app

Each run emits aggregate queued, sent, cancelled, retried, and failed counts to Render logs. `queued` counts candidate upserts (including duplicates), not new unique jobs. Failed cron runs exit nonzero; enable Render failure notifications and inspect sustained failures/retries. Monitor cron duration, database growth, and provider volume before opening access broadly. The first implementation scans opted-in accounts in pages of 100; larger deployments should move schedule indexing/expansion to change-driven jobs before this scan approaches one minute.

The shared reminder representation and backend entitlement checks are platform-independent. A future native Apple client can use the same account defaults, event reminder times, time zones, and limits with APNs/local notification adapters. Native token storage, permission handling, offline scheduling, and suppression of duplicate local/remote notifications must be implemented and tested at that stage. No new task timing or task-duration features are introduced here.

Validation: `npm.cmd test`, `npm.cmd run test:browser`, `npm.cmd run lint`, and `npm.cmd run build`. Automated coverage includes real PostgreSQL migration/privilege checks, schedule/DST/recurrence tests, API authorization/tier validation, outbox retry/cancellation tests, and browser settings/editor/toast tests. Actual iOS/macOS/Windows delivery requires the device smoke checks above.
