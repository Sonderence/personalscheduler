-- LOCAL DISCONNECTED DOCKER DATABASE ONLY. Never run in the live SQL Editor.
-- All changes roll back. Delivery timestamps below are simulations, not emails.
begin;
do $rehearsal$
declare
  member uuid:=gen_random_uuid();
  address text;
  username text;
  existing_users bigint;
  snapshot jsonb;
  result jsonb;
  claimed record;
  stage_number integer;
begin
  -- Global lifecycle functions must have no real-account candidates in this copy.
  if exists(select 1 from auth.users u where not exists(
    select 1 from public.admin_owner a where a.user_id=u.id
  )) then
    raise exception 'Stop: this rehearsal requires all pre-existing accounts to be protected owners';
  end if;
  select count(*) into existing_users from auth.users;
  address:='retention-'||member::text||'@example.invalid';
  username:='rt_'||left(replace(member::text,'-',''),24);
  insert into public.approved_emails(email) values(address);
  insert into auth.users(id,email,raw_user_meta_data,encrypted_password,email_confirmed_at,created_at)
    values(member,address,jsonb_build_object('name','Disposable rehearsal','username',username),'',now(),now()-interval '7 months');
  -- Logical exports may omit custom auth triggers. Seed fixture rows explicitly.
  insert into public.profiles(id,name,username) values(member,'Disposable rehearsal',username) on conflict(id) do nothing;
  insert into public.account_state(user_id) values(member) on conflict(user_id) do nothing;
  select data into snapshot from public.account_state where user_id=member;
  perform public.establish_app_session('rehearsal-'||member::text,member,0);
  update public.profiles set last_account_activity=now()-interval '7 months' where id=member;

  result:=public.retention_tick(false);
  if (result->>'suspended')::int<>0 then raise exception 'Suspended without warnings'; end if;
  for stage_number in 1..3 loop
    select * into claimed from public.claim_retention_notices();
    if claimed.user_id is distinct from member or claimed.stage is distinct from stage_number::smallint then
      raise exception 'Unexpected warning sequence';
    end if;
    if exists(select 1 from public.claim_retention_notices()) then raise exception 'Duplicate claim during lease'; end if;
    -- Simulated delivery only, in this rollback-only disposable fixture.
    update public.retention_notices set delivered_at=now()-interval '2 days'
      where user_id=member and stage=stage_number;
  end loop;
  result:=public.retention_tick(false);
  if (result->>'suspended')::int<>1 then raise exception 'Suspension failed'; end if;
  if public.user_access_allowed(member) then raise exception 'Suspended account still allowed'; end if;
  if exists(select 1 from public.app_sessions where user_id=member) then raise exception 'Session not revoked'; end if;
  if (select data from public.account_state where user_id=member) is distinct from snapshot then raise exception 'Suspension changed saved data'; end if;
  if not public.restore_suspended_account(member) then raise exception 'Recovery failed'; end if;
  if not public.user_access_allowed(member) then raise exception 'Recovered account blocked'; end if;
  if exists(select 1 from public.retention_notices where user_id=member) then raise exception 'Recovery retained notices'; end if;
  if (select data from public.account_state where user_id=member) is distinct from snapshot then raise exception 'Recovery changed saved data'; end if;
  raise notice 'PASS: warning sequence, suspension, session revocation and recovery';

  -- Exercise deletion prerequisites using only the disposable record.
  update public.profiles set suspended_at=now()-interval '31 days',retention_hold=true where id=member;
  insert into public.retention_notices(user_id,activity_at,stage,delivered_at)
    select id,last_account_activity,4,now()-interval '31 days' from public.profiles where id=member;
  result:=public.retention_tick(true);
  if (result->>'purged')::int<>0 then raise exception 'Operator hold ignored'; end if;
  update public.profiles set retention_hold=false where id=member;
  update public.retention_notices set delivered_at=null,next_attempt='infinity' where user_id=member;
  result:=public.retention_tick(true);
  if (result->>'purged')::int<>0 then raise exception 'Undelivered notice allowed deletion'; end if;
  update public.retention_notices set delivered_at=now()-interval '1 day' where user_id=member;
  result:=public.retention_tick(true);
  if (result->>'purged')::int<>0 then raise exception 'Delivery recovery window ignored'; end if;
  update public.retention_notices set delivered_at=now()-interval '31 days' where user_id=member;
  result:=public.retention_tick(false);
  if (result->>'purged')::int<>0 then raise exception 'Deleted without purge enabled'; end if;
  result:=public.retention_tick(true);
  if (result->>'purged')::int<>1 then raise exception 'Eligible deletion failed'; end if;
  if exists(select 1 from auth.users where id=member)
    or exists(select 1 from public.profiles where id=member)
    or exists(select 1 from public.account_state where user_id=member)
    or exists(select 1 from public.retention_notices where user_id=member) then
    raise exception 'Deleted account left linked records';
  end if;
  if not exists(select 1 from public.account_deletion_ledger where user_id=member) then raise exception 'Deletion ledger missing'; end if;
  if (select count(*) from auth.users)<>existing_users then raise exception 'Original account count changed'; end if;
  raise notice 'PASS: hold, delivery prerequisites, recovery deadline, purge opt-in and cascading deletion';
end;
$rehearsal$;
rollback;
