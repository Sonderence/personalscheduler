import { createReminderEdgeHandler } from '../_shared/reminder-core.js';
import { createHmac, createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createECDH, randomBytes } from 'node:crypto';
import webpush from 'web-push';

const assert=(value:unknown)=>{if(!value)throw new Error('Runtime assertion failed');};
const instant=Date.parse('2026-11-02T16:00:00Z');
const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test-service-role-not-real',APP_ORIGIN:'https://spiketailtasks.com',REMINDERS_ENABLED:'true',REMINDER_CRON_SECRET:'c'.repeat(64),VAPID_PRIVATE_KEY:'k'.repeat(43),VAPID_PUBLIC_KEY:'p'.repeat(87),VAPID_SUBJECT:'https://spiketailtasks.com',RESEND_API_KEY:'test-not-real',MAIL_FROM:'Spiketail <reminders@example.com>'};

Deno.test('deployed bundle authenticates cron and executes the real worker in Deno',async()=>{
  let scans=0;
  const db={rpc(name:string){if(name==='take_rate')return Promise.resolve({data:true});if(name==='cleanup_reminders')return Promise.resolve({data:null});if(name==='reminder_accounts'){scans++;return Promise.resolve({data:[]});}if(name==='claim_reminder_deliveries')return Promise.resolve({data:[]});throw new Error('Unexpected database call');}};
  const handler=createReminderEdgeHandler({env,createClient:()=>db,clock:()=>instant,log:()=>{}});
  const request=(token:string)=>new Request(`${env.SUPABASE_URL}/functions/v1/spiketail-reminders`,{method:'POST',headers:{Authorization:'Bearer '+token}});
  assert((await handler(request('incorrect'))).status===401);assert(scans===0);
  const response=await handler(request(env.REMINDER_CRON_SECRET));assert(response.status===200);assert((await response.json()).ok);assert(scans===1);
});

Deno.test('deployed bundle verifies scoped device signatures without a Render connection',async()=>{
  const id='d'.repeat(64),session='test-session';
  const body=Buffer.from(JSON.stringify({deviceId:id,binding:createHash('sha256').update(session).digest('hex'),id:'a'.repeat(64),expiresAt:instant+60000})).toString('base64url');
  const token=body+'.'+createHmac('sha256',env.VAPID_PRIVATE_KEY).update(body).digest('base64url');
  const db={from(table:string){const q={select(){return q;},eq(){return q;},maybeSingle(){return Promise.resolve({data:table==='push_devices'?{user_id:'user',session_hash:session}:{settings:{device:true,hideDetails:true,quietEnabled:false}}});}};return q;},rpc(name:string){return Promise.resolve({data:name==='check_app_session'?[{user_id:'user'}]:true});}};
  const handler=createReminderEdgeHandler({env,createClient:()=>db,clock:()=>instant,log:()=>{}});
  const response=await handler(new Request(`${env.SUPABASE_URL}/functions/v1/spiketail-reminders/device-status`,{headers:{Origin:env.APP_ORIGIN,Authorization:'Bearer '+token}}));
  assert(response.status===200);assert((await response.json()).allowed===true);assert(response.headers.get('Access-Control-Allow-Origin')===env.APP_ORIGIN);
});

Deno.test('Web Push encryption and VAPID request signing work in Deno without sending a notification',()=>{
  const vapid=webpush.generateVAPIDKeys(),ecdh=createECDH('prime256v1');ecdh.generateKeys();
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/not-a-real-subscription',keys:{p256dh:ecdh.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
  const request=webpush.generateRequestDetails(subscription,JSON.stringify({title:'Runtime check'}),{vapidDetails:{subject:env.APP_ORIGIN,publicKey:vapid.publicKey,privateKey:vapid.privateKey},TTL:300});
  assert(request.body.length>0);assert(request.headers.Authorization.startsWith('vapid t='));assert(request.headers['Content-Encoding']==='aes128gcm');
});
