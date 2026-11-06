import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, hash } from '../server/app.js';
import { IDLE_MS } from '../shared/validation.js';
import { serveNotificationWorker } from '../server/reminder-common.js';
import { fileURLToPath } from 'node:url';
import { makeRecurrence, eventDetails } from '../shared/recurrence.js';
const origin='http://localhost:5173';
const token='a'.repeat(64);
const blank=()=>({events:[],tasks:[],history:[],theme:'Spiketail'});
function fakeDb(){
  const tables={reminder_settings:[],push_devices:[],reminder_deliveries:[],daily_briefs:[],app_sessions:[{token_hash:hash(token),user_id:'A',last_active:Date.now()}],profiles:[{id:'A',name:'Ada',username:'ada'},{id:'B',name:'Bob',username:'bob'}],account_state:[{user_id:'A',revision:0,data:blank()},{user_id:'B',revision:0,data:{...blank(),theme:'Fire'}}]};
  const db={tables,owner:null,allowRate:true,privateBeta:false,approved:new Set(),auth:{admin:{getUserById:async id=>({data:{user:{id,email:`${id}@example.com`}}}),updateUserById:async()=>({data:{}})}},
    async rpc(name,args){if(name==='take_rate')return {data:db.allowRate};if(name==='lookup_username_email')return {data:[]};
      const allowed=address=>!db.privateBeta || db.approved.has(String(address).trim().toLowerCase());
      if(name==='private_beta_enabled')return {data:db.privateBeta};
      if(name==='email_access_allowed')return {data:allowed(args.p_email)};
      if(name==='user_access_allowed')return {data:allowed(`${args.p_user}@example.com`)};
      if(name==='account_access')return {data:args.p_user===db.owner ? {role:'admin',tier:'pro',effectiveTier:args.p_preview||'pro',previewTier:args.p_preview||null}:{role:'member',tier:'free',effectiveTier:'free',previewTier:null}};
      if(name==='claim_daily_brief'){const exists=tables.daily_briefs.some(r=>r.user_id===args.p_user&&r.day===args.p_day);if(!exists)tables.daily_briefs.push({user_id:args.p_user,day:args.p_day,status:'shown'});return {data:!exists};}
      if(name==='daily_brief_metrics')return {data:{eligibleAccounts:db.owner?1:0}};
      if(name==='login_identity')return {data:[{id:'A',email:'A@example.com',credential_version:0}]};
      if(name==='establish_app_session'){tables.app_sessions.push({token_hash:args.p_hash,user_id:args.p_user,last_active:Date.now()});return {data:true};}
      const s=tables.app_sessions.find(s=>s.token_hash===args.p_hash);
      if(!s || s.last_active<=Date.now()-IDLE_MS)return {data:[]};
      if(!allowed(`${s.user_id}@example.com`)){tables.app_sessions=tables.app_sessions.filter(row=>row.user_id!==s.user_id);return {data:[]};}
      if(args.p_touch)s.last_active=Date.now();return {data:[s]};},
    from(table){let filters=[];let operation='select',values;const q={
      select(){return q;},eq(k,v){filters.push([k,v]);return q;},update(v){operation='update';values=v;return q;},delete(){operation='delete';return q;},insert(v){operation='insert';values=v;return q;},upsert(v){operation='upsert';values=v;return q;},
      single(){return q.then(r=>({...r,data:r.data[0]}));},maybeSingle(){return q.then(r=>({...r,data:r.data[0] || null}));},
      then(resolve,reject){return Promise.resolve().then(()=>{const matches=tables[table].filter(row=>filters.every(([k,v])=>row[k]===v));
        if(operation==='update')matches.forEach(row=>Object.assign(row,values));
        if(operation==='delete')tables[table]=tables[table].filter(row=>!matches.includes(row));
        if(operation==='insert')tables[table].push(values);
        if(operation==='upsert'){const key=table==='push_devices'?'id':'user_id';const old=tables[table].find(r=>r[key]===values[key]);if(old)Object.assign(old,values);else tables[table].push({...values});}
        return {data:matches.map(row=>({...row}))};}).then(resolve,reject);}
    };return q;}
  };return db;
}
async function fixture(t,{production=false,now,remindersEnabled=false}={}){
  const db=fakeDb();const calls=[];const user={id:'A',email_confirmed_at:'2026-10-24'};
  const auth={signInWithPassword:async input=>{calls.push(input);return input.password==='correct1!' ? {data:{user}}:{data:{},error:{status:400}};},verifyOtp:async input=>input.token==='123456' ? {data:{user}}:{data:{},error:{}},signUp:async()=>({data:{},error:null}),resetPasswordForEmail:async()=>({data:{}}),resend:async()=>({data:{}})};
  const emails=[];
  const app=createApp({remindersEnabled,pushPublicKey:remindersEnabled?'public-key':null,sendTestPush:async()=>{},db,authClient:()=>({auth}),origin,production,rateSecret:'x'.repeat(32),now,sendUsername:async(address,username)=>{emails.push({address,username});}});
  serveNotificationWorker(app,{file:fileURLToPath(new URL('../public/reminder-sw.js',import.meta.url)),projectUrl:'https://example.supabase.co'});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.on('listening',r));t.after(()=>new Promise(r=>server.close(r)));
  async function request(path,{method='GET',body,cookie=true,requestOrigin=origin}={}){return fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{...(cookie?{Cookie:`${production?'__Host-spiketail':'spiketail'}=${token}`} : {}),Origin:requestOrigin,'Content-Type':'application/json'},body:body===undefined ? undefined:JSON.stringify(body)});}
  return {db,request,calls,emails,user,auth,baseUrl:`http://127.0.0.1:${server.address().port}`};
}

test('event reminder settings are authenticated, tier checked, opt-in and isolated',async t=>{
  const {request,db}=await fixture(t,{remindersEnabled:true});
  assert.equal((await request('/reminders/settings',{cookie:false})).status,401);
  const initial=await (await request('/reminders/settings')).json();
  assert.equal(initial.settings.enabled,false);
  assert.equal(initial.settings.inApp,false);assert.equal(initial.settings.email,false);
  let settings={...initial.settings,inApp:true};
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings},requestOrigin:'https://evil.test'})).status,403);
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings:{...settings,email:true}}})).status,403);
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings}})).status,200);
  assert.equal(db.tables.reminder_settings.length,1);assert.equal(db.tables.reminder_settings[0].user_id,'A');
  assert.equal(db.tables.account_state[1].data.preferences,undefined);
  db.owner='A';settings={...settings,email:true,defaults:[{minutes:10,delivery:'both'},{minutes:60,delivery:'email'}]};
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings}})).status,200);
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'A'.repeat(87),auth:'A'.repeat(22)}};
  assert.equal((await request('/reminders/device',{method:'POST',body:{subscription:{...subscription,endpoint:'https://localhost/private'}}})).status,400);
  assert.equal((await request('/reminders/device',{method:'POST',body:{subscription}})).status,200);
  const device=db.tables.push_devices[0];assert.equal(device.session_hash,hash(token));assert.equal(device.user_id,'A');
  const status=await (await request('/reminders/device-status?id='+device.id)).json();assert.equal(status.allowed,false); // account device toggle is still off
  assert.equal((await request('/reminders/device',{method:'DELETE',body:{}})).status,200);assert.equal(db.tables.push_devices.length,0);
});

test('pausing event reminders persists without clearing channels and blocks inbox and test delivery',async t=>{
  const {request,db}=await fixture(t,{remindersEnabled:true});db.owner='A';
  const {settings}=await (await request('/reminders/settings')).json();
  const paused={...settings,enabled:false,inApp:true,device:true,email:true};
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings:paused}})).status,200);
  assert.deepEqual((await (await request('/reminders/settings')).json()).settings,paused);
  assert.deepEqual((await (await request('/reminders/inbox')).json()).reminders,[]);
  assert.equal((await request('/reminders/test',{method:'POST',body:{}})).status,400);
});

test('task reminders sync privately and email reminder upgrades are server-enforced',async t=>{
  const {request,db}=await fixture(t,{remindersEnabled:true});
  const task={id:'task',title:'Read proposal',type:'task',global:false,date:'2026-11-03',repeat:'daily',description:'',taskReminder:{time:'09:00',timeZone:'America/Chicago',delivery:'email'}};
  const data={...blank(),tasks:[task]};
  assert.equal((await request('/state',{method:'PUT',body:{data,revision:0}})).status,403);
  db.owner='A';assert.equal((await request('/state',{method:'PUT',body:{data,revision:0}})).status,200);
  assert.deepEqual((await (await request('/state')).json()).data.tasks[0].taskReminder,task.taskReminder);
  assert.deepEqual(db.tables.account_state.find(r=>r.user_id==='B').data.tasks,[]);
  assert.equal((await request('/state',{method:'PUT',body:{data:{...data,tasks:[{...task,taskReminder:{...task.taskReminder,time:'invalid'}}]},revision:1}})).status,400);
});

test('unconfigured reminders fail explicitly without querying missing tables',async t=>{
  const {request}=await fixture(t);
  const result=await (await request('/reminders/settings')).json();assert.equal(result.configured,false);
  assert.equal((await request('/reminders/settings',{method:'PUT',body:{settings:{}}})).status,503);
});
test('anonymous and expired cookies cannot read private data',async t=>{const {request,db}=await fixture(t);assert.equal((await request('/state',{cookie:false})).status,401);db.tables.app_sessions[0].last_active=Date.now()-IDLE_MS;assert.equal((await request('/state')).status,401);});
test('tags enforce tier limits, capacity, references and account isolation on the server',async t=>{
  const {request,db}=await fixture(t);let revision=0;
  const save=async data=>{const res=await request('/state',{method:'PUT',body:{data,revision}});if(res.ok)revision++;return res;};
  const tags=Array.from({length:10},(_,i)=>({id:'tag:t'+i,name:'Group '+i,color:'Green'}));
  const task=(id,tagId=tags[0].id)=>({id,title:id,date:'2026-10-28',description:'',global:true,repeat:'none',tagId});
  assert.equal((await save({...blank(),tags:tags.slice(0,1)})).status,403);
  db.owner='A';await request('/admin/preview',{method:'POST',body:{tier:'premium'}});
  assert.equal((await save({...blank(),tags:tags.slice(0,5)})).status,200);
  assert.equal((await save({...blank(),tags:tags.slice(0,6)})).status,403);
  await request('/admin/preview',{method:'POST',body:{tier:null}});
  const state={...blank(),tags,tasks:Array.from({length:30},(_,i)=>task('t'+i))};assert.equal((await save(state)).status,200);
  assert.equal((await save({...state,tasks:[...state.tasks,task('overflow')]})).status,400);
  assert.equal((await save({...state,tasks:[task('unknown','tag:missing')]})).status,400);
  assert.equal((await save({...state,tags:[...tags.slice(0,9),{...tags[9],name:'GROUP 0'}]})).status,400);
  await request('/admin/preview',{method:'POST',body:{tier:'premium'}});assert.equal((await save(state)).status,200);
  assert.equal((await save({...state,tags:tags.map((tag,i)=>i?tag:{...tag,name:'Changed'})})).status,403);
  await request('/admin/preview',{method:'POST',body:{tier:'free'}});assert.equal((await save(state)).status,200);
  assert.equal((await save({...state,tasks:[...state.tasks,task('new',tags[1].id)]})).status,403);
  assert.equal(db.tables.account_state[1].data.theme,'Fire');assert.equal(db.tables.account_state[1].data.tags,undefined);
  await request('/admin/preview',{method:'POST',body:{tier:null}});
  const detached={...blank(),tags:tags.slice(1),tasks:state.tasks.map(task=>({...task,tagId:null}))};assert.equal((await save(detached)).status,200);assert.equal(db.tables.account_state[0].data.tasks.length,30);
});
test('tag capacity excludes past/completed records and uses server time in a validated device zone',async t=>{
  const {request,db}=await fixture(t,{now:()=>new Date('2026-10-29T01:30:00Z')});db.owner='A';
  const tag={id:'tag:active',name:'Active',color:'Green'};
  const tasks=Array.from({length:30},(_,i)=>({id:'t'+i,title:'Task',date:'2026-10-28',description:'',global:true,repeat:'none',tagId:tag.id}));
  const data={...blank(),tags:[tag],tasks:[...tasks,{...tasks[0],id:'dated',global:false}]};
  const save=(data,timeZone,revision=0)=>request('/state',{method:'PUT',body:{data,timeZone,revision,now:'2099-01-01'}});
  assert.equal((await save(data,'America/Chicago')).status,400); // Oct 28 is still today locally: 31 active.
  assert.equal((await save(data,'UTC')).status,200); // Oct 28 has ended: 30 active.
  assert.equal((await save(data,'not-a-zone',1)).status,400);
  const completed={...data,tasks:data.tasks.map(t=>t.id==='t0'?{...t,completedAt:Date.parse('2026-10-29T01:00:00Z')}:t)};
  assert.equal((await save(completed,'America/Chicago',1)).status,200);assert.equal(db.tables.account_state[0].data.tasks.length,31);
});
test('custom themes and preferences enforce tiers, preserve lower-tier previews and remain account isolated',async t=>{
  const {request,db}=await fixture(t);const custom={id:'custom:mine',name:'My forest',primary:'Metal',secondary:'Forest'};
  let revision=0;
  const save=async data=>{const res=await request('/state',{method:'PUT',body:{data,revision}});if(res.ok)revision++;return res;};
  const data={...blank(),theme:custom.id,customThemes:[custom]};
  assert.equal((await save(data)).status,403);
  db.owner='A';await request('/admin/preview',{method:'POST',body:{tier:'premium'}});
  assert.equal((await save(data)).status,403);
  await request('/admin/preview',{method:'POST',body:{tier:null}});assert.equal((await save(data)).status,200);
  await request('/admin/preview',{method:'POST',body:{tier:'free'}});assert.equal((await save(data)).status,200);
  assert.equal((await save({...data,customThemes:[]})).status,400);
  assert.equal((await save({...data,customThemes:[{...custom,name:'Changed'}]})).status,403);
  const random={enabled:true,interval:1,seed:'seed',startSlot:1,lastSlot:1,favorites:[]};
  assert.equal((await save({...data,preferences:{random}})).status,403);
  await request('/admin/preview',{method:'POST',body:{tier:'premium'}});
  assert.equal((await save({...data,theme:'Spiketail',preferences:{random:{...random,favorites:['Fire','Ice']}}})).status,403);
  assert.equal((await save({...data,theme:'Spiketail',preferences:{random}})).status,200);
  assert.equal(db.tables.account_state[1].data.theme,'Fire');
});
test('admin preview is authenticated, owner-only, and cannot promote other users',async t=>{
  const {request,db}=await fixture(t);
  assert.equal((await request('/admin',{cookie:false})).status,401);
  assert.equal((await request('/admin')).status,403);
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:'pro',role:'admin',user_id:'B'}})).status,403);
  db.owner='A';
  for(const tier of ['free','premium','pro']){
    const result=await request('/admin/preview',{method:'POST',body:{tier,user_id:'B'}});assert.equal(result.status,200);
    assert.deepEqual(await result.json(),{role:'admin',tier:'pro',effectiveTier:tier,previewTier:tier});
    assert.equal((await request('/admin')).status,200);
  }
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:'invalid'}})).status,400);
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:null},requestOrigin:'https://evil.example'})).status,403);
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:null}})).status,200);
  assert.equal((await (await request('/account')).json()).effectiveTier,'pro');
});
test('Fantasy themes are server-gated while owner Free previews preserve an existing preference',async t=>{
  const {request,db}=await fixture(t);
  const save=(theme,revision)=>request('/state',{method:'PUT',body:{revision,data:{...blank(),theme}}});
  assert.equal((await save('Dragon',0)).status,403);
  db.owner='A';assert.equal((await save('Dragon',0)).status,200);
  await request('/admin/preview',{method:'POST',body:{tier:'free'}});
  assert.equal((await save('Dragon',1)).status,200);
  assert.equal((await save('Fairy',2)).status,403);
  assert.equal((await save('Spiketail',2)).status,200);
  await request('/admin/preview',{method:'POST',body:{tier:'premium'}});
  assert.equal((await save('Fairy',3)).status,200);
  assert.equal(db.tables.account_state[1].data.theme,'Fire');
});
test('preview throttling cannot consume login limits or block Return to Pro',async t=>{
  const {request,db}=await fixture(t);db.owner='A';const rpc=db.rpc;
  db.rpc=async(name,args)=>name==='take_rate' && args.p_limit===60 ? {data:false}:rpc(name,args);
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:'premium'}})).status,429);
  assert.equal((await request('/admin/preview',{method:'POST',body:{tier:null}})).status,200);
  assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}})).status,200);
});
test('fresh login clears tier previews, owner deletion is protected, and missing tier data fails closed',async t=>{
  const {request,db}=await fixture(t);db.owner='A';
  await request('/admin/preview',{method:'POST',body:{tier:'free'}});
  assert.equal((await request('/account',{method:'DELETE',body:{confirmation:'delete'}})).status,409);
  const rpc=db.rpc;db.rpc=async(name,args)=>name==='account_access'?{error:{message:'missing'}}:rpc(name,args);
  assert.equal((await request('/account')).status,503);db.rpc=rpc;
  assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}})).status,200);
  assert.equal(db.tables.app_sessions.at(-1).preview_tier,undefined);
});
test('private beta blocks unapproved signup and email recovery before calling providers',async t=>{
  const {request,db,auth,emails}=await fixture(t);db.privateBeta=true;let providerCalls=0;
  for(const key of ['signUp','resend','verifyOtp','resetPasswordForEmail'])auth[key]=async()=>{providerCalls++;return {data:{}};};
  const body={name:'New',username:'newuser',email:'new@example.com',acceptedPolicies:true,emailAgain:'new@example.com',password:'correct1!',passwordAgain:'correct1!',code:'123456'};
  for(const [path,extra] of [['signup',{}],['verify',{}],['resend',{}],['reset',{}],['recover',{kind:'password'}],['recover',{kind:'username'}]]){
    const response=await request(`/auth/${path}`,{method:'POST',body:{...body,...extra},cookie:false});assert.equal(response.status,403);assert.match(await response.text(),/private beta/);
  }
  assert.equal(providerCalls,0);assert.equal(emails.length,0);
  assert.deepEqual(await (await request('/auth/config',{cookie:false})).json(),{privateBeta:true});
});
test('approved signup and verification preserve normal email confirmation flow',async t=>{
  const {request,db,auth}=await fixture(t);db.privateBeta=true;db.approved.add('a@example.com');let sent;
  auth.signUp=async input=>{sent=input;return {data:{}};};
  assert.equal((await request('/auth/signup',{method:'POST',body:{name:'Ada',username:'ada',email:'A@EXAMPLE.COM',acceptedPolicies:true,emailAgain:'a@example.com',password:'correct1!',passwordAgain:'correct1!'}})).status,200);assert.equal(sent.email,'a@example.com');
  assert.equal((await request('/auth/verify',{method:'POST',body:{email:'a@example.com',code:'123456'}})).status,200);
});
test('approval is enforced for username and email login after credentials, without account enumeration',async t=>{
  const {request,db}=await fixture(t);db.privateBeta=true;
  for(const identifier of ['ada','A@example.com']){
    const bad=await request('/auth/login',{method:'POST',body:{identifier,password:'wrong1!'}});assert.equal(bad.status,401);assert.ok(!(await bad.text()).includes('private beta'));
    const denied=await request('/auth/login',{method:'POST',body:{identifier,password:'correct1!'}});assert.equal(denied.status,403);assert.equal(denied.headers.get('set-cookie'),null);
  }
  db.approved.add('a@example.com');assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}})).status,200);
});
test('removing approval denies existing sessions on every private endpoint without altering account data',async t=>{
  const {request,db}=await fixture(t);db.privateBeta=true;db.approved.add('a@example.com');assert.equal((await request('/state')).status,200);db.approved.clear();
  for(const [path,method,body] of [['/account','GET'],['/state','GET'],['/state','PUT',{data:blank(),revision:0}],['/activity','POST',{}],['/account/name','PATCH',{name:'Changed'}],['/account/password','POST',{}],['/account','DELETE',{confirmation:'delete'}]])assert.equal((await request(path,{method,body})).status,401);
  assert.equal(db.tables.account_state[0].revision,0);assert.equal(db.tables.profiles[0].name,'Ada');assert.equal(db.tables.app_sessions.length,0);
});
test('missing approval functions fail closed even if the old session function still accepts a cookie',async t=>{
  const {request,db}=await fixture(t);const rpc=db.rpc;db.rpc=async(name,args)=>['private_beta_enabled','email_access_allowed','user_access_allowed'].includes(name) ? {error:{message:'missing function'}}:rpc(name,args);
  for(const path of ['/account','/state','/auth/config'])assert.equal((await request(path)).status,503);
  assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}})).status,503);
});
test('account deletion requires a session, exact confirmation, trusted origin, and rate allowance',async t=>{
  const {request,db}=await fixture(t);let deleted=0;db.auth.admin.deleteUser=async()=>{deleted++;return {data:{}};};
  const remove=options=>request('/account',{method:'DELETE',body:{confirmation:'delete'},...options});
  assert.equal((await remove({cookie:false})).status,401);
  assert.equal((await remove({requestOrigin:'https://evil.example'})).status,403);
  for(const confirmation of [undefined,'DELETE',' delete','delete ',true])assert.equal((await remove({body:{confirmation}})).status,400);
  for(const currentPassword of [undefined,'wrong-password'])assert.equal((await remove({body:{confirmation:'delete',currentPassword}})).status,400);
  db.allowRate=false;assert.equal((await remove()).status,429);assert.equal(deleted,0);
});
test('account hard deletion uses the authenticated ID and clears the cookie only on success',async t=>{
  const {request,db}=await fixture(t);const calls=[];
  db.auth.admin.deleteUser=async(...args)=>{calls.push(args);return {error:{message:'private provider error'}};};
  const remove=()=>request('/account',{method:'DELETE',body:{confirmation:'delete',currentPassword:'correct1!',user_id:'B'}});
  const failed=await remove();assert.equal(failed.status,503);assert.equal(failed.headers.get('set-cookie'),null);assert.equal((await request('/account')).status,200);
  db.auth.admin.deleteUser=async(...args)=>{calls.push(args);return {data:{}};};
  const success=await remove();assert.equal(success.status,200);assert.match(success.headers.get('set-cookie'),/spiketail=;/);assert.deepEqual(calls,[['A',false],['A',false]]);
});
test('polling does not renew activity; explicit activity does',async t=>{const {request,db}=await fixture(t);db.tables.app_sessions[0].last_active=Date.now()-60000;const before=db.tables.app_sessions[0].last_active;assert.equal((await request('/state')).status,200);assert.equal(db.tables.app_sessions[0].last_active,before);await request('/activity',{method:'POST',body:{}});assert.ok(db.tables.app_sessions[0].last_active>before);});
test('account ID injection cannot read or write another account; stale revisions conflict',async t=>{const {request,db}=await fixture(t);const initial=await (await request('/state?user_id=B')).json();assert.equal(initial.data.theme,'Spiketail');assert.equal((await request('/state',{method:'PUT',body:{user_id:'B',revision:0,data:{...blank(),theme:'Water'}}})).status,200);assert.equal(db.tables.account_state[1].data.theme,'Fire');assert.equal((await request('/state',{method:'PUT',body:{revision:0,data:blank()}})).status,409);});
test('CSRF origin checks reject writes and all JSON is non-cacheable',async t=>{const {request}=await fixture(t);assert.equal((await request('/logout',{method:'POST',body:{},requestOrigin:'https://evil.example'})).status,403);assert.equal((await request('/state')).headers.get('cache-control'),'no-store');});
test('database rate limits fail closed',async t=>{const {request,db}=await fixture(t);db.allowRate=false;assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}})).status,429);db.rpc=async()=>({error:{message:'offline'}});assert.equal((await request('/state')).status,503);});
test('username login resolves server-side and issues a rotated secure cookie',async t=>{const {request,calls}=await fixture(t,{production:true});const r=await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'}});assert.equal(r.status,200);assert.deepEqual(calls[0],{email:'A@example.com',password:'correct1!'});const cookie=r.headers.get('set-cookie');assert.match(cookie,/__Host-spiketail=/);assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Strict/);assert.ok(!cookie.includes(token));});
test('unverified or invalid codes fail; verified signup establishes session',async t=>{const {request}=await fixture(t);assert.equal((await request('/auth/verify',{method:'POST',body:{email:'a@example.com',code:'000000'}})).status,401);assert.equal((await request('/auth/verify',{method:'POST',body:{email:'a@example.com',code:'123456'}})).status,200);});
test('logout revokes cookie server-side',async t=>{const {request}=await fixture(t);assert.equal((await request('/logout',{method:'POST',body:{}})).status,200);assert.equal((await request('/state')).status,401);});
test('email changes have no endpoint and invalid state cannot persist',async t=>{const {request}=await fixture(t);assert.equal((await request('/account/email',{method:'PATCH',body:{email:'other@example.com'}})).status,404);assert.equal((await request('/state',{method:'PUT',body:{revision:0,data:{...blank(),theme:'Invisible'}}})).status,400);});
test('password reset requires a valid code and revokes all application sessions',async t=>{const {request,db}=await fixture(t);const body={email:'a@example.com',code:'000000',password:'changed1!',passwordAgain:'changed1!'};assert.equal((await request('/auth/reset',{method:'POST',body})).status,401);assert.equal(db.tables.app_sessions.length,1);assert.equal((await request('/auth/reset',{method:'POST',body:{...body,code:'123456'}})).status,200);assert.equal(db.tables.app_sessions.length,0);});
test('username recovery responds generically and sends account data only to its email',async t=>{
  const {request,db,emails}=await fixture(t);const unknown=await (await request('/auth/recover',{method:'POST',body:{email:'unknown@example.com',kind:'username'}})).json();
  const rpc=db.rpc;db.rpc=async(name,args)=>name==='lookup_username_email' ? {data:[{username:'ada'}]}:rpc(name,args);
  const known=await (await request('/auth/recover',{method:'POST',body:{email:'ada@example.com',kind:'username'}})).json();
  assert.deepEqual(known,unknown);assert.deepEqual(emails,[{address:'unknown@example.com',username:undefined},{address:'ada@example.com',username:'ada'}]);assert.ok(!JSON.stringify(known).includes('ada'));
});
test('password changes require the current password and revoke all sessions on success',async t=>{
  const {request,db}=await fixture(t);const body={currentPassword:'wrong1!',password:'changed1!',passwordAgain:'changed1!'};
  assert.equal((await request('/account/password',{method:'POST',body})).status,400);assert.equal((await request('/account')).status,200);
  assert.equal((await request('/account/password',{method:'POST',body:{...body,currentPassword:'correct1!'}})).status,200);assert.equal(db.tables.app_sessions.length,0);
});
test('an unconfirmed account cannot get a login session',async t=>{
  const {request,user,db}=await fixture(t);user.email_confirmed_at=null;db.tables.app_sessions=[];
  assert.equal((await request('/auth/login',{method:'POST',body:{identifier:'ada',password:'correct1!'},cookie:false})).status,401);assert.equal(db.tables.app_sessions.length,0);
});
test('name changes are scoped and non-object JSON is rejected',async t=>{
  const {request,db}=await fixture(t);assert.equal((await request('/account/name',{method:'PATCH',body:{name:'New Ada',id:'B'}})).status,200);assert.equal(db.tables.profiles[0].name,'New Ada');assert.equal(db.tables.profiles[1].name,'Bob');
  assert.equal((await request('/auth/signup',{method:'POST',body:[]})).status,400);
});
test('signup service failures do not pretend that an email was sent',async t=>{
  const {request,auth}=await fixture(t);auth.signUp=async()=>({error:{status:500}});
  const r=await request('/auth/signup',{method:'POST',body:{name:'Ada',username:'ada',email:'ada@example.com',acceptedPolicies:true,emailAgain:'ada@example.com',password:'correct1!',passwordAgain:'correct1!'}});
  assert.equal(r.status,503);assert.ok(!(await r.text()).includes('has been emailed'));
});
test('signup shows safe actionable errors for upstream password policy and email limits',async t=>{
  const {request,auth}=await fixture(t);
  const body={name:'Ada',username:'ada',email:'ada@example.com',acceptedPolicies:true,emailAgain:'ada@example.com',password:'correct1!',passwordAgain:'correct1!'};
  auth.signUp=async()=>({error:{status:422,code:'weak_password',message:'private provider detail'}});
  const weak=await request('/auth/signup',{method:'POST',body});assert.equal(weak.status,400);const message=await weak.text();assert.match(message,/password rules/);assert.ok(!message.includes('private provider detail'));
  auth.resend=async()=>({error:{status:429,code:'over_email_send_rate_limit'}});
  const limited=await request('/auth/resend',{method:'POST',body:{email:body.email}});assert.equal(limited.status,429);assert.match(await limited.text(),/sending limit/);
});
test('permanent import dismissal survives an account save and stays account scoped',async t=>{
  const {request,db}=await fixture(t);
  const response=await request('/state',{method:'PUT',body:{revision:0,data:{...blank(),importDismissed:true}}});assert.equal(response.status,200);
  const saved=await (await request('/state')).json();assert.equal(saved.data.importDismissed,true);
  assert.equal(db.tables.account_state[1].data.importDismissed,undefined);
});
test('recurrence and exceptions synchronize privately and malformed repeat rules cannot persist',async t=>{
  const {request,db}=await fixture(t);
  const event={id:'series',type:'event',title:'Meeting',date:'2026-10-26',start:'09:00',end:'10:00',global:false,repeat:'none',description:'',color:'Green',recurrence:makeRecurrence('daily','2026-10-26'),exceptions:{}};
  event.exceptions['2026-10-27']={...eventDetails(event),date:'2026-10-28',title:'Moved'};
  assert.equal((await request('/state',{method:'PUT',body:{revision:0,data:{...blank(),events:[event]}}})).status,200);
  const saved=await (await request('/state')).json();assert.equal(saved.data.events[0].exceptions['2026-10-27'].title,'Moved');assert.equal(db.tables.account_state[1].data.events.length,0);
  assert.equal((await request('/state',{method:'PUT',body:{revision:1,data:{...blank(),events:[{...event,recurrence:{...event.recurrence,interval:0}}]}}})).status,400);
});

test('daily reminder claims are tier-gated, account-isolated, once daily and do not renew sessions',async t=>{
  let instant=new Date('2026-10-27T10:00:00Z');const {request,db}=await fixture(t,{now:()=>instant});
  const body={timeZone:'America/Chicago',user_id:'B'};
  assert.equal((await request('/brief/claim',{method:'POST',body,cookie:false})).status,401);
  assert.equal((await request('/brief/claim',{method:'POST',body})).status,403);
  assert.equal((await request('/admin/agenda-metrics')).status,403);
  db.owner='A';const active=db.tables.app_sessions[0].last_active;
  assert.deepEqual(await (await request('/brief/claim',{method:'POST',body})).json(),{day:'2026-10-27',show:true});
  assert.equal((await (await request('/brief/claim',{method:'POST',body})).json()).show,false);
  assert.equal(db.tables.daily_briefs[0].user_id,'A');assert.equal(db.tables.account_state[0].revision,0);
  assert.equal((await request('/brief/action',{method:'POST',body:{...body,day:'2026-10-27',action:'dismissed'}})).status,200);
  assert.equal((await (await request('/brief?timeZone=America%2FChicago')).json()).status,'dismissed');
  assert.equal(db.tables.app_sessions[0].last_active,active);
  assert.equal((await request('/brief/action',{method:'POST',body:{...body,day:'2026-10-26',action:'reviewed'}})).status,400);
  assert.equal((await request('/brief/claim',{method:'POST',body:{timeZone:'bad'}})).status,400);
  instant=new Date('2026-10-28T08:59:00Z');assert.equal((await (await request('/brief/claim',{method:'POST',body})).json()).show,false);
  instant=new Date('2026-10-28T09:00:00Z');assert.equal((await (await request('/brief/claim',{method:'POST',body})).json()).show,true);
  instant=new Date('2026-10-29T23:00:00Z');assert.equal((await (await request('/brief/claim',{method:'POST',body})).json()).show,false);
  instant=new Date('2026-10-29T12:00:00Z');db.tables.account_state[0].data.preferences={agenda:{bannerEnabled:false}};
  assert.equal((await (await request('/brief/claim',{method:'POST',body})).json()).show,false);
  assert.equal((await request('/admin/agenda-metrics')).status,200);
  await request('/admin/preview',{method:'POST',body:{tier:'free'}});
  assert.equal((await request('/state',{method:'PUT',body:{revision:0,data:{...blank(),preferences:{agenda:{bannerEnabled:true}}}}})).status,403);
});

test('legacy duplicate theme names repair during scoped sync and new duplicates are rejected',async t=>{
  const {request,db}=await fixture(t);db.owner='A';
  const theme={id:'custom:first',name:'Night garden',primary:'Metal',secondary:'Forest'};
  db.tables.account_state[0].data={...blank(),theme:'custom:second',customThemes:[theme,{...theme,id:'custom:second',name:' night GARDEN '}]};
  const row=await (await request('/state')).json();assert.equal(row.revision,1);assert.equal(row.data.customThemes[1].name,'night GARDEN (2)');assert.equal(row.data.theme,'custom:second');assert.equal(db.tables.account_state[1].revision,0);
  assert.equal((await request('/state',{method:'PUT',body:{revision:0,data:row.data}})).status,409);
  assert.equal((await request('/state',{method:'PUT',body:{revision:1,data:{...row.data,customThemes:[theme,{...theme,id:'custom:second'}]}}})).status,400);
});

test('production notification worker has a narrow Supabase policy while API connections stay self-only',async t=>{
  const {baseUrl,request}=await fixture(t);
  const worker=await fetch(baseUrl+'/reminder-sw.js');assert.equal(worker.status,200);assert.match(worker.headers.get('content-security-policy'),/connect-src 'self' https:\/\/example\.supabase\.co;/);assert.equal(worker.headers.get('cache-control'),'no-cache');assert.match(await worker.text(),/verificationUrl/);
  const account=await request('/account');assert.match(account.headers.get('content-security-policy'),/connect-src 'self'(;|$)/);assert.equal(account.headers.get('content-security-policy').includes('supabase.co'),false);
});
