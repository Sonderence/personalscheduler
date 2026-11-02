import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function worker({allowed=true,hideDetails=true,offline=false}={}){
  const handlers={},shown=[],opened=[],requests=[];
  const self={location:{origin:'https://spiketailtasks.com'},addEventListener:(name,fn)=>{handlers[name]=fn;},registration:{showNotification:async(...args)=>shown.push(args),getNotifications:async()=>[]},clients:{matchAll:async()=>[],openWindow:async path=>opened.push(path)}};
  const context={self,URL,Date,AbortSignal,fetch:async(url,options)=>{requests.push({url,options});if(offline)throw new Error('offline');return {ok:true,json:async()=>({allowed,hideDetails})};}};
  vm.runInNewContext(await readFile(new URL('../public/reminder-sw.js',import.meta.url),'utf8'),context);
  async function push(patch={}){let done;handlers.push({data:{json:()=>({title:'Private title',body:'Private details',verificationUrl:'https://example.supabase.co/functions/v1/spiketail-reminders/device-status',ticket:'scoped-test-ticket',deviceId:'d'.repeat(64),id:'a'.repeat(64),date:'2026-11-02',expiresAt:Date.now()+60000,...patch})},waitUntil:p=>{done=p;}});await done;}
  return {push,handlers,shown,opened,requests};
}
test('service worker hides details and fails closed for revoked, expired or unverifiable delivery',async()=>{
  const live=await worker();await live.push();assert.equal(live.shown[0][0],'Spiketail reminder');assert.equal(JSON.stringify(live.shown).includes('Private'),false);
  const details=await worker({hideDetails:false});await details.push();assert.equal(details.shown[0][0],'Private title');
  for(const config of [{allowed:false},{offline:true}]){const w=await worker(config);await w.push();assert.equal(w.shown.length,0);}
  const expired=await worker();await expired.push({expiresAt:Date.now()-1});assert.equal(expired.shown.length,0);
});
test('notification clicks use a fixed same-origin calendar path and cannot redirect to supplied URLs',async()=>{
  const w=await worker();let done;
  w.handlers.notificationclick({notification:{close(){},data:{date:'https://evil.test'}},waitUntil:p=>{done=p;}});await done;assert.deepEqual(w.opened,['/']);
  w.handlers.notificationclick({notification:{close(){},data:{date:'2026-11-02'}},waitUntil:p=>{done=p;}});await done;assert.equal(w.opened[1],'/?reminderDate=2026-11-02');
});
test('background verification calls Supabase directly without Render cookies or arbitrary destinations',async()=>{
  const live=await worker();await live.push();assert.equal(live.requests[0].options.credentials,'omit');assert.equal(live.requests[0].options.headers.Authorization,'Bearer scoped-test-ticket');assert.equal(new URL(live.requests[0].url).hostname,'example.supabase.co');
  for(const verificationUrl of ['https://evil.test/functions/v1/spiketail-reminders/device-status','https://example.supabase.co:444/functions/v1/spiketail-reminders/device-status','https://example.supabase.co/functions/v1/spiketail-reminders/device-status?key=bad']){const w=await worker();await w.push({verificationUrl});assert.equal(w.requests.length,0);assert.equal(w.shown.length,0);}
});
