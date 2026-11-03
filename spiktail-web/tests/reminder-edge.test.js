import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReminderEdgeHandler } from '../server/reminder-edge.js';
import { createDeviceTicket, verifyDeviceTicket } from '../server/reminder-tickets.js';
import { notificationWorkerPolicy } from '../server/reminder-common.js';

const instant=Date.parse('2026-11-02T16:00:00Z');
const env={REMINDERS_ENABLED:'true',REMINDER_CRON_SECRET:'c'.repeat(64),VAPID_PRIVATE_KEY:'k'.repeat(43),VAPID_PUBLIC_KEY:'p'.repeat(87),VAPID_SUBJECT:'https://spiketailtasks.com',APP_ORIGIN:'https://spiketailtasks.com',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-only',MAIL_FROM:'reminders@example.com',RESEND_API_KEY:'test-only'};
const deviceId='d'.repeat(64),id='a'.repeat(64),sessionHash='current-session';
const ticket=()=>createDeviceTicket({deviceId,id,sessionHash,expiresAt:instant+60000},env.VAPID_PRIVATE_KEY);
function fixture(overrides={}){
  const state={reads:0,runs:0,allowed:true,active:true,device:true,settings:{device:true,hideDetails:true,quietEnabled:false},sessionHash,logs:[]};
  const db={from(table){state.reads++;const q={select(){return q;},eq(){return q;},maybeSingle(){return Promise.resolve({data:table==='push_devices'?state.device?{user_id:'A',session_hash:state.sessionHash}:null:{settings:state.settings}});}};return q;},rpc(name,args){state.reads++;if(name==='check_app_session'){assert.equal(args.p_touch,false);return Promise.resolve({data:state.active?[{user_id:'A'}]:[]});}return Promise.resolve({data:state.allowed});}};
  const handler=createReminderEdgeHandler({env:{...env,...overrides},createClient:(_url,key)=>{state.serviceKey=key;return db;},clock:()=>instant,log:s=>state.logs.push(s),run:async options=>{state.runs++;if(state.failure){options.onStage('scan_accounts');throw state.failure;}return {sent:1};}});
  async function request(path='',{token=env.REMINDER_CRON_SECRET,method=path?'GET':'POST',origin}={}){return handler(new Request(env.SUPABASE_URL+'/functions/v1/spiketail-reminders'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(origin?{Origin:origin}:{})}}));}
  return {state,request};
}
test('cron requires a strong exact secret, rejects browser misuse, and fails closed when disabled',async()=>{
  const {request,state}=fixture();
  for(const token of ['',env.SUPABASE_SERVICE_ROLE_KEY,'wrong',ticket()])assert.equal((await request('',{token})).status,401);
  assert.equal(state.reads,0);assert.equal(state.runs,0);
  assert.equal((await request('/email-check',{method:'POST',token:'wrong'})).status,401);assert.equal(state.reads,0);
  assert.equal((await request('',{origin:'https://evil.test'})).status,403);
  assert.equal((await request('',{method:'GET'})).status,405);
  assert.equal((await request()).status,200);assert.equal(state.runs,1);
  const disabled=fixture({REMINDERS_ENABLED:'false'});assert.deepEqual(await (await disabled.request()).json(),{enabled:false});assert.equal(disabled.state.reads,0);
});
test('device tickets expire, resist tampering and key rotation, and cannot run cron',()=>{
  assert.ok(verifyDeviceTicket(ticket(),env.VAPID_PRIVATE_KEY,instant));
  assert.equal(verifyDeviceTicket(ticket(),env.VAPID_PRIVATE_KEY,instant+60000),null);
  assert.equal(verifyDeviceTicket(ticket()+'x',env.VAPID_PRIVATE_KEY,instant),null);
  assert.equal(verifyDeviceTicket(ticket(),'r'.repeat(43),instant),null);
  assert.equal(verifyDeviceTicket(createDeviceTicket({deviceId,id,sessionHash,expiresAt:instant+300001},env.VAPID_PRIVATE_KEY),env.VAPID_PRIVATE_KEY,instant),null);
});
test('device verification checks the bound session, access, toggles and privacy without disclosing account data',async()=>{
  const {request,state}=fixture();
  const result=await request('/device-status',{token:ticket(),origin:env.APP_ORIGIN});
  assert.deepEqual(await result.json(),{allowed:true,hideDetails:true});assert.equal(result.headers.get('access-control-allow-origin'),env.APP_ORIGIN);
  for(const patch of [{active:false},{allowed:false},{device:false},{sessionHash:'new-sign-in'},{settings:{enabled:false,device:true,hideDetails:false,quietEnabled:false}},{settings:{device:false,hideDetails:false,quietEnabled:false}},{settings:{device:true,hideDetails:false,quietEnabled:true,timeZone:'UTC',quietStart:'15:00',quietEnd:'17:00'}}]){
    const f=fixture();Object.assign(f.state,patch);assert.equal((await (await f.request('/device-status',{token:ticket()})).json()).allowed,false);
  }
  assert.equal((await request('/device-status',{token:env.REMINDER_CRON_SECRET})).status,401);
  assert.equal(state.logs.length,0);
});
test('cross-origin device preflight is restricted to Spiketail; invalid tickets never query the database',async()=>{
  const {request,state}=fixture();
  assert.equal((await request('/device-status',{method:'OPTIONS',origin:env.APP_ORIGIN})).status,204);
  assert.equal((await request('/device-status',{method:'OPTIONS',origin:'https://evil.test'})).status,403);
  assert.equal((await request('/device-status',{token:'forged'})).status,401);assert.equal(state.reads,0);
});
test('only the notification worker permits connections to the exact hosted verification origin',()=>{
  const policy=notificationWorkerPolicy('https://example.supabase.co');
  assert.match(policy,/connect-src 'self' https:\/\/example\.supabase\.co;/);assert.equal(policy.includes('*'),false);
  for(const url of ['http://example.supabase.co','https://evil.test','https://example.supabase.co.evil.test','https://user:secret@example.supabase.co','https://example.supabase.co:444'])assert.throws(()=>notificationWorkerPolicy(url));
});
test('worker diagnostics expose only safe stages, allowlisted error codes and missing variable names',async()=>{
  const missing=fixture({MAIL_FROM:''});const response=await missing.request();assert.equal(response.status,500);assert.deepEqual((await response.json()).missing,['MAIL_FROM']);
  const failed=fixture();failed.state.failure=Object.assign(new Error('private-email@example.com private-secret-value'),{code:'42501',details:'sensitive details'});
  const result=await failed.request();const body=await result.json();assert.equal(body.stage,'scan_accounts');assert.equal(body.code,'42501');
  const emitted=JSON.stringify({body,logs:failed.state.logs});for(const secret of ['private-email','private-secret-value','sensitive details',env.SUPABASE_SERVICE_ROLE_KEY,env.REMINDER_CRON_SECRET])assert.equal(emitted.includes(secret),false);
  const unknown=fixture();unknown.state.failure=Object.assign(new Error('secret'),{code:'private-secret-value'});assert.equal((await (await unknown.request()).json()).code,'unclassified');
});
test('hosted modern admin keys are supported without requiring a legacy service-role variable',async()=>{
  const modern=fixture({SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_SECRET_KEYS:JSON.stringify({default:'modern-test-key'})});assert.equal((await modern.request()).status,200);assert.equal(modern.state.serviceKey,'modern-test-key');
  const legacy=fixture({SUPABASE_SECRET_KEYS:'malformed-json'});assert.equal((await legacy.request()).status,200);assert.equal(legacy.state.serviceKey,env.SUPABASE_SERVICE_ROLE_KEY);
});
