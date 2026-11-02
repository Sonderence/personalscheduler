begin;
-- All reminder data is server-only. Browser requests go through the authenticated
-- Express API; no anon/authenticated policies expose schedules or push endpoints.
create table public.reminder_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  settings jsonb not null check(jsonb_typeof(settings)='object'),
  updated_at timestamptz not null default now()
);
create table public.push_devices (
  id text primary key check(length(id)=64),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_hash text not null references public.app_sessions(token_hash) on delete cascade,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.push_devices(user_id);
create table public.reminder_deliveries (
  id text primary key check(length(id)=64),
  user_id uuid not null references public.profiles(id) on delete cascade,
  channel text not null check(channel in ('inApp','device','email')),
  payload jsonb not null,
  due_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','sending','sent','cancelled','failed')),
  attempts integer not null default 0,
  lease uuid,
  available_at timestamptz not null default now(),
  delivered_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);
create index reminder_pending on public.reminder_deliveries(available_at,due_at) where status in ('pending','sending');
create index on public.reminder_deliveries(user_id,channel,due_at);
alter table public.reminder_settings enable row level security;
alter table public.push_devices enable row level security;
alter table public.reminder_deliveries enable row level security;
revoke all on public.reminder_settings,public.push_devices,public.reminder_deliveries from public,anon,authenticated;
grant all on public.reminder_settings,public.push_devices,public.reminder_deliveries to service_role;

create function public.reminder_accounts(p_after uuid default null) returns table(user_id uuid,data jsonb,settings jsonb,email text,tier text)
language sql security definer set search_path='' as $$
  select s.user_id,a.data,s.settings,u.email::text,public.account_access(s.user_id,null)->>'tier'
  from public.reminder_settings s join public.account_state a on a.user_id=s.user_id
  join auth.users u on u.id=s.user_id
  where (p_after is null or s.user_id>p_after) and u.email_confirmed_at is not null
    and public.user_access_allowed(s.user_id)
    and (s.settings->>'inApp'='true' or s.settings->>'device'='true' or s.settings->>'email'='true')
  order by s.user_id limit 100;
$$;
create function public.claim_reminder_deliveries(p_lease uuid,p_limit integer default 50) returns setof public.reminder_deliveries
language sql security definer set search_path='' as $$
  update public.reminder_deliveries d set status='sending',lease=p_lease,attempts=attempts+1,available_at=now()+interval '2 minutes'
  where id in (select id from public.reminder_deliveries
    where channel<>'inApp' and status in ('pending','sending') and available_at<=now()
      and due_at<=now() and due_at>=now()-interval '5 minutes' and attempts<4
    order by due_at for update skip locked limit least(greatest(p_limit,1),100)) returning d.*;
$$;
create function public.claim_in_app_reminders(p_user uuid) returns setof public.reminder_deliveries
language sql security definer set search_path='' as $$
  update public.reminder_deliveries d set status='sent',delivered_at=now()
  where id in (select id from public.reminder_deliveries where user_id=p_user and channel='inApp'
    and status='pending' and due_at<=now() and due_at>=now()-interval '5 minutes'
    order by due_at for update skip locked limit 3) returning d.*;
$$;
create function public.cleanup_reminders() returns void
language sql security definer set search_path='' as $$
  delete from public.push_devices d where not exists(select 1 from public.app_sessions s where s.token_hash=d.session_hash and s.user_id=d.user_id and s.last_active>now()-interval '36 hours');
  update public.reminder_deliveries set status='failed',lease=null where status in ('pending','sending') and (due_at<now()-interval '5 minutes' or attempts>=4 and available_at<=now());
  delete from public.reminder_deliveries where created_at<now()-interval '30 days';
$$;
revoke all on function public.reminder_accounts(uuid),public.claim_reminder_deliveries(uuid,integer),public.claim_in_app_reminders(uuid),public.cleanup_reminders() from public,anon,authenticated;
grant execute on function public.reminder_accounts(uuid),public.claim_reminder_deliveries(uuid,integer),public.claim_in_app_reminders(uuid),public.cleanup_reminders() to service_role;
commit;
