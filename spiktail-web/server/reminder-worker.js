import { randomUUID } from 'node:crypto';
import { checked, deliveryId } from './reminder-common.js';
import { dueReminders } from '../shared/reminders.js';
import { safeEmailFailure } from './reminder-email.js';
import { safeFailure } from './reminder-diagnostics.js';

export async function runReminders({db,sendPush,sendEmail,now=()=>new Date(),log=console.log,shouldStop=()=>false,onStage=()=>{}}){
  const counts={queued:0,sent:0,cancelled:0,retried:0,failed:0};
  onStage('cleanup');checked(await db.rpc('cleanup_reminders'));
  let cursor=null;
  for(;;){
    if(shouldStop())throw new Error('Reminder worker time budget reached.');
    onStage('scan_accounts');const accounts=checked(await db.rpc('reminder_accounts',{p_after:cursor}));
    for(const a of accounts){
      onStage('load_devices');const devices=checked(await db.from('push_devices').select('id').eq('user_id',a.user_id));
      onStage('expand_events');
      const rows=dueReminders(a.data,a.settings,a.tier,now()).flatMap(r=>(r.channel==='device'?devices.map(d=>({...r,deviceId:d.id})):[r])).map(r=>({id:deliveryId(a.user_id,r,r.deviceId),user_id:a.user_id,channel:r.channel,payload:r,due_at:r.due}));
      onStage('queue_deliveries');for(let i=0;i<rows.length;i+=100){checked(await db.from('reminder_deliveries').upsert(rows.slice(i,i+100),{onConflict:'id',ignoreDuplicates:true}));counts.queued+=rows.slice(i,i+100).length;}
    }
    if(accounts.length<100)break;cursor=accounts.at(-1).user_id;
  }
  const lease=randomUUID();
  for(;;){
    if(shouldStop())throw new Error('Reminder worker time budget reached.');
    onStage('claim_deliveries');const jobs=checked(await db.rpc('claim_reminder_deliveries',{p_lease:lease,p_limit:5}));
    if(!jobs.length)break;
    for(const job of jobs){
      if(shouldStop())throw new Error('Reminder worker time budget reached.');
      let phase='validation';
      async function finish(status,extra={}){checked(await db.from('reminder_deliveries').update({status,lease:null,...extra}).eq('id',job.id).eq('lease',lease));}
      try{
        const allowed=checked(await db.rpc('user_access_allowed',{p_user:job.user_id}));
        const state=checked(await db.from('account_state').select('data').eq('user_id',job.user_id).maybeSingle());
        const preferences=checked(await db.from('reminder_settings').select('settings').eq('user_id',job.user_id).maybeSingle());
        const access=checked(await db.rpc('account_access',{p_user:job.user_id,p_preview:null}));
        const current=allowed&&state&&preferences?dueReminders(state.data,preferences.settings,access.tier,now()).find(r=>deliveryId(job.user_id,r,job.payload.deviceId)===job.id):null;
        if(!current){await finish('cancelled');counts.cancelled++;continue;}
        if(job.channel==='email'){
          phase='recipient_lookup';
          const user=checked(await db.auth.admin.getUserById(job.user_id)).user;
          if(!user?.email_confirmed_at){await finish('cancelled');counts.cancelled++;continue;}
          // Delivery throttles are independent of verification/recovery email limits.
          phase='email_budget';
          const permitted=checked(await db.rpc('take_rate',{p_bucket:`reminder-email:${job.user_id}`,p_limit:60,p_seconds:3600}));
          if(!permitted){await finish('failed');counts.failed++;continue;}
          const day=now().toISOString().slice(0,10),month=day.slice(0,7);
          const daily=checked(await db.rpc('take_rate',{p_bucket:`reminder-email-free-day:${day}`,p_limit:50,p_seconds:86400}));
          const monthly=daily&&checked(await db.rpc('take_rate',{p_bucket:`reminder-email-free-month:${month}`,p_limit:1000,p_seconds:2764800}));
          if(!daily||!monthly){await finish('failed');counts.failed++;continue;}
          phase='email_provider';await sendEmail(user.email,current,job.id);
        }else{
          const device=checked(await db.from('push_devices').select('subscription,session_hash').eq('id',job.payload.deviceId).eq('user_id',job.user_id).maybeSingle());
          const sessions=device?checked(await db.rpc('check_app_session',{p_hash:device.session_hash,p_touch:false})):[];
          if(!device||!sessions.some(s=>s.user_id===job.user_id)){await finish('cancelled');counts.cancelled++;continue;}
          const permitted=checked(await db.rpc('take_rate',{p_bucket:`reminder-push:${job.payload.deviceId}`,p_limit:120,p_seconds:3600}));
          if(!permitted){await finish('failed');counts.failed++;continue;}
          await sendPush(device.subscription,current,{id:job.id,hideDetails:preferences.settings.hideDetails!==false,deviceId:job.payload.deviceId,sessionHash:device.session_hash});
        }
        phase='store_result';await finish('sent',{delivered_at:now().toISOString()});counts.sent++;
      }catch(error){
        if(job.channel==='email'&&phase==='email_provider'){
          log(JSON.stringify({reminders:{error:'email_delivery_failed',...safeEmailFailure(error)}}));
          if(error.provider==='resend'&&error.retryable===false){await finish('failed');counts.failed++;continue;}
        }
        else if(job.channel==='email')log(JSON.stringify({reminders:{error:'email_job_failed',stage:phase,code:safeFailure(error)}}));
        if([404,410].includes(error.statusCode)&&job.channel==='device'){
          checked(await db.from('push_devices').delete().eq('id',job.payload.deviceId).eq('user_id',job.user_id));await finish('cancelled');counts.cancelled++;
        }else if(job.attempts>=4||+now()-Date.parse(job.due_at)>240000){await finish('failed');counts.failed++;}
        else {await finish('pending',{available_at:new Date(+now()+Math.min(60000,15000*2**job.attempts)).toISOString()});counts.retried++;}
      }
    }
  }
  // Counts only: never log addresses, event contents, push endpoints, or keys.
  log(JSON.stringify({reminders:counts}));return counts;
}
