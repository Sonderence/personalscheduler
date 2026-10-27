# Spiketail account sync setup

The source from `spiketailzip_10_24_26.zip` is the baseline. Calendar layout, day/week/month views, event editing, recurring tasks, midnight cleanup, and 24-hour global-task cleanup remain. Completion history now survives cleanup. Spiketail (formerly Grass) remains the default theme.

This version requires a Node server beside the React app. A static-only deployment cannot securely run this version. Supabase supplies identity, email confirmation/recovery, and PostgreSQL storage. The server supplies opaque cookie sessions, username login/recovery, validation, and account-scoped sync. No Supabase key or session token is shipped to the browser.

## 1. Configure the existing Supabase project

Apply `supabase/migrations/202610240001_private_accounts.sql` through the Supabase SQL editor or your normal migration pipeline. Back up any existing project first; this migration creates new tables/functions and auth triggers. It does not remove existing app data. Existing Auth users need an administrator to create their `profiles` and `account_state` rows with a valid, unique lowercase username before they can use this app; newly created users are initialized automatically.

Enable email/password signup and **Confirm email**. Set the minimum password length to **8**. Spiketail enforces 8–128 characters, a number, and a non-whitespace special character on signup, password changes, reset, and login on the server. Leave Supabase's additional character-class setting unset to match this policy: the hosted presets may additionally require uppercase/lowercase characters. Keep the anonymous/publishable key server-only in this design. Enable leaked-password protection if your plan supports it. Password hashing is handled by Supabase Auth.

Configure custom SMTP with a verified sender. The built-in testing mail service is not sufficient for general production signup. Set the Auth Site URL to the application HTTPS origin. Use a short OTP lifetime (for example 10 minutes), retain Auth verification and email rate limits, refresh-token rotation, and enable password-change notification emails.

Replace **Confirm signup** email content with `supabase/templates/confirmation.html` and **Reset password** with `supabase/templates/recovery.html`. These use `{{ .Token }}` rather than links. Users enter the emailed code in the app; codes are verified by Supabase and cannot be reused. Keep the configured OTP length between 6 and 10 digits. Password reset returns the user to login and revokes every application session. No recovery token is accepted from a URL.

References: [email templates](https://supabase.com/docs/guides/auth/auth-email-templates), [password security](https://supabase.com/docs/guides/auth/password-security), [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).

After the initial migration, apply `supabase/migrations/202610250001_expanded_themes.sql` in the same SQL editor. Existing installations only need this new migration; do not rerun the initial migration. It adds Forest, Air, Metal, and Ice, renames saved Grass preferences to Spiketail, and preserves all events, tasks, and completion history. Restart the Node server and refresh the browser after applying it.

Then apply `supabase/migrations/202610250002_private_beta.sql` as a new SQL query and add your own email to `public.approved_emails` before restarting the server. This version defaults to private beta with an empty approved list; existing users are not automatically approved. See [private-beta instructions](docs/PRIVATE_BETA.md) for exact add/remove queries, rollout order, and opening registration later. The list lives in Supabase, not frontend code or environment variables; no additional Auth-hook setup is needed.

## 2. Set server environment variables

For owner admin controls and Fantasy theme testing, also apply `supabase/migrations/202610270001_admin_tiers.sql` and assign your confirmed account UUID before deploying this version. Follow [Owner admin and tier previews](docs/ADMIN_TIERS.md). This requires no new environment variable. Other beta accounts remain Free.

For account settings, custom themes and theme scheduling, also apply `supabase/migrations/202610270002_theme_preferences.sql` before deployment. See [Theme settings](docs/THEME_SETTINGS.md). No new environment variables are needed.

For the paid Day view agenda and quiet reminder, also apply `supabase/migrations/202610270003_daily_agenda.sql` before deployment. See [Daily agenda rollout](docs/DAILY_AGENDA.md). No new environment variables are required.

Copy `.env.example` to `.env` locally. Put the real values in the hosting provider's secret/environment settings for deployment. Do not paste private keys into chat, commit `.env`, or prefix any secret with `VITE_`.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Existing project's URL |
| `SUPABASE_ANON_KEY` | Publishable/anon key used only by the server's Auth client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only service-role/secret key for privileged database operations |
| `APP_ORIGIN` | Exact browser origin: `http://localhost:5173` locally; HTTPS origin in production |
| `RATE_LIMIT_SECRET` | At least 32 cryptographically random characters, stable across server instances |
| `RESEND_API_KEY` | Server-only email API key for username-recovery email |
| `MAIL_FROM` | Sender on your verified Resend domain |
| `PORT` | Server port, default 3001 |
| `TRUST_PROXY_HOPS` | Optional fixed number of trusted reverse proxy hops; otherwise leave unset |

Username recovery uses Resend's email API; signup/reset emails use Supabase SMTP (which can also use Resend). The response to a recovery request never reveals whether an account exists. For timing consistency a recovery email is sent even for unknown addresses, without disclosing account data. Delivery failure is shown as a generic service error. Name and username never enter an email HTML template unescaped; recovery sends plain text and usernames are restricted to ASCII letters, numbers, and underscore.

## 3. Run locally or deploy

Use Node 22 or later. From `spiktail-web`:

```sh
npm ci
npm run server
```

In another terminal:

```sh
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to the server. For production:

```sh
npm ci
npm run build
```

Set `NODE_ENV=production`, an HTTPS `APP_ORIGIN`, and all server environment variables before `npm start`. The Node server serves both `dist` and `/api` from the same origin. Terminate HTTPS at a trusted reverse proxy; block direct public access to the upstream Node port. Configure `TRUST_PROXY_HOPS` only for your actual fixed topology so clients cannot spoof rate-limit IPs. Never cache `/api` responses or strip `Set-Cookie`. Do not expose the Vite development server publicly. The process fails startup if required settings are absent or production uses HTTP.

## Session and data behavior

The public product overview is served at `/about` without account access. Its build, metadata, and screenshot workflow are documented in [Product overview](docs/PRODUCT_OVERVIEW.md). It uses the same hosting service and needs no new settings. Account access remains gated by the approved-email list.

- Cookies contain 256-bit random session handles, are HttpOnly and SameSite=Strict, and in production use Secure plus the `__Host-` prefix. Only SHA-256 hashes are stored in PostgreSQL. Browser-session cookies may also disappear when a browser closes.
- Every private request checks the server session. A locked database function rejects sessions at 36 hours since last recorded activity. Background polling does not extend them. Trusted browser interactions report activity at most once per 30 seconds; recorded inactivity has that granularity. Expiry does not depend on a browser timer or a paid Supabase inactivity setting.
- Password changes require the current password; reset requires the emailed one-time recovery code. Every application session is revoked on any Auth password mutation, including native Auth API changes. Explicit logout revokes the current device's session immediately.
- No email-change API exists, and an Auth database trigger rejects changes to the email column. Username is fixed after signup. Account name can be changed in the profile menu.
- RLS is enabled and all application-table privileges are revoked from `anon` and `authenticated`. The server uses its privileged key and always takes the account ID from the verified session. Browser-supplied account IDs are ignored. Native Supabase access tokens cannot read the application tables or invoke privileged functions.
- Every JSON write must have the exact configured Origin. SameSite cookies, origin checks, JSON-only writes, no CORS, no-store responses, CSP, HSTS in production, and other Helmet headers protect the boundary. Calendar text is rendered through React without raw HTML.
- Distributed database rate buckets limit all API traffic to 600 requests/minute/IP. Auth is capped at 30 attempts/15 minutes/IP and 10 attempts/15 minutes/identifier, with tighter recovery/resend/reset limits. Do not disable native Supabase Auth limits. Rate-limit storage failures deny requests.
- Calendar saves use revision comparisons. Other devices refresh every 10 seconds and on focus when no edits are pending. A stale write returns a conflict. The user can download the unsaved copy, then explicitly use cloud data or replace it with their local version. This is whole-calendar conflict resolution; it does not merge concurrent edits automatically.
- Failed saves remain in memory with retry/download actions and a tab-close warning. No account calendar or credentials are written to localStorage. Closing the browser or logging out before saving loses in-memory edits, so download unsaved changes first. This is not an offline-first app.
- Import is explicit after login. It adds browser events/tasks and reconstructable completion history; matching account IDs win, and the current account theme stays. The original `spiketail` browser key is retained. Data already removed by the old app cannot be reconstructed. Old daily completions have no timestamp, so their imported `at` value is estimated as noon UTC on the stored completion date. Browser data is origin-specific: import must run at the old origin or the user must first transfer that data.
- Per-account limits are 5,000 events, 5,000 active tasks, 20,000 history entries, and a 4 MB request limit. Input errors retain the unsaved copy. History records completions as an audit of actions; unchecking/deleting a task does not remove a past completion action.

Schedule these SQL maintenance statements daily with Supabase Cron or your normal database maintenance job:

```sql
delete from public.rate_buckets where expires_at < now() - interval '1 day';
delete from public.app_sessions where last_active <= now() - interval '36 hours';
```

Maintenance is for storage only; server expiry and rate limits do not depend on it. Retain Supabase backups and review Auth/provider audit logs. Request bodies, cookies, passwords, codes, and private keys must not be logged by your hosting proxy or monitoring service.

## Verification

Calendar refinements: Day View initially scrolls to 7 a.m., with earlier hours still available.
New events default to the next half-hour, allowing the prior half-hour for exactly three minutes after it,
and end one hour later. Overnight events use an `endNextDay` flag and appear on both dates.
Each theme supplies a named event-color default; older saved colors remain supported.
The confirmed “Don’t Import” choice saves `importDismissed` on the account, preserving browser data.
These JSON fields require the updated Node server but no additional database migration.

Event repetition uses Google Calendar-style presets (daily, weekly, monthly by weekday, annually,
and weekdays) plus custom intervals of 1–99 days/weeks/months/years. Weekly rules support multiple
weekdays; monthly rules support a date or an nth/last weekday. Endings are Never, an inclusive date,
or 1–730 scheduled occurrences. Nonexistent dates such as February 30 are skipped, and local wall-clock
times stay unchanged through daylight-saving changes, consistent with the app's device-local time model.
Never-ending rules expand only the visible window instead of storing an unbounded list.

Editing/deleting a repeated event asks whether to affect this event, this and following events, or
all events. Single occurrences use exceptions keyed to their original scheduled date, including
reschedules into other calendar windows. Following-event changes split the series and preserve the
remaining occurrence count. Changing the series date or repeat schedule clears affected individual
overrides/cancellations, with a warning in the scope prompt; changing other fields preserves unrelated
overrides. Repeat-rule changes apply to following/all events, rather than one occurrence. Recurrence
and exceptions are validated server-side and synchronize with the account. Restart the Node server
after updating; no additional SQL migration is needed. This adds repeat settings, not Google account integration.

```sh
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:browser
```

The unit/API tests cover validation, import preservation, account scope, CSRF, cookie settings, inactivity boundaries, rate-limit failure, recovery, logout, and stale writes. Database tests execute the migration in real embedded PostgreSQL (PGlite) with a minimal Auth schema and exercise grants, triggers, unique usernames, session expiry/revocation, rate buckets, and revision updates. Contrast tests check all nine palettes against WCAG AA text ratios and 3:1 control borders. Browser tests use a mocked API for signup/code entry, import, completion/history, theme save, event creation, view controls, failed saves, conflict resolution, and logout.

Before exposing a live deployment, run signup/code delivery, username/email login, resend, username recovery, password reset/change and two-device sync against the configured Supabase project and real mail provider. Confirm expired/replayed OTP rejection, account isolation with two real users, and secure cookie flags over HTTPS. Automated local tests do not claim to verify live SMTP, Supabase project settings, or hosting configuration.
