// Manual transport rehearsal. Never connects to Supabase or changes account data.
import { randomUUID } from 'node:crypto';
import { runRetention } from '../server/retention-worker.js';

const recipient=process.env.RETENTION_TEST_RECIPIENT?.trim();
const key=process.env.RETENTION_TEST_KEY?.trim();
if(!recipient||!key||!recipient.includes('@')){
  console.error('Enter your own recipient address and retention key using the documented PowerShell prompts.');
  process.exit(1);
}
const now=new Date();
const job={user_id:randomUUID(),activity_at:now.toISOString(),stage:1,email:recipient,suspension_at:new Date(now.getTime()+30*86400000).toISOString()};
const record={provider_id:null,delivered_at:null,next_attempt:null};
const db={
  async rpc(name,args){
    if(name==='retention_report')return {data:{warningEligible:1},error:null};
    if(name==='retention_tick'){
      if(args.p_purge)throw new Error('Purge prohibited in this rehearsal.');
      return {data:{suspended:0,purged:0},error:null};
    }
    if(name==='claim_retention_notices')return {data:[job],error:null};
    if(name==='take_rate')return {data:true,error:null};
    throw new Error('Unexpected database operation.');
  },
  from(table){
    if(table!=='retention_notices')throw new Error('Unexpected table.');
    const query={
      eq(){return query;},select(){return query;},
      async maybeSingle(){return {data:{...record},error:null};},
      update(values){Object.assign(record,values);return query;},
      then(resolve,reject){return Promise.resolve({data:null,error:null}).then(resolve,reject);}
    };
    return query;
  }
};
let sends=0,lastStatus;
const fetchImpl=async(url,options)=>{
  if(options.method==='POST'){
    if(url!=='https://api.resend.com/emails'||++sends>1)throw new Error('Unexpected send.');
    const body=JSON.parse(options.body);
    if(body.to!==recipient)throw new Error('Unexpected recipient.');
    body.subject='[TEST ONLY] '+body.subject;
    body.text='DELIVERY REHEARSAL ONLY. Your real account is not scheduled for suspension or deletion by this test. The example below uses disposable test data.\n\n'+body.text;
    return fetch(url,{...options,body:JSON.stringify(body)});
  }
  if(!record.provider_id||url!==`https://api.resend.com/emails/${encodeURIComponent(record.provider_id)}`)throw new Error('Unexpected status request.');
  const response=await fetch(url,options);
  if(response.ok)lastStatus=(await response.clone().json()).last_event;
  return response;
};
const env={RETENTION_MODE:'suspend',APP_ORIGIN:'https://spiketailtasks.com',MAIL_FROM:'Spiketail <notifications@spiketailtasks.com>',RETENTION_RESEND_API_KEY:key};
try{
  const sent=await runRetention({db,env,fetchImpl});
  if(sent.counts.sent!==1)throw new Error('Send failed.');
  console.log('One TEST ONLY warning accepted. Checking delivery for up to one minute.');
  for(let attempt=0;attempt<12;attempt++){
    await new Promise(resolve=>setTimeout(resolve,5000));
    const result=await runRetention({db,env,fetchImpl});
    if(result.counts.delivered===1){console.log('PASS: the retention worker retrieved delivery confirmation. No production database was accessed.');process.exitCode=0;break;}
    if(record.next_attempt==='infinity')throw new Error('Terminal delivery failure.');
    if(attempt===11){console.log('PENDING: delivery not confirmed within one minute. Review the TEST ONLY message in Resend.');process.exitCode=2;}
  }
}catch{
  console.error('FAIL: worker send or delivery check did not complete. Review the TEST ONLY message in Resend.');
  if(lastStatus)console.error('Provider status:',lastStatus);
  process.exitCode=1;
}finally{
  delete process.env.RETENTION_TEST_KEY;
  delete process.env.RETENTION_TEST_RECIPIENT;
}
