# Owner admin and tier previews

The Free tier is the existing beta experience. Premium adds nine Fantasy themes and the visual theme picker; Pro adds up to nine custom themes and a favorites pool for randomization. Premium and Pro also support personalized event palettes and faster scheduled theme changes. These are owner-only test experiences, not public subscriptions. There is no billing, checkout, user promotion, or paid upgrade API. Every other account, including newly approved beta testers, remains Free.

## Apply before deploying this version

1. Back up your Supabase project as usual.
2. In a **new SQL editor query**, run the complete contents of `supabase/migrations/202610270001_admin_tiers.sql`, from `begin;` through `commit;`. Apply it after all three existing migrations. Do not rerun old migrations or paste a filename as SQL.
3. Find your own existing account UUID in **Supabase → Authentication → Users**. Check that the email belongs to your account and is confirmed. No private key is needed.
4. Run this separate query, replacing the placeholder with **your actual Auth user ID**:

```sql
select public.assign_admin_owner('YOUR-EXISTING-AUTH-USER-UUID'::uuid);
```

This assigns exactly one permanent owner. It is safe to repeat for the same UUID; it rejects a different owner, an unconfirmed account, or an unknown account. Ownership is never inferred from a supplied username, email, signup metadata, or a browser setting. The operator must perform this step in the SQL editor; the application server and ordinary users cannot assign or replace the owner.

If you need to identify the UUID by email, inspect it privately in a separate query:

```sql
select u.id, u.email, p.username, u.email_confirmed_at
from auth.users u join public.profiles p on p.id=u.id
where lower(u.email)=lower('your-own-email@example.com');
```

5. Deploy the updated build/server together. No environment-variable change is needed. The server checks that the new access function exists at startup; it fails closed if the migration is missing.
6. Sign in again. Open **Profile → Admin controls**, or visit `/admin` while signed in. Other accounts cannot open the controls or call their API.

## Using previews

- Your actual role is always Admin and your actual tier is always Pro.
- Free, Premium, and Pro preview buttons change only the current server-side app session. They do not promote/demote accounts or alter another device's preview.
- **Return to Pro** clears the override. A fresh login also creates a session with no override and returns to Pro. Preview throttling is separate from login limits; resetting to Pro is exempt from the dedicated preview throttle.
- The calendar has a permanent admin/preview banner with a link back to Admin controls, including in a Free preview. The profile menu also retains that link.
- A saved Fantasy theme is displayed as Spiketail during Free preview, without automatically overwriting the stored preference. Returning to Premium/Pro restores it. If you deliberately choose an Elements theme during Free preview, that becomes the new saved preference.
- Theme preference still syncs across devices. Preview mode does not. A device with a Free preview may therefore display a fallback for a theme selected on another eligible session.
- Other beta accounts keep the nine-theme dropdown. Owner Premium/Pro experiences use the 18-theme modal: Elements and Fantasy, with a Premium tag on Fantasy.

See [Account and theme settings](THEME_SETTINGS.md) for the additional migration and settings behavior.

## Recovery and owner protections

Admin permissions are checked on the server independently of the preview tier. No app endpoint can change ownership or a user's actual tier. Owner account deletion is blocked in the app and by a database foreign key, preventing accidental loss of the sole admin. This is an owner safety lock; it is not a promise that the project administrator cannot intentionally change the database.

The owner remains eligible for beta access even if their email is removed from `approved_emails` or the beta settings row is removed. Passwords, email confirmation, origin checks, inactivity expiry, and session validation still apply. These protections do not recover a lost Supabase project, a lost recovery email, or forgotten credentials without normal account recovery.

If the UI is unavailable, the Supabase project administrator can clear all owner previews directly:

```sql
update public.app_sessions set preview_tier=null
where user_id=(select user_id from public.admin_owner where singleton=true);
```

Then refresh or sign in again. To verify the owner privately:

```sql
select a.user_id, p.username from public.admin_owner a
join public.profiles p on p.id=a.user_id;
```

An intentional ownership transfer or deletion requires project-administrator action in the SQL editor, an independently verified replacement account, and a backup. Do not delete owner records as a troubleshooting step or expose a service-role key to the browser. There is intentionally no in-app transfer/demotion button.

## Theme catalog

Elements: Spiketail, Fire, Earth, Forest, Air, Metal, Ice, Water, Thunder.

Fantasy: Fairy, Unicorn, Dragon, Phoenix, Golem, Goblin, Siren, Basilisk, Griffin. Griffin is the golden-yellow creature theme. Dragon uses a vertical gradient rising from ember at the bottom to purple at the top; Siren pairs teal-blue with coral. New events default to their theme's named accent color. Existing event colors remain valid when switching tiers.

CSS tokens live in `src/account.css`. Regenerate card-preview tokens with `node scripts/theme-palettes.mjs` after changing a palette. Contrast tests require the preview tokens to match CSS and check all eighteen palettes plus Dragon gradient endpoints. These checks target WCAG AA text/control contrast and do not constitute a complete ADA or accessibility certification. The public overview and README continue to advertise the available nine-theme Free experience while Fantasy remains owner-only testing.

## Validation

Tests cover real PostgreSQL privileges and owner assignment, forged metadata, owner deletion protection, beta-access recovery, per-session previews and fresh-login reset; API authorization and theme-save gating; all eighteen palette contrasts; and browser theme selection, keyboard operation, reload persistence, mobile layout, Free fallback, and admin access during previews. Screenshot tests use a fictional owner and sample calendar, never a live account. Live owner assignment is a separate operator step and is not performed by these tests.
