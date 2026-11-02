-- Run once in a NEW SQL Editor query after deploying the Edge Function and
-- adding the two named secrets in Supabase Vault. No private values go here.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $setup$
declare project_url text; cron_secret text;
begin
  if to_regclass('public.reminder_settings') is null then
    raise exception 'Apply 202611020001_event_reminders.sql first';
  end if;
  select decrypted_secret into project_url from vault.decrypted_secrets where name='spiketail_project_url';
  select decrypted_secret into cron_secret from vault.decrypted_secrets where name='spiketail_reminder_cron_secret';
  if project_url is null or project_url !~ '^https://[a-z0-9-]+\.supabase\.co$' then
    raise exception 'Add your https://PROJECT_REF.supabase.co URL as spiketail_project_url in Vault (no trailing slash)';
  end if;
  if cron_secret is null or length(cron_secret)<32 then
    raise exception 'Add the matching REMINDER_CRON_SECRET as spiketail_reminder_cron_secret in Vault';
  end if;
  -- The same job name updates an existing schedule instead of creating duplicates.
  perform cron.schedule('spiketail-event-reminders','* * * * *',$job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='spiketail_project_url') || '/functions/v1/spiketail-reminders',
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='spiketail_reminder_cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
end;
$setup$;

-- Stop later, without deleting any events or preferences:
-- select cron.unschedule('spiketail-event-reminders');
