-- Application tables are server-only. Never expose the service_role key to Vite.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  credential_version bigint not null default 0,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$')
);
create table public.account_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  revision bigint not null default 0,
  data jsonb not null default '{"events":[],"tasks":[],"history":[],"theme":"Grass"}'::jsonb,
  check (jsonb_typeof(data->'events') = 'array' and jsonb_typeof(data->'tasks') = 'array'
    and jsonb_typeof(data->'history') = 'array' and data->>'theme' in ('Grass','Fire','Earth','Water','Thunder'))
);
create table public.app_sessions (
  token_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_active timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.app_sessions(user_id);
create table public.rate_buckets (
  bucket text primary key, hits integer not null, expires_at timestamptz not null
);
alter table public.profiles enable row level security;
alter table public.account_state enable row level security;
alter table public.app_sessions enable row level security;
alter table public.rate_buckets enable row level security;
revoke all on public.profiles, public.account_state, public.app_sessions, public.rate_buckets from anon, authenticated;
grant all on public.profiles, public.account_state, public.app_sessions, public.rate_buckets to service_role;

create function public.initialize_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, name, username) values
    (new.id, trim(new.raw_user_meta_data->>'name'), lower(new.raw_user_meta_data->>'username'));
  insert into public.account_state(user_id) values(new.id);
  return new;
end; $$;
create trigger initialize_account after insert on auth.users for each row execute function public.initialize_account();

create function public.keep_email() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.email is distinct from old.email then raise exception 'Email changes are disabled'; end if;
  return new;
end; $$;
create trigger keep_email before update of email on auth.users for each row execute function public.keep_email();

-- A locked row makes expiry and activity updates atomic; polling never touches activity.
create function public.check_app_session(p_hash text, p_touch boolean default false)
returns setof public.app_sessions language plpgsql security definer set search_path = '' as $$
declare s public.app_sessions;
begin
  select * into s from public.app_sessions where token_hash = p_hash for update;
  if not found then return; end if;
  if s.last_active <= now() - interval '36 hours' then
    delete from public.app_sessions where token_hash = p_hash;
    return;
  end if;
  if p_touch then
    update public.app_sessions set last_active = now() where token_hash = p_hash returning * into s;
  end if;
  return next s;
end; $$;

create function public.take_rate(p_bucket text, p_limit integer, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.rate_buckets(bucket,hits,expires_at) values(p_bucket,1,now()+make_interval(secs=>p_seconds))
  on conflict(bucket) do update set
    hits = case when public.rate_buckets.expires_at <= now() then 1 else public.rate_buckets.hits+1 end,
    expires_at = case when public.rate_buckets.expires_at <= now() then now()+make_interval(secs=>p_seconds) else public.rate_buckets.expires_at end
  returning hits into n;
  return n <= p_limit;
end; $$;
revoke all on function public.initialize_account(), public.keep_email(), public.check_app_session(text, boolean), public.take_rate(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_app_session(text, boolean), public.take_rate(text, integer, integer) to service_role;

create function public.lookup_username_email(p_email text) returns table(username text)
language sql security definer set search_path = '' as $$
  select p.username from public.profiles p join auth.users u on u.id=p.id
  where lower(u.email)=lower(p_email) and u.email_confirmed_at is not null;
$$;
revoke all on function public.lookup_username_email(text) from public, anon, authenticated;
grant execute on function public.lookup_username_email(text) to service_role;

-- Even password changes through the native Auth API revoke application sessions.
create function public.revoke_password_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.profiles set credential_version=credential_version+1 where id=new.id;
    delete from public.app_sessions where user_id=new.id;
  end if;
  return new;
end; $$;
create trigger revoke_password_sessions after update of encrypted_password on auth.users
for each row execute function public.revoke_password_sessions();
revoke all on function public.revoke_password_sessions() from public, anon, authenticated;

create function public.login_identity(p_identifier text)
returns table(id uuid,email text,credential_version bigint)
language sql security definer set search_path = '' as $$
  select p.id,u.email,p.credential_version from public.profiles p join auth.users u on u.id=p.id
  where (position('@' in p_identifier)>0 and lower(u.email)=lower(p_identifier))
    or (position('@' in p_identifier)=0 and p.username=lower(p_identifier));
$$;
-- Locking the profile makes login racing a password reset safe in either order.
create function public.establish_app_session(p_hash text,p_user uuid,p_version bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select credential_version into v from public.profiles where id=p_user for update;
  if not found or v<>p_version then return false; end if;
  if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then return false; end if;
  insert into public.app_sessions(token_hash,user_id) values(p_hash,p_user);
  return true;
end; $$;
revoke all on function public.login_identity(text), public.establish_app_session(text,uuid,bigint) from public, anon, authenticated;
grant execute on function public.login_identity(text), public.establish_app_session(text,uuid,bigint) to service_role;
