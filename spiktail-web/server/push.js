import webpush from 'web-push';
import { createDeviceTicket } from './reminder-tickets.js';
export function pushSender(env){
  if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY||!env.VAPID_SUBJECT)return null;
  const vapidDetails={publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY,subject:env.VAPID_SUBJECT};
  return async(subscription,event,{id='spiketail-test',hideDetails=true,deviceId=null,sessionHash=null}={})=>{
    const payload={id,title:hideDetails?'Spiketail reminder':event.title,body:hideDetails?'An event reminder is ready. Open Spiketail to view it.':`${event.date} · ${event.start} (${event.timeZone})`,date:event.date,eventId:event.eventId,deviceId,expiresAt:Date.parse(event.due)+300000};
    if(deviceId){
      const base=new URL(env.SUPABASE_URL);if(base.protocol!=='https:'||!base.hostname.endsWith('.supabase.co'))throw new Error('Configure the hosted Supabase URL for device verification.');
      payload.verificationUrl=`${base.origin}/functions/v1/spiketail-reminders/device-status`;
      payload.ticket=createDeviceTicket({deviceId,sessionHash,id,expiresAt:payload.expiresAt},env.VAPID_PRIVATE_KEY);
    }
    await webpush.sendNotification(subscription,JSON.stringify(payload),{vapidDetails,TTL:Math.max(0,Math.min(300,Math.floor((payload.expiresAt-Date.now())/1000))),timeout:10000,urgency:'normal',topic:id.slice(0,32)});
  };
}
