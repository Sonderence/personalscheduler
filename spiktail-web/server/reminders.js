import { createHash } from 'node:crypto';
import { DEFAULT_REMINDER_SETTINGS, dueReminders, validateReminderSettings } from '../shared/reminders.js';
import { requireValue } from '../shared/validation.js';
import { checked, deliveryId } from './reminder-common.js';
export { deliveryId } from './reminder-common.js';

export function validateSubscription(s){
  requireValue(s&&typeof s.endpoint==='string'&&s.endpoint.length<=2048,'Invalid push subscription.');
  let url;try{url=new URL(s.endpoint);}catch{requireValue(false,'Invalid push endpoint.');}
  const host=url.hostname;
  requireValue(url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&!url.hash&&
    (host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||/^[a-z0-9-]+\.push\.services\.mozilla\.com$/.test(host)||host==='web.push.apple.com'||/^[a-z0-9-]+\.push\.apple\.com$/.test(host)), 'Unsupported push service.');
  requireValue(s.keys&&/^[A-Za-z0-9_-]{87}$/.test(s.keys.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(s.keys.auth),'Invalid push encryption keys.');
  return {endpoint:url.href,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
export function installReminderRoutes(app,{db,session,rate,now,pushPublicKey,sendTestPush,enabled}){
  app.use('/api/reminders',session,(req,res,next)=>{
    if(!enabled){if(req.method==='GET'&&req.path==='/settings')return res.json({settings:null,pushPublicKey:null,deviceEnabled:false,configured:false});return res.status(503).json({error:'Event reminders have not been enabled by the project owner yet.'});}next();
  });
  app.get('/api/reminders/device-status',async(req,res)=>{
    requireValue(typeof req.query.id==='string'&&/^[a-f0-9]{64}$/.test(req.query.id),'Invalid device.');
    const row=checked(await db.from('push_devices').select('id').eq('id',req.query.id).eq('user_id',req.account).eq('session_hash',req.sessionHash).maybeSingle());
    const settings=checked(await db.from('reminder_settings').select('settings').eq('user_id',req.account).maybeSingle());
    res.json({allowed:Boolean(row&&settings?.settings.enabled!==false&&settings?.settings.device),hideDetails:settings?.settings.hideDetails!==false});
  });
  app.get('/api/reminders/settings',async(req,res)=>{
    const row=checked(await db.from('reminder_settings').select('settings').eq('user_id',req.account).maybeSingle());
    const device=checked(await db.from('push_devices').select('id').eq('user_id',req.account).eq('session_hash',req.sessionHash));
    res.json({settings:{...DEFAULT_REMINDER_SETTINGS,...row?.settings},pushPublicKey:pushPublicKey||null,deviceEnabled:device.length>0,configured:true,hasSavedSettings:Boolean(row)});
  });
  app.put('/api/reminders/settings',async(req,res)=>{
    await rate(`reminder-settings:${req.account}`,30,60);
    const current=checked(await db.from('reminder_settings').select('settings').eq('user_id',req.account).maybeSingle());
    const settings=validateReminderSettings(req.body.settings,req.access.effectiveTier,requireValue,current?.settings);
    checked(await db.from('reminder_settings').upsert({user_id:req.account,settings,updated_at:now().toISOString()}));
    res.json({settings});
  });
  app.post('/api/reminders/device',async(req,res)=>{
    await rate(`reminder-device:${req.account}`,10,60);requireValue(pushPublicKey,'Device notifications have not been configured.',503);
    const subscription=validateSubscription(req.body.subscription);
    const id=createHash('sha256').update(subscription.endpoint).digest('hex');
    // One registration per signed-in browser session; logout/password reset cascades it away.
    checked(await db.from('push_devices').delete().eq('user_id',req.account).eq('session_hash',req.sessionHash));
    checked(await db.from('push_devices').upsert({id,user_id:req.account,session_hash:req.sessionHash,subscription}));
    res.json({ok:true});
  });
  app.delete('/api/reminders/device',async(req,res)=>{
    checked(await db.from('push_devices').delete().eq('user_id',req.account).eq('session_hash',req.sessionHash));res.json({ok:true});
  });
  app.post('/api/reminders/test',async(req,res)=>{
    await rate(`reminder-test:${req.account}`,3,300);requireValue(sendTestPush,'Device notifications have not been configured.',503);
    const preferences=checked(await db.from('reminder_settings').select('settings').eq('user_id',req.account).maybeSingle());
    requireValue(preferences?.settings.enabled!==false,'Turn on event reminders before sending a test.');
    const rows=checked(await db.from('push_devices').select('subscription').eq('user_id',req.account).eq('session_hash',req.sessionHash));
    requireValue(rows.length,'Enable notifications on this device first.');
    await sendTestPush(rows[0].subscription);res.json({ok:true});
  });
  app.get('/api/reminders/inbox',async(req,res)=>{
    const preferences=checked(await db.from('reminder_settings').select('settings').eq('user_id',req.account).maybeSingle());
    if(preferences?.settings.enabled===false||!preferences?.settings.inApp)return res.json({reminders:[]});
    const {settings}=preferences;
    const {data}=checked(await db.from('account_state').select('data').eq('user_id',req.account).single());
    const current=dueReminders(data,settings,req.access.effectiveTier,now());
    const rows=checked(await db.rpc('claim_in_app_reminders',{p_user:req.account}));
    const reminders=rows.flatMap(row=>{const match=current.find(r=>deliveryId(req.account,r)===row.id);return match?[{...match,id:row.id}]:[];});
    res.json({reminders});
  });
  app.post('/api/reminders/dismiss',async(req,res)=>{
    requireValue(typeof req.body.id==='string'&&/^[a-f0-9]{64}$/.test(req.body.id),'Invalid reminder.');
    checked(await db.from('reminder_deliveries').update({dismissed_at:now().toISOString()}).eq('id',req.body.id).eq('user_id',req.account).eq('channel','inApp'));res.json({ok:true});
  });
}
