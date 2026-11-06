-- Apply the retention migration and deploy the updated Edge Function first.
-- The mail worker defaults to report mode. Keep purge disabled during rollout.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $setup$
begin
  if to_regprocedure('public.retention_housekeeping()') is null then
    raise exception 'Apply 202611060001_retention.sql first';
  end if;
  if not exists(select 1 from vault.decrypted_secrets where name='spiketail_project_url'
    and decrypted_secret ~ '^https://[a-z0-9-]+\.supabase\.co$')
    or not exists(select 1 from vault.decrypted_secrets where name='spiketail_reminder_cron_secret'
    and length(decrypted_secret)>=32) then
    raise exception 'Configure the existing project URL and reminder cron secret in Vault';
  end if;
  perform cron.schedule('spiketail-retention-housekeeping','23 * * * *','select public.retention_housekeeping()');
  perform cron.schedule('spiketail-retention-notices','13 * * * *',$job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='spiketail_project_url') || '/functions/v1/spiketail-reminders/retention',
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='spiketail_reminder_cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
end;
$setup$;
