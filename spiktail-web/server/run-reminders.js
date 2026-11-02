import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { runReminders } from './reminder-worker.js';
import { pushSender } from './push.js';

for(const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','RESEND_API_KEY','MAIL_FROM','APP_ORIGIN','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT'])if(!process.env[key])throw new Error(`Missing worker configuration: ${key}`);
if(process.env.REMINDERS_ENABLED!=='true')throw new Error('Enable reminders only after applying the reminder migration.');
const origin=new URL(process.env.APP_ORIGIN).origin;
if(process.env.NODE_ENV==='production'&&!origin.startsWith('https://'))throw new Error('Production requires HTTPS.');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
async function sendEmail(address,event,id){
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`reminder/${id}`},body:JSON.stringify({from:process.env.MAIL_FROM,to:address,subject:'Your Spiketail event reminder',text:`${event.title}\n${event.date} at ${event.start} (${event.timeZone})\n\nOpen Spiketail: ${origin}/?reminderDate=${event.date}\n\nManage or turn off email reminders: ${origin}/settings?section=notifications`}),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('Reminder email delivery failed.');
}
await runReminders({db,sendPush:pushSender(process.env),sendEmail});
