import { emailSender } from './reminder-email.js';
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { runReminders } from './reminder-worker.js';
import { pushSender } from './push.js';

for(const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','RESEND_API_KEY','MAIL_FROM','APP_ORIGIN','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT'])if(!process.env[key])throw new Error(`Missing worker configuration: ${key}`);
if(process.env.REMINDERS_ENABLED!=='true')throw new Error('Enable reminders only after applying the reminder migration.');
const origin=new URL(process.env.APP_ORIGIN).origin;
if(process.env.NODE_ENV==='production'&&!origin.startsWith('https://'))throw new Error('Production requires HTTPS.');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
await runReminders({db,sendPush:pushSender(process.env),sendEmail:emailSender(process.env)});
