# Private beta: approved email list

Spiketail can run on a live domain while only approved people use accounts. The login page and policy pages remain public. This does not hide the whole website behind a gate; use a separately configured perimeter such as Cloudflare Access if you also want that.

## Activate before deployment

1. Apply the existing account and theme migrations if not already applied.
2. Open `supabase/migrations/202610250002_private_beta.sql`, copy its **contents**, and run them as a **new query** in the Supabase SQL editor. Do not replace or append to an old migration query, and do not paste the filename as SQL. Back up the project first.
3. Add your own exact signup email using the separate query below. **The initial approved list is empty.** The migration preserves accounts and calendars but revokes unapproved sessions, including yours until you add your email. No existing account receives automatic approval.
4. Restart the Node server with `npm.cmd run server` locally (or redeploy/restart the hosted service). Refresh the app and sign in with your existing account. The updated server requires the migration and will refuse startup if access configuration is unavailable.

## Add yourself or invite someone

In a **new SQL editor query**, replace the example address with the person's actual email:

```sql
insert into public.approved_emails(email)
values ('your-email@example.com')
on conflict (email) do nothing;
```

For multiple people:

```sql
insert into public.approved_emails(email)
values ('your-email@example.com'), ('friend@example.com')
on conflict (email) do nothing;
```

Addresses normalize to lowercase and trim outside spaces. Matching uses the whole email: no domain-wide approvals, wildcards, Gmail dot removal, or plus-address merging. Use the exact address the person will sign up with. Share your deployed URL with them; they create their own username/password and confirm their email normally. Adding an approval does **not** create an account or send an invitation email. Keep Supabase email signup and email confirmation enabled. No new environment variables, keys, or Auth-hook dashboard settings are required.

Only the project administrator/server can manage this list. The app never returns it to the browser. You can also inspect the `approved_emails` table through Supabase's Table Editor as the project administrator.

## View or remove approvals

```sql
select email, created_at from public.approved_emails order by email;
```

```sql
delete from public.approved_emails
where email = lower(trim('friend@example.com'));
```

Changes take effect without restarting the server. Removing someone revokes all of their app sessions; future private requests and sign-ins are denied. Their account and calendar data are retained. Adding them back requires a fresh login. Data already viewed, copied, or downloaded cannot be recalled from their devices. Never truncate or bulk-replace the list while inviting one person.

## Open registration later

When you explicitly decide to launch publicly:

```sql
update public.beta_access_settings
set private_beta = false
where id = true;
```

This permits any eligible email to use the normal signup/login flow. Existing accounts stay intact. To close access again:

```sql
update public.beta_access_settings
set private_beta = true
where id = true;
```

When closing again, private requests check approval and revoke unapproved sessions. If the settings row is accidentally removed, access defaults back to private beta. The list never grants access on database errors. The private-beta notice reflects the setting when account screens load.

## Enforcement and verification

The server checks approval before signup, confirmation, resend, and recovery/reset email flows. Login checks the actual user ID after validating credentials, including username login. Every private API request checks approval, so a previously issued cookie cannot bypass a later removal. Approval does not replace passwords or email confirmation. Rate limits, origin checks, account isolation, and session expiry still apply.

A database trigger also rejects unapproved inserts into Supabase Auth, covering direct Auth signup attempts. Direct Supabase tokens cannot access application tables. Approval removal revokes sessions through a database trigger, and the session creation/check functions independently enforce the list. Managed backup/log retention remains separate; approved addresses remain until you remove them, including after account deletion.

Automated tests use local PostgreSQL and mocked Auth/browser providers, not your live account. Before inviting people, verify with an approved and unapproved test email on the deployed app: signup, username/email login, removal while signed in, and re-approval. Confirm the database trigger is installed and email confirmation still works. No live Supabase project is changed by this code update.
