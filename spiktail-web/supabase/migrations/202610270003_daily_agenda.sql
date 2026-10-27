begin;
create table public.daily_briefs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  status text not null default 'shown' check(status in ('shown','reviewed','dismissed')),
  primary key(user_id,day)
);
alter table public.daily_briefs enable row level security;
revoke all on public.daily_briefs from public,anon,authenticated;
grant select,insert,update,delete on public.daily_briefs to service_role;

-- The unique key arbitrates simultaneous devices without changing calendar revisions.
create function public.claim_daily_brief(p_user uuid,p_day date) returns boolean
language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  delete from public.daily_briefs where user_id=p_user and day<p_day-90;
  insert into public.daily_briefs(user_id,day) values(p_user,p_day) on conflict do nothing;
  get diagnostics inserted=row_count;
  return inserted=1;
end; $$;
revoke all on function public.claim_daily_brief(uuid,date) from public,anon,authenticated;
grant execute on function public.claim_daily_brief(uuid,date) to service_role;

create function public.daily_brief_metrics() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  delete from public.daily_briefs where day<current_date-90;
  with eligible as (
    select coalesce((s.data#>>'{preferences,agenda,bannerEnabled}')::boolean,true) enabled
    from public.profiles p join public.account_state s on s.user_id=p.id
    where public.account_access(p.id,null)->>'effectiveTier' in ('premium','pro')
  )
  select jsonb_build_object(
    'eligibleAccounts',(select count(*) from eligible),
    'enabledAccounts',(select count(*) from eligible where enabled),
    'disabledAccounts',(select count(*) from eligible where not enabled),
    'shownDays',(select count(*) from public.daily_briefs where day>=current_date-29),
    'reviewedDays',(select count(*) from public.daily_briefs where day>=current_date-29 and status='reviewed'),
    'dismissedDays',(select count(*) from public.daily_briefs where day>=current_date-29 and status='dismissed')
  ) into result;
  return result;
end; $$;
revoke all on function public.daily_brief_metrics() from public,anon,authenticated;
grant execute on function public.daily_brief_metrics() to service_role;
commit;
