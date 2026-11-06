begin;

-- Existing accounts start with a fresh clock when this migration is applied.
alter table public.profiles add column last_account_activity timestamptz not null default now(),
  add column suspended_at timestamptz, add column retention_hold boolean not null default false;
alter table public.account_state add column task_time_zone text;
create index profiles_retention_activity on public.profiles(last_account_activity) where suspended_at is null;

create table public.retention_notices (
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_at timestamptz not null,
  stage smallint not null check (stage between 1 and 4),
  provider_id text,
  delivered_at timestamptz,
  next_attempt timestamptz not null default now(),
  primary key(user_id,activity_at,stage)
);
create table public.account_deletion_ledger (
  user_id uuid primary key,
  deleted_at timestamptz not null default now()
);
alter table public.retention_notices enable row level security;
alter table public.account_deletion_ledger enable row level security;
revoke all on public.retention_notices,public.account_deletion_ledger from public,anon,authenticated,service_role;
grant select,update on public.retention_notices to service_role;

create function public.record_account_deletion() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.profiles where id=old.id) then
    insert into public.account_deletion_ledger(user_id) values(old.id)
      on conflict(user_id) do update set deleted_at=now();
  end if;
  return old;
end; $$;
create trigger record_spiketail_deletion before delete on auth.users
  for each row execute function public.record_account_deletion();

create or replace function public.user_access_allowed(p_user uuid) returns boolean
language sql security definer set search_path='' as $$
  select exists(select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=p_user and p.suspended_at is null and public.email_access_allowed(u.email));
$$;

create function public.record_account_activity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set last_account_activity=greatest(last_account_activity,new.last_active)
    where id=new.user_id and suspended_at is null;
  delete from public.retention_notices where user_id=new.user_id;
  return new;
end; $$;
create trigger record_spiketail_activity after insert or update of last_active on public.app_sessions
  for each row execute function public.record_account_activity();

-- Match establish_app_session's profile-before-session lock order for activity.
create or replace function public.check_app_session(p_hash text,p_touch boolean default false)
returns setof public.app_sessions language plpgsql security definer set search_path='' as $$
declare s public.app_sessions;
begin
  if p_touch then
    perform 1 from public.profiles where id=(select user_id from public.app_sessions where token_hash=p_hash) for update;
  end if;
  select * into s from public.app_sessions where token_hash=p_hash for update;
  if not found then return; end if;
  if not public.user_access_allowed(s.user_id) or s.last_active <= now()-interval '36 hours' then
    delete from public.app_sessions where token_hash=p_hash;
    return;
  end if;
  if p_touch then
    update public.app_sessions set last_active=now() where token_hash=p_hash returning * into s;
  end if;
  return next s;
end; $$;

create function public.retention_report() returns jsonb
language sql security definer set search_path='' set timezone='UTC' as $$
  select jsonb_build_object(
    'warningEligible',count(*) filter(where u.email_confirmed_at is not null and p.suspended_at is null and p.last_account_activity+interval '5 months'<=now()),
    'suspended',count(*) filter(where p.suspended_at is not null),
    'suspendedPastDeadline',count(*) filter(where p.suspended_at+interval '30 days'<=now()),
    'unconfirmedOlderThan30Days',count(*) filter(where u.email_confirmed_at is null and u.created_at+interval '30 days'<=now()),
    'held',count(*) filter(where p.retention_hold),
    'failedNotices',(select count(*) from public.retention_notices where next_attempt='infinity' and delivered_at is null))
  from public.profiles p join auth.users u on u.id=p.id
  where not exists(select 1 from public.admin_owner a where a.user_id=p.id);
$$;

create function public.retention_tick(p_purge boolean default false) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare candidate uuid; suspended integer:=0; purged integer:=0;
begin
  for candidate in
    select p.id from public.profiles p join auth.users u on u.id=p.id
    where u.email_confirmed_at is not null and p.suspended_at is null and not p.retention_hold
      and p.last_account_activity+interval '6 months'<=now()
      and not exists(select 1 from public.admin_owner a where a.user_id=p.id)
      and 3=(select count(*) from public.retention_notices n where n.user_id=p.id
        and n.activity_at=p.last_account_activity and n.stage<=3 and n.delivered_at<=now()-interval '1 day')
    order by p.last_account_activity limit 25 for update of p skip locked
  loop
    update public.profiles set suspended_at=now() where id=candidate;
    delete from public.app_sessions where user_id=candidate;
    suspended:=suspended+1;
  end loop;

  if p_purge then
    for candidate in
      select p.id from public.profiles p join auth.users u on u.id=p.id
      where not p.retention_hold and not exists(select 1 from public.admin_owner a where a.user_id=p.id)
        and ((u.email_confirmed_at is null and u.created_at+interval '30 days'<=now())
          or (p.suspended_at+interval '30 days'<=now() and exists(select 1 from public.retention_notices n
            where n.user_id=p.id and n.activity_at=p.last_account_activity and n.stage=4
              and n.delivered_at+interval '30 days'<=now())))
      order by p.last_account_activity limit 25 for update of u,p skip locked
    loop
      delete from auth.users where id=candidate;
      purged:=purged+1;
    end loop;
  end if;
  return jsonb_build_object('suspended',suspended,'purged',purged);
end; $$;

create function public.claim_retention_notices() returns table (
  user_id uuid, activity_at timestamptz, stage smallint, provider_id text,
  email text, suspension_at timestamptz, recovery_until timestamptz
) language sql security definer set search_path='' set timezone='UTC' as $$
  with due as (
    select p.id,p.last_account_activity,p.suspended_at,u.email,s.stage::smallint as stage
    from public.profiles p join auth.users u on u.id=p.id
    cross join lateral (values (1,p.last_account_activity+interval '5 months'),
      (2,p.last_account_activity+interval '6 months'-interval '7 days'),
      (3,p.last_account_activity+interval '6 months'-interval '1 day'),(4,p.suspended_at)) s(stage,due_at)
    left join public.retention_notices n on n.user_id=p.id and n.activity_at=p.last_account_activity and n.stage=s.stage
    where u.email_confirmed_at is not null and u.email is not null and not p.retention_hold
      and not exists(select 1 from public.admin_owner a where a.user_id=p.id)
      and s.due_at<=now() and ((s.stage=4)=(p.suspended_at is not null))
      and (s.stage in (1,4) or exists(select 1 from public.retention_notices previous
        where previous.user_id=p.id and previous.activity_at=p.last_account_activity and previous.stage=s.stage-1
          and previous.delivered_at<=now()-interval '1 day'))
      and n.delivered_at is null and coalesce(n.next_attempt<=now(),true)
    order by s.due_at,p.id limit 5 for update of p skip locked
  ), claimed as (
    insert into public.retention_notices as n(user_id,activity_at,stage,next_attempt)
    select id,last_account_activity,stage,now()+interval '15 minutes' from due
    on conflict on constraint retention_notices_pkey do update set next_attempt=excluded.next_attempt
    where n.delivered_at is null and n.next_attempt<=now()
    returning n.user_id,n.activity_at,n.stage,n.provider_id
  )
  select c.user_id,c.activity_at,c.stage,c.provider_id,d.email::text,
    d.last_account_activity+interval '6 months',d.suspended_at+interval '30 days'
  from claimed c join due d on d.id=c.user_id and d.stage=c.stage;
$$;

create function public.restore_suspended_account(p_user uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set suspended_at=null,last_account_activity=now(),retention_hold=false
    where id=p_user and suspended_at is not null;
  if not found then return false; end if;
  delete from public.retention_notices where user_id=p_user;
  return true;
end; $$;

create function public.retention_housekeeping() returns void
language plpgsql security definer set search_path='' set timezone='UTC' as $$
begin
  delete from public.app_sessions where last_active<=now()-interval '36 hours';
  delete from public.rate_buckets where expires_at<=now();
  delete from public.daily_briefs where day<current_date-90;
  perform public.cleanup_reminders();
  -- Retain deletion IDs for the longest allowed restore window. Keep an
  -- independent protected copy of this ledger for disaster recovery.
  delete from public.account_deletion_ledger where deleted_at<now()-interval '90 days';

  with pruned as (
    select s.user_id,s.revision,s.data->'tasks' as old_tasks,
      coalesce((select jsonb_agg(t.item order by t.position)
        from jsonb_array_elements(s.data->'tasks') with ordinality t(item,position)
        where case when t.item->>'global'='true' then
          t.item->>'completedAt' is null or (t.item->>'completedAt')::numeric > extract(epoch from now()-interval '24 hours')*1000
        else z.name is null or t.item->>'repeat'<>'none'
          or t.item->>'date'>=((now() at time zone z.name)::date-2)::text
          or t.item->'done'->>(t.item->>'date')='true' end),'[]'::jsonb) as tasks
    from public.account_state s left join pg_timezone_names z on z.name=s.task_time_zone
  )
  update public.account_state s set data=jsonb_set(s.data,'{tasks}',p.tasks),revision=s.revision+1
    from pruned p where p.user_id=s.user_id and p.revision=s.revision and p.tasks<>p.old_tasks;
end; $$;

revoke all on function public.record_account_deletion(),public.record_account_activity(),
  public.retention_report(),public.retention_tick(boolean),public.claim_retention_notices(),
  public.restore_suspended_account(uuid),public.retention_housekeeping() from public,anon,authenticated,service_role;
grant execute on function public.retention_report(),public.retention_tick(boolean),public.claim_retention_notices() to service_role;
commit;
