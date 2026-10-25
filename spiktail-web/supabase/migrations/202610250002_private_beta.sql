-- Apply after the existing account/theme migrations. Add your own approved email
-- after applying this migration, before signing in. The initial list is empty.
begin;

create table public.beta_access_settings (
  id boolean primary key default true check (id),
  private_beta boolean not null default true
);
insert into public.beta_access_settings(id,private_beta) values(true,true);
create table public.approved_emails (
  email text primary key check (
    email = lower(trim(email)) and length(email) <= 254 and position('*' in email)=0
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  created_at timestamptz not null default now()
);
alter table public.beta_access_settings enable row level security;
alter table public.approved_emails enable row level security;
revoke all on public.beta_access_settings,public.approved_emails from public,anon,authenticated;
grant all on public.beta_access_settings,public.approved_emails to service_role;

create function public.normalize_approved_email() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.email := lower(trim(new.email));
  return new;
end; $$;
create trigger normalize_approved_email before insert or update of email on public.approved_emails
for each row execute function public.normalize_approved_email();

-- Missing settings fail closed; the browser never receives the email list.
create function public.private_beta_enabled() returns boolean
language sql security definer set search_path = '' as $$
  select coalesce((select private_beta from public.beta_access_settings where id=true),true);
$$;
create function public.email_access_allowed(p_email text) returns boolean
language sql security definer set search_path = '' as $$
  select not public.private_beta_enabled() or exists(
    select 1 from public.approved_emails where email=lower(trim(p_email))
  );
$$;
create function public.user_access_allowed(p_user uuid) returns boolean
language sql security definer set search_path = '' as $$
  select exists(select 1 from auth.users where id=p_user and public.email_access_allowed(email));
$$;

-- Enforce signup even if someone calls Supabase Auth directly. No dashboard hook
-- configuration is required. Email confirmation remains required by Auth.
create function public.require_beta_approval() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.email_access_allowed(new.email) then
    raise exception 'Spiketail is in private beta. An approved email address is required.';
  end if;
  return new;
end; $$;
create trigger require_beta_approval before insert on auth.users
for each row execute function public.require_beta_approval();

-- Removing/changing an approval revokes that account's sessions immediately.
-- Re-approving requires a fresh login. Account data is preserved.
create function public.revoke_beta_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.private_beta_enabled() then
    delete from public.app_sessions s using auth.users u
    where s.user_id=u.id and lower(trim(u.email))=old.email
      and not public.email_access_allowed(u.email);
  end if;
  return old;
end; $$;
create trigger revoke_beta_sessions after delete or update of email on public.approved_emails
for each row execute function public.revoke_beta_sessions();

create or replace function public.check_app_session(p_hash text,p_touch boolean default false)
returns setof public.app_sessions language plpgsql security definer set search_path = '' as $$
declare s public.app_sessions;
begin
  select * into s from public.app_sessions where token_hash=p_hash for update;
  if not found then return; end if;
  if not public.user_access_allowed(s.user_id) then
    delete from public.app_sessions where user_id=s.user_id;
    return;
  end if;
  if s.last_active <= now() - interval '36 hours' then
    delete from public.app_sessions where token_hash=p_hash;
    return;
  end if;
  if p_touch then
    update public.app_sessions set last_active=now() where token_hash=p_hash returning * into s;
  end if;
  return next s;
end; $$;

create or replace function public.establish_app_session(p_hash text,p_user uuid,p_version bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  select credential_version into v from public.profiles where id=p_user for update;
  if not found or v<>p_version then return false; end if;
  if not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null) then return false; end if;
  if not public.user_access_allowed(p_user) then return false; end if;
  insert into public.app_sessions(token_hash,user_id) values(p_hash,p_user);
  return true;
end; $$;

-- Existing accounts are preserved, but not automatically approved.
delete from public.app_sessions where not public.user_access_allowed(user_id);

revoke all on function public.normalize_approved_email(),public.private_beta_enabled(),
  public.email_access_allowed(text),public.user_access_allowed(uuid),
  public.require_beta_approval(),public.revoke_beta_sessions() from public,anon,authenticated;
grant execute on function public.private_beta_enabled(),public.email_access_allowed(text),
  public.user_access_allowed(uuid) to service_role;
commit;
