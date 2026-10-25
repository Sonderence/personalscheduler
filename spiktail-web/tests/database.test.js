import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('PostgreSQL migration enforces privileges, identity and session rules',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  // Minimal stand-in for Supabase's managed auth schema, using real PostgreSQL.
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,
      encrypted_password text,email_confirmed_at timestamptz);`);
  await db.exec(await readFile(new URL('../supabase/migrations/202610240001_private_accounts.sql',import.meta.url),'utf8'));
  const themeMigration=await readFile(new URL('../supabase/migrations/202610250001_expanded_themes.sql',import.meta.url),'utf8');
  await db.exec(themeMigration);
  const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
  const insert=(id,name,user)=>db.query(`insert into auth.users values($1,$2,$3,'hash',now())`,[id,`${user}@example.com`,JSON.stringify({name,username:user})]);
  await insert(a,'Ada','ada');await insert(b,'Bob','bob');
  await t.test('signup trigger initializes a profile and empty private state',async()=>{
    assert.equal((await db.query('select count(*)::int n from public.profiles')).rows[0].n,2);
    assert.deepEqual((await db.query('select data from public.account_state where user_id=$1',[a])).rows[0].data,{events:[],tasks:[],history:[],theme:'Spiketail'});
  });
  await t.test('case-folded usernames are unique and malformed signup rolls back',async()=>{
    await assert.rejects(()=>insert('00000000-0000-4000-8000-000000000003','Other','ADA'),/unique/i);
    await assert.rejects(()=>insert('00000000-0000-4000-8000-000000000004','','invalid@user'),/check constraint/i);
    assert.equal((await db.query('select count(*)::int n from auth.users')).rows[0].n,2);
  });
  await t.test('public and authenticated clients cannot read private tables or invoke privileged functions',async()=>{
    for(const role of ['anon','authenticated']){
      await db.exec(`set role ${role}`);
      for(const table of ['profiles','account_state','app_sessions','rate_buckets']) await assert.rejects(()=>db.query(`select * from public.${table}`),/permission denied/i);
      await assert.rejects(()=>db.query("select public.check_app_session('x',true)"),/permission denied/i);
      await assert.rejects(()=>db.query("select public.lookup_username_email('ada@example.com')"),/permission denied/i);
      await assert.rejects(()=>db.query("select public.login_identity('ada')"),/permission denied/i);
      await assert.rejects(()=>db.query("select public.establish_app_session('x',$1,0)",[a]),/permission denied/i);
      await assert.rejects(()=>db.query('update public.account_state set revision=10'),/permission denied/i);
      await db.exec('reset role');
    }
  });
  await t.test('database blocks email edits and keeps account ownership stable',async()=>{
    await assert.rejects(()=>db.query('update auth.users set email=$1 where id=$2',['new@example.com',a]),/Email changes are disabled/);
  });
  await t.test('server session expires at 36 hours and polling cannot revive it',async()=>{
    await db.query("insert into public.app_sessions(token_hash,user_id,last_active) values('expired',$1,now()-interval '36 hours'),('active',$1,now()-interval '35 hours')",[a]);
    assert.equal((await db.query("select * from public.check_app_session('expired',true)")).rows.length,0);
    const before=(await db.query("select last_active from public.app_sessions where token_hash='active'")).rows[0].last_active;
    const polled=(await db.query("select * from public.check_app_session('active',false)")).rows[0].last_active;
    assert.equal(new Date(polled).getTime(),new Date(before).getTime());
    const touched=(await db.query("select * from public.check_app_session('active',true)")).rows[0].last_active;
    assert.ok(new Date(touched)>new Date(before));
  });
  await t.test('password mutation through Auth revokes only that user’s sessions',async()=>{
    await db.query("insert into public.app_sessions(token_hash,user_id) values('bob-session',$1)",[b]);
    await db.query("update auth.users set encrypted_password='changed' where id=$1",[a]);
    const rows=(await db.query('select user_id from public.app_sessions')).rows;
    assert.equal(rows.length,1);assert.equal(rows[0].user_id,b);
  });
  await t.test('a login validated before a password change cannot establish a new session after it',async()=>{
    assert.equal((await db.query("select public.establish_app_session('stale',$1,0) ok",[a])).rows[0].ok,false);
    assert.equal((await db.query("select public.establish_app_session('fresh',$1,1) ok",[a])).rows[0].ok,true);
    assert.equal((await db.query("select * from public.login_identity('ADA')")).rows[0].credential_version,1);
  });
  await t.test('atomic rate bucket limits and resets after expiry',async()=>{
    for(const expected of [true,true,false])assert.equal((await db.query("select public.take_rate('test',2,60) allowed")).rows[0].allowed,expected);
    await db.exec("update public.rate_buckets set expires_at=now()-interval '1 second' where bucket='test'");
    assert.equal((await db.query("select public.take_rate('test',2,60) allowed")).rows[0].allowed,true);
  });
  await t.test('conditional revision update prevents a stale device overwrite',async()=>{
    const write=()=>db.query('update public.account_state set revision=revision+1 where user_id=$1 and revision=0 returning revision',[a]);
    assert.equal((await write()).rows.length,1);assert.equal((await write()).rows.length,0);
    assert.equal((await db.query('select revision from public.account_state where user_id=$1',[b])).rows[0].revision,0);
  });
  await t.test('theme upgrade preserves calendars, converts Grass, and prevents stale writes',async()=>{
    await db.query("update public.account_state set data=jsonb_set(data,'{theme}','\"Grass\"'),revision=7 where user_id=$1",[a]);
    const before=(await db.query('select data from public.account_state where user_id=$1',[a])).rows[0].data;
    await db.exec(themeMigration);
    const row=(await db.query('select data,revision from public.account_state where user_id=$1',[a])).rows[0];
    assert.deepEqual(row.data,{...before,theme:'Spiketail'});assert.equal(row.revision,8);
    for(const theme of ['Spiketail','Fire','Earth','Forest','Air','Metal','Ice','Water','Thunder'])await db.query("update public.account_state set data=jsonb_set(data,'{theme}',to_jsonb($1::text)) where user_id=$2",[theme,b]);
    await assert.rejects(()=>db.query("update public.account_state set data=jsonb_set(data,'{theme}','\"Unknown\"') where user_id=$1",[b]),/check constraint/i);
  });
  await t.test('hard account deletion cascades all private data and sessions without affecting another user',async()=>{
    await db.query('delete from auth.users where id=$1',[a]);
    for(const [table,key] of [['profiles','id'],['account_state','user_id'],['app_sessions','user_id']]){
      assert.equal((await db.query(`select * from public.${table} where ${key}=$1`,[a])).rows.length,0);
      assert.equal((await db.query(`select * from public.${table} where ${key}=$1`,[b])).rows.length,1);
    }
  });
});
