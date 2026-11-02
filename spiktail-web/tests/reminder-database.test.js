import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('reminder migration isolates accounts, atomically claims jobs, expires devices and cascades deletion',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,email_confirmed_at timestamptz);');
  for(const file of ['202610240001_private_accounts.sql','202610250001_expanded_themes.sql','202610250002_private_beta.sql','202610270001_admin_tiers.sql','202610270002_theme_preferences.sql','202610270003_daily_agenda.sql','202611020001_event_reminders.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
  await db.exec("insert into public.approved_emails(email) values('a@example.com'),('b@example.com')");
  for(const [id,name] of [[a,'a'],[b,'b']])await db.query('insert into auth.users values($1,$2,$3,\'hash\',now())',[id,name+'@example.com',JSON.stringify({name,username:name+'user'})]);
  await db.query('select public.assign_admin_owner($1)',[a]);
  await db.query("insert into public.reminder_settings values($1,'{\"inApp\":true}',now()),($2,'{\"inApp\":true}',now())",[a,b]);
  const accounts=(await db.query('select * from public.reminder_accounts(null)')).rows;
  assert.deepEqual(accounts.map(r=>r.tier),['pro','free']);assert.equal((await db.query('select * from public.reminder_accounts($1)',[a])).rows.length,1);
  for(const role of ['anon','authenticated']){
    await db.exec('set role '+role);
    for(const sql of ['select * from public.reminder_settings','select * from public.push_devices','select * from public.reminder_deliveries',`select * from public.claim_in_app_reminders('${a}')`,'select * from public.reminder_accounts(null)','select public.cleanup_reminders()'])await assert.rejects(()=>db.exec(sql),/permission denied/);
    await db.exec('reset role');
  }
  await db.query("insert into public.app_sessions(token_hash,user_id) values('session-a',$1),('session-b',$2)",[a,b]);
  await db.query("insert into public.push_devices values($1,$2,'session-a','{}',now()),($3,$4,'session-b','{}',now())",['a'.repeat(64),a,'b'.repeat(64),b]);
  async function job(id,user,channel='email',offset='0 minutes'){await db.query("insert into public.reminder_deliveries(id,user_id,channel,payload,due_at) values($1,$2,$3,'{}',now()+$4::interval)",[id.repeat(64),user,channel,offset]);}
  await job('1',a);await job('2',b);await job('3',a,'inApp');await job('4',b,'inApp');await job('5',a,'email','-6 minutes');await job('6',a,'email','1 minute');
  const lease1='10000000-0000-4000-8000-000000000001',lease2='20000000-0000-4000-8000-000000000002';
  assert.equal((await db.query('select * from public.claim_reminder_deliveries($1,5)',[lease1])).rows.length,2);
  assert.equal((await db.query('select * from public.claim_reminder_deliveries($1,5)',[lease2])).rows.length,0);
  assert.equal((await db.query('select * from public.claim_in_app_reminders($1)',[a])).rows.length,1);
  assert.equal((await db.query('select * from public.claim_in_app_reminders($1)',[a])).rows.length,0);
  assert.equal((await db.query("select status from public.reminder_deliveries where id=$1",['4'.repeat(64)])).rows[0].status,'pending');
  await db.exec("update public.app_sessions set last_active=now()-interval '36 hours' where token_hash='session-a';select public.cleanup_reminders();");
  assert.equal((await db.query('select * from public.push_devices where user_id=$1',[a])).rows.length,0);
  assert.equal((await db.query('select * from public.push_devices where user_id=$1',[b])).rows.length,1);
  assert.equal((await db.query('select status from public.reminder_deliveries where id=$1',['5'.repeat(64)])).rows[0].status,'failed');
  await db.exec("delete from public.app_sessions where token_hash='session-b'");assert.equal((await db.query('select * from public.push_devices')).rows.length,0);
  await db.query('delete from auth.users where id=$1',[b]);
  assert.equal((await db.query('select * from public.reminder_settings where user_id=$1',[b])).rows.length,0);
  assert.equal((await db.query('select * from public.reminder_deliveries where user_id=$1',[b])).rows.length,0);
});
