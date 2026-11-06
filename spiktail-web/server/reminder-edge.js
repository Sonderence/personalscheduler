import { runReminders } from './reminder-worker.js';
import { pushSender } from './push.js';
import { emailSender } from './reminder-email.js';
import { secretMatches, sessionBinding, verifyDeviceTicket } from './reminder-tickets.js';
import { checked } from './reminder-common.js';
import { quietAt } from '../shared/reminders.js';
import { reminderServiceKey, safeFailure } from './reminder-diagnostics.js';
import { probeOwnerEmail } from './reminder-email-probe.js';
import { runRetention } from './retention-worker.js';

// A cron secret runs jobs; a five-minute device ticket only checks one device's
// revocation/privacy state. Neither credential grants calendar or account access.
export function createReminderEdgeHandler({env,createClient,run=runReminders,clock=Date.now,log=console.log,fetchImpl=fetch}){
  let db;
  function client(){return db??=createClient(env.SUPABASE_URL,reminderServiceKey(env),{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,options={})=>fetchImpl(url,{...options,signal:AbortSignal.timeout(10000)})}});}
  return async request=>{
    const origin=request.headers.get('origin'),path=new URL(request.url).pathname;
    const deviceRequest=path.endsWith('/spiketail-reminders/device-status');
    const cors=deviceRequest&&origin===env.APP_ORIGIN?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'authorization','Vary':'Origin'}:{};
    const json=(body,status=200)=>Response.json(body,{status,headers:{...cors,'Cache-Control':'no-store'}});
    if(origin&&origin!==env.APP_ORIGIN)return json({error:'Request rejected.'},403);
    if(request.method==='OPTIONS')return deviceRequest&&origin===env.APP_ORIGIN?new Response(null,{status:204,headers:cors}):json({error:'Request rejected.'},403);
    const bearer=request.headers.get('authorization')?.replace(/^Bearer /,'');
    if(deviceRequest){
      if(request.method!=='GET')return json({error:'Method not allowed.'},405);
      const ticket=verifyDeviceTicket(bearer,env.VAPID_PRIVATE_KEY,clock());
      if(!ticket)return json({error:'Unauthorized.'},401);
      if(env.REMINDERS_ENABLED!=='true')return json({allowed:false,hideDetails:true});
      try{
        const database=client();
        const device=checked(await database.from('push_devices').select('user_id,session_hash').eq('id',ticket.deviceId).maybeSingle());
        if(!device||sessionBinding(device.session_hash)!==ticket.binding)return json({allowed:false,hideDetails:true});
        const sessions=checked(await database.rpc('check_app_session',{p_hash:device.session_hash,p_touch:false}));
        const allowed=sessions.some(s=>s.user_id===device.user_id)&&checked(await database.rpc('user_access_allowed',{p_user:device.user_id}));
        if(!allowed)return json({allowed:false,hideDetails:true});
        const row=checked(await database.from('reminder_settings').select('settings').eq('user_id',device.user_id).maybeSingle());
        return json({allowed:Boolean(row?.settings.enabled!==false&&row?.settings.device&&!quietAt(clock(),row.settings)),hideDetails:row?.settings.hideDetails!==false});
      }catch{return json({error:'Reminder verification unavailable.'},503);}
    }
    const emailProbe=path.endsWith('/spiketail-reminders/email-check');
    const retention=path.endsWith('/spiketail-reminders/retention');
    if(!path.endsWith('/spiketail-reminders')&&!emailProbe&&!retention)return json({error:'Not found.'},404);
    if(request.method!=='POST')return json({error:'Method not allowed.'},405);
    if(!secretMatches(bearer,env.REMINDER_CRON_SECRET))return json({error:'Unauthorized.'},401);
    if(retention){
      try{
        const result=await runRetention({db:client(),env,fetchImpl,now:new Date(clock())});
        log(JSON.stringify({retention:result}));
        return json(result);
      }catch(error){
        log(JSON.stringify({retention:{error:'worker_failed',code:safeFailure(error)}}));
        return json({error:'Retention job failed.'},503);
      }
    }
    if(env.REMINDERS_ENABLED!=='true')return json({enabled:false});
    let stage='configuration';
    log(JSON.stringify({reminders:{status:'started',release:'diagnostics-v1'}}));
    try{
      const missing=['SUPABASE_URL','APP_ORIGIN','RESEND_API_KEY','MAIL_FROM','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT'].filter(key=>!env[key]);
      if(!reminderServiceKey(env))missing.push('SUPABASE_ADMIN_KEY');
      if(missing.length){log(JSON.stringify({reminders:{error:'missing_configuration',missing}}));return json({error:'Reminder configuration is incomplete.',missing},500);}
      if(new URL(env.APP_ORIGIN).protocol!=='https:')throw new Error('HTTPS required.');
      stage='database_client';
      const database=client();
      if(emailProbe){stage='owner_email_probe';return json(await probeOwnerEmail({db:database,sendEmail:emailSender(env,fetchImpl),now:new Date(clock())}));}
      stage='scheduler_throttle';
      if(!checked(await database.rpc('take_rate',{p_bucket:'reminder-worker-minute',p_limit:1,p_seconds:55})))return json({alreadyRunning:true},202);
      const deadline=clock()+45000;
      stage='delivery_setup';
      const sendPush=pushSender(env),sendEmail=emailSender(env,fetchImpl);
      stage='worker';
      const counts=await run({db:database,sendPush,sendEmail,now:()=>new Date(clock()),shouldStop:()=>clock()>=deadline,log,onStage:next=>{stage=next;}});
      return json({ok:true,counts});
    }catch(error){const diagnostic={error:'worker_failed',stage,code:safeFailure(error)};log(JSON.stringify({reminders:diagnostic}));return json({...diagnostic,message:'Reminder job failed. Check function logs for this stage/code.'},500);}
  };
}
