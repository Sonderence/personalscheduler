-- Apply after the private-beta migration. Ownership is assigned separately by
-- the project administrator using a verified Auth user UUID, never by signup.
begin;
create table public.admin_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references public.profiles(id) on delete restrict
);
alter table public.admin_owner enable row level security;
revoke all on public.admin_owner from public,anon,authenticated,service_role;
alter table public.app_sessions add column preview_tier text default null
  check (preview_tier is null or preview_tier in ('free','premium','pro'));

create function public.assign_admin_owner(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=p_user and u.email_confirmed_at is not null) then
    raise exception 'Select an existing confirmed account';
  end if;
  insert into public.admin_owner(singleton,user_id) values(true,p_user)
    on conflict(singleton) do nothing;
  if not exists(select 1 from public.admin_owner where user_id=p_user) then
    raise exception 'An owner is already assigned. Ownership cannot be replaced through this function.';
  end if;
end; $$;
-- Only the project administrator may bootstrap ownership in the SQL editor.
revoke all on function public.assign_admin_owner(uuid) from public,anon,authenticated,service_role;

create function public.account_access(p_user uuid,p_preview text default null) returns jsonb
language sql security definer set search_path = '' as $$
  select case when exists(select 1 from public.admin_owner where user_id=p_user)
  then jsonb_build_object('role','admin','tier','pro','effectiveTier',
    case when p_preview in ('free','premium','pro') then p_preview else 'pro' end,
    'previewTier',case when p_preview in ('free','premium','pro') then p_preview else null end)
  else jsonb_build_object('role','member','tier','free','effectiveTier','free','previewTier',null) end;
$$;
revoke all on function public.account_access(uuid,text) from public,anon,authenticated;
grant execute on function public.account_access(uuid,text) to service_role;

-- Owner approval is a recovery fallback, not a grant based on a supplied email.
-- The role itself is always resolved from the verified user's immutable UUID.
create or replace function public.email_access_allowed(p_email text) returns boolean
language sql security definer set search_path = '' as $$
  select not public.private_beta_enabled()
    or exists(select 1 from public.approved_emails where email=lower(trim(p_email)))
    or exists(select 1 from auth.users u join public.admin_owner a on a.user_id=u.id
      where lower(u.email)=lower(trim(p_email)));
$$;

alter table public.account_state drop constraint account_state_data_check;
alter table public.account_state add constraint account_state_data_check check (
  jsonb_typeof(data->'events')='array' and jsonb_typeof(data->'tasks')='array'
  and jsonb_typeof(data->'history')='array'
  and data->>'theme' in ('Grass','Spiketail','Fire','Earth','Forest','Air','Metal','Ice','Water','Thunder',
    'Fairy','Unicorn','Dragon','Phoenix','Golem','Goblin','Siren','Basilisk','Griffin')
);
commit;
