import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('retention requires delivered notices, allows recovery, and gates permanent deletion',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,email_confirmed_at timestamptz,created_at timestamptz default now());');
  const dir=new URL('../supabase/migrations/',import.meta.url);
  for(const file of (await readdir(dir)).sort())await db.exec(await readFile(new URL(file,dir),'utf8'));
  const member='00000000-0000-4000-8000-000000000001';
  const owner='00000000-0000-4000-8000-000000000002';
  const unconfirmed='00000000-0000-4000-8000-000000000003';
  const one=async(sql,args=[]) => (await db.query(sql,args)).rows[0];
  for(const [id,name,confirmed] of [[member,'member',true],[owner,'owner',true],[unconfirmed,'unconfirmed',false]]){
    await db.query('insert into public.approved_emails(email) values($1)',[name+'@example.com']);
    await db.query('insert into auth.users values($1,$2,$3,\'hash\',case when $4 then now() else null end,now()-interval \'40 days\')',[id,name+'@example.com',JSON.stringify({name,username:name+'user'}),confirmed]);
  }
  await db.query('select public.assign_admin_owner($1)',[owner]);
  await db.query("select public.establish_app_session('session',$1,0)",[member]);
  await db.exec("update public.profiles set last_account_activity=now()-interval '7 months'");
  await db.query("select public.check_app_session('session',false)");
  const { report }=await one('select public.retention_report() as report');
  assert.equal(report.warningEligible,1);
  assert.equal(report.unconfirmedOlderThan30Days,1);

  await db.exec('set role anon');
  await assert.rejects(()=>db.exec('select public.retention_tick(true)'),/permission denied/);
  await db.exec('reset role');

  async function stage(expected){
    const jobs=(await db.query('select * from public.claim_retention_notices()')).rows;
    assert.equal(jobs.length,1);
    assert.equal(jobs[0].user_id,member);
    assert.equal(jobs[0].stage,expected);
    assert.equal((await db.query('select * from public.claim_retention_notices()')).rows.length,0);
    await db.query("update public.retention_notices set delivered_at=now()-interval '2 days' where user_id=$1 and stage=$2",[member,expected]);
  }
  await stage(1);
  await stage(2);
  assert.equal((await one('select public.retention_tick(false) as result')).result.suspended,0);
  await stage(3);
  assert.equal((await one('select public.retention_tick(false) as result')).result.suspended,1);
  assert.equal((await one('select public.user_access_allowed($1) as allowed',[member])).allowed,false);
  assert.equal((await one("select public.establish_app_session('new',$1,0) as allowed",[member])).allowed,false);
  assert.equal((await one('select count(*)::int as count from public.account_state where user_id=$1',[member])).count,1);
  assert.equal((await one('select count(*)::int as count from public.app_sessions where user_id=$1',[member])).count,0);
  await stage(4);
  assert.equal((await one('select public.restore_suspended_account($1) as restored',[member])).restored,true);
  assert.equal((await one('select public.user_access_allowed($1) as allowed',[member])).allowed,true);
  assert.equal((await one('select count(*)::int as count from public.retention_notices where user_id=$1',[member])).count,0);

  const tasks=[
    {id:'expired',date:'2000-01-01',repeat:'none'},
    {id:'completed',date:'2000-01-01',repeat:'none',done:{'2000-01-01':true}},
    {id:'recurring',date:'2000-01-01',repeat:'daily'},
    {id:'global-completed',global:true,completedAt:946684800000},
    {id:'global-pending',global:true}
  ];
  await db.query("update public.account_state set task_time_zone='UTC',data=jsonb_set(data,'{tasks}',$2::jsonb) where user_id=$1",[member,JSON.stringify(tasks)]);
  await db.exec("insert into public.rate_buckets values('expired',1,now()-interval '1 second');select public.retention_housekeeping();");
  const state=await one('select data,revision from public.account_state where user_id=$1',[member]);
  assert.deepEqual(state.data.tasks.map(task=>task.id),['completed','recurring','global-pending']);
  assert.equal(Number(state.revision),1);
  assert.equal((await one("select count(*)::int as count from public.rate_buckets where bucket='expired'")).count,0);

  await db.query("update public.profiles set suspended_at=now()-interval '31 days',retention_hold=true where id=$1",[member]);
  await db.query("insert into public.retention_notices(user_id,activity_at,stage,delivered_at) select id,last_account_activity,4,now()-interval '31 days' from public.profiles where id=$1",[member]);
  assert.equal((await one('select public.retention_tick(false) as result')).result.purged,0);
  assert.equal((await one('select public.retention_tick(true) as result')).result.purged,1);
  await db.query('update public.profiles set retention_hold=false where id=$1',[member]);
  assert.equal((await one('select public.retention_tick(true) as result')).result.purged,1);
  assert.equal((await one('select count(*)::int as count from public.account_deletion_ledger')).count,2);
  assert.equal((await one('select count(*)::int as count from public.account_state')).count,1);
});
