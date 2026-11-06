import { checked } from './reminder-common.js';

const support='support@spiketailtasks.com';
const delivered=new Set(['delivered','opened','clicked']);
const failed=new Set(['bounced','complained','failed','suppressed','canceled']);
const day=value=>new Date(value).toISOString().slice(0,10)+' UTC';

function noticeMessage(job,origin){
  if(job.stage===4)return {
    subject:'Your Spiketail account has been suspended',
    text:`Your Spiketail account has been suspended after six months of inactivity. Your calendar and tasks can still be recovered. Contact ${support} by ${day(job.recovery_until)} from your account email to request recovery. Spiketail may permanently delete the account and saved data after the recovery window. Never send your password or a verification code by email.`
  };
  const subjects=['Your Spiketail account is nearing inactivity suspension','Spiketail inactivity warning: one week remaining','Spiketail inactivity warning: suspension approaching'];
  return {
    subject:subjects[job.stage-1],
    text:`Your Spiketail account is scheduled for suspension no earlier than ${day(job.suspension_at)} because it has been inactive. Sign in at ${origin}/ to keep your account active. After suspension, you will have 30 days to request recovery before permanent deletion. Contact ${support} if you need help.`
  };
}

export async function runRetention({db,env,fetchImpl=fetch,now=new Date()}){
  const mode=env.RETENTION_MODE||'report';
  if(!['report','suspend','purge'].includes(mode))throw new Error('Invalid retention mode.');
  const report=checked(await db.rpc('retention_report'));
  if(mode==='report')return {mode,report};
  const origin=new URL(env.APP_ORIGIN);
  if(origin.protocol!=='https:'||!env.RETENTION_RESEND_API_KEY||!env.MAIL_FROM)throw new Error('Retention mail is not configured.');
  const changes=checked(await db.rpc('retention_tick',{p_purge:mode==='purge'}));
  const jobs=checked(await db.rpc('claim_retention_notices'));
  const counts={sent:0,delivered:0,errors:0};
  const headers={Authorization:`Bearer ${env.RETENTION_RESEND_API_KEY}`,'Content-Type':'application/json'};
  for(const job of jobs){
    const scoped=query=>query.eq('user_id',job.user_id).eq('activity_at',job.activity_at).eq('stage',job.stage);
    try{
      const current=checked(await scoped(db.from('retention_notices').select('provider_id,delivered_at')).maybeSingle());
      if(!current||current.delivered_at)continue;
      if(current.provider_id){
        const response=await fetchImpl(`https://api.resend.com/emails/${encodeURIComponent(current.provider_id)}`,{headers,signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw new Error('Notice status unavailable.');
        const {last_event}=await response.json();
        if(delivered.has(last_event)){
          checked(await scoped(db.from('retention_notices').update({delivered_at:now.toISOString()})));
          counts.delivered++;
        }else if(failed.has(last_event)){
          checked(await scoped(db.from('retention_notices').update({next_attempt:'infinity'})));
          counts.errors++;
        }
        continue;
      }
      // Preserve the budget for login and recovery email on a small deployment.
      const budget=checked(await db.rpc('take_rate',{p_bucket:`retention-notices:${now.toISOString().slice(0,10)}`,p_limit:20,p_seconds:86400}));
      if(!budget)continue;
      const response=await fetchImpl('https://api.resend.com/emails',{
        method:'POST',signal:AbortSignal.timeout(5000),
        headers:{...headers,'Idempotency-Key':`retention/${job.user_id}/${job.activity_at}/${job.stage}`},
        body:JSON.stringify({from:env.MAIL_FROM,to:job.email,reply_to:support,...noticeMessage(job,origin.origin)})
      });
      if(!response.ok)throw new Error('Notice could not be sent.');
      const {id}=await response.json();
      if(typeof id!=='string'||!id)throw new Error('Notice identifier missing.');
      checked(await scoped(db.from('retention_notices').update({provider_id:id})));
      counts.sent++;
    }catch{counts.errors++;}
  }
  return {mode,report,changes,counts};
}
