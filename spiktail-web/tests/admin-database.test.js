import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { ALL_THEMES } from '../shared/tiers.js';

test('owner identity, tier previews, and recovery remain separate in PostgreSQL',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,encrypted_password text,email_confirmed_at timestamptz);`);
  const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003';
  const migrate=async file=>db.exec(await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),'utf8'));
  await migrate('202610240001_private_accounts.sql');await migrate('202610250001_expanded_themes.sql');
  await db.query("insert into auth.users values($1,'owner@example.com',$4,'hash',now()),($2,'friend@example.com',$5,'hash',now()),($3,'unconfirmed@example.com',$6,'hash',null)",[a,b,c,JSON.stringify({name:'Owner',username:'owner'}),JSON.stringify({name:'Friend',username:'friend',role:'admin',tier:'pro'}),JSON.stringify({name:'Pending',username:'pending'})]);
  await migrate('202610250002_private_beta.sql');await migrate('202610270001_admin_tiers.sql');
  await migrate('202610270002_theme_preferences.sql');
  await migrate('202610270003_daily_agenda.sql');
  const access=async(id,preview=null)=>(await db.query('select public.account_access($1,$2) a',[id,preview])).rows[0].a;
  await t.test('owner assignment requires a confirmed existing UUID and never replaces an owner',async()=>{
    await assert.rejects(()=>db.query('select public.assign_admin_owner($1)',[c]),/confirmed account/);
    await db.query('select public.assign_admin_owner($1)',[a]);await db.query('select public.assign_admin_owner($1)',[a]);
    await assert.rejects(()=>db.query('select public.assign_admin_owner($1)',[b]),/already assigned/);
    assert.deepEqual(await access(a),{role:'admin',tier:'pro',effectiveTier:'pro',previewTier:null});
  });
  await t.test('forged role metadata or a stored Pro preview never promotes a member',async()=>{
    assert.deepEqual(await access(b,'pro'),{role:'member',tier:'free',effectiveTier:'free',previewTier:null});
    for(const tier of ['free','premium','pro'])assert.deepEqual(await access(a,tier),{role:'admin',tier:'pro',effectiveTier:tier,previewTier:tier});
  });
  await t.test('owner retains beta access even if approval or settings are removed',async()=>{
    assert.equal((await db.query('select public.user_access_allowed($1) ok',[a])).rows[0].ok,true);
    await db.exec("insert into public.approved_emails(email) values('owner@example.com')");
    assert.equal((await db.query("select public.establish_app_session('owner-session',$1,0) ok",[a])).rows[0].ok,true);
    await db.exec("delete from public.approved_emails where email='owner@example.com';delete from public.beta_access_settings;");
    assert.equal((await db.query("select * from public.check_app_session('owner-session',false)")).rows.length,1);
    assert.equal((await db.query('select public.user_access_allowed($1) ok',[b])).rows[0].ok,false);
    assert.equal((await db.query("select public.email_access_allowed('OWNER@example.com') ok")).rows[0].ok,true);
  });
  await t.test('preview belongs to one app session and fresh sessions default back to Pro',async()=>{
    await db.exec("update public.app_sessions set preview_tier='free' where token_hash='owner-session'");
    assert.equal((await db.query("select public.establish_app_session('second-session',$1,0) ok",[a])).rows[0].ok,true);
    const row=(await db.query("select * from public.check_app_session('second-session',false)")).rows[0];assert.equal(row.preview_tier,null);
    assert.equal((await access(a,row.preview_tier)).effectiveTier,'pro');
    await assert.rejects(()=>db.exec("update public.app_sessions set preview_tier='admin'"),/check constraint/);
  });
  await t.test('browsers and the backend cannot rewrite or assign ownership',async()=>{
    for(const role of ['anon','authenticated','service_role']){
      await db.exec(`set role ${role}`);
      for(const sql of ['select * from public.admin_owner','delete from public.admin_owner',`select public.assign_admin_owner('${b}')`])await assert.rejects(()=>db.exec(sql),/permission denied/);
      if(role!=='service_role')await assert.rejects(()=>db.query('select public.account_access($1,$2)',[a,'pro']),/permission denied/);
      else assert.equal((await access(a,'free')).role,'admin');
      await db.exec('reset role');
    }
  });
  await t.test('the owner cannot be deleted accidentally, but regular deletion still works',async()=>{
    await assert.rejects(()=>db.query('delete from auth.users where id=$1',[a]),/foreign key constraint/);
    assert.equal((await access(a,'free')).tier,'pro');
    await db.query('delete from auth.users where id=$1',[c]);
  });
  await t.test('all eighteen themes persist without losing events or history',async()=>{
    for(const theme of ALL_THEMES)await db.query("update public.account_state set data=jsonb_set(data,'{theme}',to_jsonb($1::text)) where user_id=$2",[theme,a]);
    assert.equal((await db.query('select data from public.account_state where user_id=$1',[a])).rows[0].data.theme,'Griffin');
  });
  await t.test('custom theme migration preserves legacy data and rejects missing references or excess themes',async()=>{
    const custom={id:'custom:sample',name:'Sample',primary:'Metal',secondary:'Forest'};
    const data={events:[],tasks:[],history:[],theme:custom.id,customThemes:[custom],preferences:{}};
    await db.query('update public.account_state set data=$1 where user_id=$2',[JSON.stringify(data),a]);
    assert.equal((await db.query('select data from public.account_state where user_id=$1',[a])).rows[0].data.theme,custom.id);
    for(const bad of [{...data,theme:'custom:missing'},{...data,customThemes:[]},{...data,customThemes:Array(10).fill(custom)},{...data,customThemes:{}},{...data,preferences:[]}])await assert.rejects(()=>db.query('update public.account_state set data=$1 where user_id=$2',[JSON.stringify(bad),a]),/check constraint/);
  });
  await t.test('optional tags and assignments persist in existing private state without a migration',async()=>{
    const before=(await db.query('select data,revision from public.account_state where user_id=$1',[a])).rows[0];
    const other=(await db.query('select data from public.account_state where user_id=$1',[b])).rows[0].data;
    const tag={id:'tag:sample',name:'Sample',color:'Green'};
    const data={...before.data,tags:[tag],tasks:[{id:'tagged-task',title:'Private task',date:'2026-10-28',global:true,repeat:'none',description:'',tagId:tag.id}]};
    await db.query('update public.account_state set data=$1,revision=revision+1 where user_id=$2 and revision=$3',[JSON.stringify(data),a,before.revision]);
    assert.deepEqual((await db.query('select data from public.account_state where user_id=$1',[a])).rows[0].data,data);
    assert.deepEqual((await db.query('select data from public.account_state where user_id=$1',[b])).rows[0].data,other);
    assert.equal((await db.query('update public.account_state set data=$1 where user_id=$2 and revision=$3 returning user_id',[JSON.stringify(before.data),a,before.revision])).rows.length,0);
    for(const role of ['anon','authenticated']){await db.exec(`set role ${role}`);await assert.rejects(()=>db.query('select data from public.account_state where user_id=$1',[a]),/permission denied/);await db.exec('reset role');}
  });
  await t.test('reminder claims arbitrate devices, protect private rows and expose only aggregate metrics',async()=>{
    const day=new Date().toISOString().slice(0,10);
    const results=await Promise.all(Array.from({length:5},()=>db.query('select public.claim_daily_brief($1,$2) ok',[a,day])));
    assert.equal(results.filter(r=>r.rows[0].ok).length,1);
    const metrics=(await db.query('select public.daily_brief_metrics() metrics')).rows[0].metrics;
    assert.equal(metrics.eligibleAccounts,1);assert.equal(metrics.enabledAccounts,1);assert.equal(metrics.shownDays,1);
    await db.query("update public.account_state set data=jsonb_set(data,'{preferences}', $1) where user_id=$2",[JSON.stringify({agenda:{bannerEnabled:false}}),a]);
    assert.equal((await db.query('select public.daily_brief_metrics() metrics')).rows[0].metrics.disabledAccounts,1);
    for(const role of ['anon','authenticated']){await db.exec('set role '+role);for(const sql of ['select * from public.daily_briefs',"select public.claim_daily_brief('"+a+"','"+day+"')",'select public.daily_brief_metrics()'])await assert.rejects(()=>db.exec(sql),/permission denied/);await db.exec('reset role');}
    await db.query('insert into public.daily_briefs(user_id,day) values($1,$2)',[b,day]);await db.query('delete from auth.users where id=$1',[b]);assert.equal((await db.query('select * from public.daily_briefs where user_id=$1',[b])).rows.length,0);
  });
});
