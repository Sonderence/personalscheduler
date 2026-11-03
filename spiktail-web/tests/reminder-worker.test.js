import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runReminders } from '../server/reminder-worker.js';
import { DEFAULT_REMINDER_SETTINGS } from '../shared/reminders.js';
import { emailSender } from '../server/reminder-email.js';

const instant=new Date('2026-11-02T15:50:00Z');
function fixture(){
  const event={id:'e',date:'2026-11-02',start:'16:00',end:'17:00',title:'Appointment',reminders:[{minutes:10,delivery:'both'}],reminderTimeZone:'UTC'};
  const a={user_id:'A',tier:'pro',email:'a@example.com',settings:{...DEFAULT_REMINDER_SETTINGS,enabled:true,inApp:true,device:true,email:true},data:{events:[event]}};
  const tables={account_state:[{user_id:'A',data:a.data}],reminder_settings:[{user_id:'A',settings:a.settings}],push_devices:[{id:'device',user_id:'A',session_hash:'session',subscription:{endpoint:'https://web.push.apple.com/test'}}],reminder_deliveries:[]};
  const sent=[],logs=[];
  const db={allowed:true,session:true,rate:true,beforeSend:null,tables,auth:{admin:{getUserById:async()=>({data:{user:{email:a.email,email_confirmed_at:'confirmed'}}})}},
    async rpc(name,args){
      if(name==='cleanup_reminders')return {data:null};
      if(name==='reminder_accounts')return {data:[a]};
      if(name==='claim_reminder_deliveries'){
        db.beforeSend?.();db.beforeSend=null;
        const jobs=tables.reminder_deliveries.filter(j=>j.channel!=='inApp'&&['pending','sending'].includes(j.status)&&(!j.available_at||Date.parse(j.available_at)<=+instant)&&j.attempts<4).slice(0,args.p_limit);
        for(const j of jobs)Object.assign(j,{status:'sending',lease:args.p_lease,attempts:j.attempts+1,available_at:new Date(+instant+120000).toISOString()});
        return {data:jobs.map(j=>({...j}))};
      }
      if(name==='user_access_allowed')return {data:db.allowed};
      if(name==='account_access')return {data:{tier:a.tier}};
      if(name==='check_app_session')return {data:db.session?[{user_id:'A'}]:[]};
      if(name==='take_rate')return {data:db.rate&&!(db.blockFreeBudget&&args.p_bucket.startsWith('reminder-email-free-'))};
      throw new Error('Unexpected RPC '+name);
    },
    from(table){let filters=[],operation='select',values,options;const q={select(){return q;},eq(k,v){filters.push([k,v]);return q;},update(v){operation='update';values=v;return q;},delete(){operation='delete';return q;},upsert(v,o){operation='upsert';values=v;options=o;return q;},maybeSingle(){return q.then(r=>({...r,data:r.data[0]||null}));},then(resolve,reject){return Promise.resolve().then(()=>{
      const rows=tables[table].filter(r=>filters.every(([k,v])=>r[k]===v));
      if(operation==='upsert')for(const row of values){const existing=tables[table].find(r=>r.id===row.id);if(!existing)tables[table].push({...row,status:'pending',attempts:0});else if(!options?.ignoreDuplicates)Object.assign(existing,row);}
      if(operation==='update')for(const r of rows)Object.assign(r,values);
      if(operation==='delete')tables[table]=tables[table].filter(r=>!rows.includes(r));
      return {data:rows.map(r=>({...r}))};
    }).then(resolve,reject);}};return q;}
  };
  const options={db,now:()=>instant,sendPush:async(...args)=>sent.push({channel:'device',args}),sendEmail:async(...args)=>sent.push({channel:'email',args}),log:value=>logs.push(value)};
  return {a,db,tables,sent,logs,options};
}

test('outbox sends independently of browser activity, deduplicates ticks, and leaves in-app jobs for visible clients',async()=>{
  const f=fixture();await runReminders(f.options);await runReminders(f.options);
  assert.deepEqual(f.sent.map(s=>s.channel).sort(),['device','email']);
  assert.equal(f.tables.reminder_deliveries.length,3);
  assert.equal(f.tables.reminder_deliveries.find(j=>j.channel==='inApp').status,'pending');
  assert.equal(f.logs.some(log=>log.includes('Appointment')||log.includes('example.com')),false);
});
test('outbox revalidates the latest event and approval before each delivery',async()=>{
  for(const change of [f=>{f.a.data.events=[];},f=>{f.db.allowed=false;},f=>{f.a.settings.enabled=false;},f=>{f.a.settings.email=false;f.a.settings.device=false;}]){
    const f=fixture();f.db.beforeSend=()=>change(f);await runReminders(f.options);assert.equal(f.sent.length,0);
    assert.equal(f.tables.reminder_deliveries.filter(j=>j.status==='cancelled').length,2);
  }
});
test('task reminders deduplicate ticks and revalidate completion, deletion and rescheduling before delivery',async()=>{
  const make=()=>{const f=fixture();f.a.data.events=[];f.a.data.tasks=[{id:'e',date:'2026-11-02',title:'Read proposal',global:false,repeat:'none',taskReminder:{time:'15:50',timeZone:'UTC',delivery:'both'}}];return f;};
  const normal=make();await runReminders(normal.options);await runReminders(normal.options);
  assert.deepEqual(normal.sent.map(s=>s.channel).sort(),['device','email']);
  assert.equal(normal.tables.reminder_deliveries.length,3);assert.equal(normal.sent[0].args[1].kind,'task');
  for(const change of [f=>{f.a.data.tasks=[];},f=>{f.a.data.tasks[0].done={'2026-11-02':true};},f=>{f.a.data.tasks[0].taskReminder.time='17:00';},f=>{f.a.settings.enabled=false;}]){
    const f=make();f.db.beforeSend=()=>change(f);await runReminders(f.options);assert.equal(f.sent.length,0);assert.equal(f.tables.reminder_deliveries.filter(j=>j.status==='cancelled').length,2);
  }
});

test('expired sessions cancel push without stopping opted-in account email',async()=>{
  const f=fixture();f.db.session=false;await runReminders(f.options);assert.deepEqual(f.sent.map(s=>s.channel),['email']);
});
test('transient provider failures retry with durable backoff and the same email idempotency key',async()=>{
  const f=fixture();f.options.sendEmail=async()=>{throw new Error('provider down');};await runReminders(f.options);
  const email=f.tables.reminder_deliveries.find(j=>j.channel==='email');assert.equal(email.status,'pending');assert.equal(email.attempts,1);assert.ok(Date.parse(email.available_at)>+instant);
  const id=email.id;email.available_at=instant.toISOString();f.options.sendEmail=async(_address,_event,key)=>{assert.equal(key,id);};await runReminders(f.options);assert.equal(email.status,'sent');assert.equal(email.attempts,2);
});
test('expired push subscriptions are removed; delivery throttles cannot send extra email or push',async()=>{
  const f=fixture();f.options.sendPush=async()=>{throw Object.assign(new Error('gone'),{statusCode:410});};await runReminders(f.options);assert.equal(f.tables.push_devices.length,0);
  const blocked=fixture();blocked.db.rate=false;await runReminders(blocked.options);assert.equal(blocked.sent.length,0);assert.equal(blocked.tables.reminder_deliveries.filter(j=>j.status==='failed').length,2);
});
test('the free project email budget stops reminder email without touching push or security mail',async()=>{
  const f=fixture();f.db.blockFreeBudget=true;await runReminders(f.options);assert.deepEqual(f.sent.map(s=>s.channel),['device']);assert.equal(f.tables.reminder_deliveries.find(j=>j.channel==='email').status,'failed');
});
test('permanent email provider refusal is recorded as failed with safe diagnostics instead of a later cancellation',async()=>{
  const f=fixture();f.options.sendEmail=emailSender({APP_ORIGIN:'https://spiketailtasks.com',MAIL_FROM:'private@example.com',RESEND_API_KEY:'private-test-key'},async()=>Response.json({name:'validation_error',message:'API key is invalid private-test-key'},{status:401}));
  await runReminders(f.options);const job=f.tables.reminder_deliveries.find(j=>j.channel==='email');assert.equal(job.status,'failed');assert.equal(job.attempts,1);
  const diagnostic=f.logs.map(s=>JSON.parse(s)).find(s=>s.reminders.error==='email_delivery_failed');assert.equal(diagnostic.reminders.statusCode,401);assert.equal(diagnostic.reminders.reason,'invalid_api_key');assert.equal(JSON.stringify(f.logs).includes('private-test-key'),false);
});
test('email failures before reaching the provider are also diagnosed without raw errors',async()=>{
  const f=fixture();f.db.auth.admin.getUserById=async()=>({error:{code:'42501',message:'private credentials'}});await runReminders(f.options);
  const diagnostic=f.logs.map(s=>JSON.parse(s)).find(s=>s.reminders.error==='email_job_failed');assert.equal(diagnostic.reminders.stage,'recipient_lookup');assert.equal(diagnostic.reminders.code,'42501');assert.equal(JSON.stringify(f.logs).includes('private credentials'),false);
});
