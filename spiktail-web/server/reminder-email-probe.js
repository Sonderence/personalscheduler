import { randomUUID } from 'node:crypto';
import { checked } from './reminder-common.js';
import { safeEmailFailure } from './reminder-email.js';
import { zoneDay, zonedParts } from '../shared/reminders.js';

// Internal, cron-secret-authenticated diagnostic. It accepts no recipient/user
// from the request and can send only to the verified, opted-in sole app owner.
export async function probeOwnerEmail({db,sendEmail,now=new Date()}){
  if(!checked(await db.rpc('take_rate',{p_bucket:'owner-email-probe',p_limit:1,p_seconds:120})))return {ok:false,error:'probe_rate_limited'};
  let cursor=null,owner=null;
  for(;;){
    const accounts=checked(await db.rpc('reminder_accounts',{p_after:cursor}));
    for(const account of accounts){
      const access=checked(await db.rpc('account_access',{p_user:account.user_id,p_preview:null}));
      if(access.role==='admin'&&account.settings.enabled!==false&&account.settings.email===true){owner=account;break;}
    }
    if(owner||accounts.length<100)break;cursor=accounts.at(-1).user_id;
  }
  if(!owner)return {ok:false,error:'verified_opted_in_owner_not_found'};
  const day=now.toISOString().slice(0,10);
  for(const [bucket,limit,seconds] of [[`reminder-email:${owner.user_id}`,60,3600],[`reminder-email-free-day:${day}`,50,86400],[`reminder-email-free-month:${day.slice(0,7)}`,1000,2764800]]){
    if(!checked(await db.rpc('take_rate',{p_bucket:bucket,p_limit:limit,p_seconds:seconds})))return {ok:false,error:'email_budget_reached'};
  }
  const timeZone=owner.settings.timeZone||'UTC',parts=zonedParts(now,timeZone);
  try{
    await sendEmail(owner.email,{title:'Spiketail email delivery test',date:zoneDay(now,timeZone),start:`${parts.hour}:${parts.minute}`,timeZone},`owner-probe-${randomUUID()}`);
    return {ok:true,accepted:true};
  }catch(error){return {ok:false,error:'email_delivery_failed',...safeEmailFailure(error)};}
}
