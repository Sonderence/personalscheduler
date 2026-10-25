import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('private beta migration enforces approval through real PostgreSQL',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create role supabase_auth_admin;create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,email_confirmed_at timestamptz);
    grant usage on schema auth to supabase_auth_admin;grant insert on auth.users to supabase_auth_admin;`);
  const migrate=async name=>db.exec(await readFile(new URL(`../supabase/migrations/${name}`,import.meta.url),'utf8'));
  await migrate('202610240001_private_accounts.sql');await migrate('202610250001_expanded_themes.sql');
  const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
  const insert=(id,address,user)=>db.query(`insert into auth.users values($1,$2,$3,'hash',now())`,[id,address,JSON.stringify({name:user,username:user})]);
  await insert(a,'ada@example.com','ada');await db.query("insert into public.app_sessions(token_hash,user_id) values('old',$1)",[a]);
  await migrate('202610250002_private_beta.sql');
  await t.test('migration defaults to closed access, preserves existing accounts, revokes their unapproved sessions',async()=>{
    assert.equal((await db.query('select public.private_beta_enabled() enabled')).rows[0].enabled,true);
    assert.equal((await db.query('select count(*)::int n from public.approved_emails')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.app_sessions')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int n from public.profiles')).rows[0].n,1);
    assert.equal((await db.query("select public.establish_app_session('denied',$1,0) ok",[a])).rows[0].ok,false);
  });
  await t.test('direct Auth inserts cannot bypass approval, approved emails normalize, and no partial account remains',async()=>{
    await db.exec('set role supabase_auth_admin');
    await assert.rejects(()=>insert(b,'bob@example.com','bob'),/private beta/i);await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int n from auth.users')).rows[0].n,1);
    await db.exec("insert into public.approved_emails(email) values('  ADA@EXAMPLE.COM  '),('bob@example.com')");
    assert.equal((await db.query("select public.email_access_allowed(' Ada@Example.com ') ok")).rows[0].ok,true);
    assert.equal((await db.query("select public.email_access_allowed('ada+other@example.com') ok")).rows[0].ok,false);
    await assert.rejects(()=>db.exec("insert into public.approved_emails(email) values('ADA@example.com')"),/unique/i);
    await db.exec('set role supabase_auth_admin');await insert(b,'BOB@example.com','bob');await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int n from public.account_state')).rows[0].n,2);
  });
  await t.test('untrusted roles cannot read, edit, or invoke the list or its access functions',async()=>{
    for(const role of ['anon','authenticated']){
      await db.exec(`set role ${role}`);
      for(const table of ['approved_emails','beta_access_settings']){
        await assert.rejects(()=>db.exec(`select * from public.${table}`),/permission denied/i);
        await assert.rejects(()=>db.exec(`delete from public.${table}`),/permission denied/i);
      }
      for(const sql of ["select public.private_beta_enabled()","select public.email_access_allowed('bob@example.com')",`select public.user_access_allowed('${a}')`])await assert.rejects(()=>db.exec(sql),/permission denied/i);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');assert.equal((await db.query("select public.email_access_allowed('ada@example.com') ok")).rows[0].ok,true);await db.exec('reset role');
  });
  await t.test('removing approval revokes every session for that email without deleting data or another account’s sessions',async()=>{
    for(const [key,user] of [['a1',a],['a2',a],['b1',b]])assert.equal((await db.query('select public.establish_app_session($1,$2,0) ok',[key,user])).rows[0].ok,true);
    await db.exec("delete from public.approved_emails where email='ada@example.com'");
    assert.deepEqual((await db.query('select token_hash from public.app_sessions')).rows,[{token_hash:'b1'}]);
    assert.equal((await db.query('select count(*)::int n from public.account_state')).rows[0].n,2);
    assert.equal((await db.query("select * from public.check_app_session('a1',true)")).rows.length,0);
    assert.equal((await db.query("select public.establish_app_session('new',$1,0) ok",[a])).rows[0].ok,false);
    await db.exec("insert into public.approved_emails(email) values('ada@example.com')");
    assert.equal((await db.query("select * from public.check_app_session('a1',false)")).rows.length,0);
    assert.equal((await db.query("select public.establish_app_session('new',$1,0) ok",[a])).rows[0].ok,true);
  });
  await t.test('approved sessions still enforce 36-hour inactivity and polling does not renew activity',async()=>{
    await db.query("insert into public.app_sessions(token_hash,user_id,last_active) values('beta-expired',$1,now()-interval '36 hours'),('beta-active',$1,now()-interval '35 hours')",[b]);
    assert.equal((await db.query("select * from public.check_app_session('beta-expired',true)")).rows.length,0);
    const before=(await db.query("select last_active from public.app_sessions where token_hash='beta-active'")).rows[0].last_active;
    const polled=(await db.query("select * from public.check_app_session('beta-active',false)")).rows[0].last_active;
    assert.equal(new Date(polled).getTime(),new Date(before).getTime());
    const touched=(await db.query("select * from public.check_app_session('beta-active',true)")).rows[0].last_active;
    assert.ok(new Date(touched)>new Date(before));
  });
  await t.test('public mode can be enabled explicitly and switching back rejects unapproved existing sessions',async()=>{
    await db.exec('update public.beta_access_settings set private_beta=false where id=true');
    await db.exec("delete from public.approved_emails where email='ada@example.com'");
    assert.equal((await db.query("select * from public.check_app_session('new',false)")).rows.length,1);
    await db.exec('update public.beta_access_settings set private_beta=true where id=true');
    assert.equal((await db.query("select * from public.check_app_session('new',true)")).rows.length,0);
    assert.equal((await db.query("select * from public.check_app_session('b1',false)")).rows.length,1);
  });
  await t.test('missing settings fail closed and invalid approvals cannot be stored',async()=>{
    await db.exec('delete from public.beta_access_settings');
    assert.equal((await db.query('select public.private_beta_enabled() enabled')).rows[0].enabled,true);
    await assert.rejects(()=>db.exec("insert into public.approved_emails(email) values('*@example.com')"),/check constraint/i);
    await assert.rejects(()=>db.exec("insert into public.approved_emails(email) values('not an email')"),/check constraint/i);
  });
});
