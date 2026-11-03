import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeOwnerEmail } from '../server/reminder-email-probe.js';
import { emailSender } from '../server/reminder-email.js';
const now=new Date('2026-11-02T23:20:00Z');
function fixture(){
  const calls=[],sent=[];
  const state={rate:true,ownerRole:'admin',optedIn:true,enabled:true};
  const db={async rpc(name,args){calls.push({name,args});if(name==='take_rate')return {data:state.rate};if(name==='account_access')return {data:{role:args.p_user==='owner'?state.ownerRole:'member'}};if(name==='reminder_accounts')return {data:[{user_id:'member',email:'member@example.com',settings:{email:true}},{user_id:'owner',email:'owner@example.com',settings:{email:state.optedIn,enabled:state.enabled,timeZone:'America/Chicago'}}]};throw new Error('Unexpected query');}};
  return {state,calls,sent,options:{db,now,sendEmail:async(...args)=>sent.push(args)}};
}
test('owner-only probe never chooses an ordinary member or a request-supplied recipient and respects free budgets',async()=>{
  const f=fixture();const result=await probeOwnerEmail({...f.options,recipient:'attacker@example.com'});assert.deepEqual(result,{ok:true,accepted:true});assert.equal(f.sent.length,1);assert.equal(f.sent[0][0],'owner@example.com');assert.ok(f.calls.filter(c=>c.name==='take_rate').some(c=>c.args.p_limit===50));assert.ok(f.calls.some(c=>c.name==='take_rate'&&c.args.p_limit===1000));assert.equal(JSON.stringify(result).includes('owner@example.com'),false);
  for(const patch of [{rate:false},{ownerRole:'member'},{optedIn:false},{enabled:false}]){const f=fixture();Object.assign(f.state,patch);assert.equal((await probeOwnerEmail(f.options)).ok,false);assert.equal(f.sent.length,0);}
});
test('owner probe returns a safe provider result without exposing credentials or recipient data',async()=>{
  const f=fixture();f.options.sendEmail=emailSender({APP_ORIGIN:'https://spiketailtasks.com',RESEND_API_KEY:'private-key',MAIL_FROM:'private@example.com'},async()=>Response.json({name:'validation_error',message:'API key is invalid private-key'},{status:401}));
  const result=await probeOwnerEmail(f.options);assert.equal(result.statusCode,401);assert.equal(result.reason,'invalid_api_key');assert.equal(JSON.stringify(result).includes('private-key'),false);assert.equal(JSON.stringify(result).includes('owner@example.com'),false);
});
