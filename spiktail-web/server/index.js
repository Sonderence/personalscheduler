import { pushSender } from './push.js';
import { serveNotificationWorker } from './reminder-common.js';
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createApp } from './app.js';

for (const name of ['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','APP_ORIGIN','RATE_LIMIT_SECRET','RESEND_API_KEY','MAIL_FROM']) {
  if (!process.env[name]) throw new Error(`Missing server configuration: ${name}`);
}
if (process.env.RATE_LIMIT_SECRET.length < 32) throw new Error('RATE_LIMIT_SECRET requires at least 32 random characters.');
const production=process.env.NODE_ENV === 'production';
const origin=new URL(process.env.APP_ORIGIN).origin;
if(production && !origin.startsWith('https://')) throw new Error('Production requires HTTPS.');
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const authClient=()=>createClient(process.env.SUPABASE_URL,process.env.SUPABASE_ANON_KEY,options);
const accessConfig=await db.rpc('private_beta_enabled');
if(accessConfig.error || typeof accessConfig.data !== 'boolean')throw new Error('Private-beta access configuration is unavailable. Apply supabase/migrations/202610250002_private_beta.sql before starting this server.');
const tierConfig=await db.rpc('account_access',{p_user:'00000000-0000-0000-0000-000000000000',p_preview:null});
if(tierConfig.error || tierConfig.data?.role!=='member')throw new Error('Tier configuration unavailable. Apply supabase/migrations/202610270001_admin_tiers.sql before starting this server.');
const themeConfig=await db.rpc('valid_theme_state',{p_data:{events:[],tasks:[],history:[],theme:'Spiketail'}});
if(themeConfig.error || themeConfig.data!==true)throw new Error('Theme preferences configuration unavailable. Apply supabase/migrations/202610270002_theme_preferences.sql before starting this server.');
const agendaConfig=await db.from('daily_briefs').select('user_id').limit(0);
if(agendaConfig.error)throw new Error('Daily agenda configuration unavailable. Apply supabase/migrations/202610270003_daily_agenda.sql before starting this server.');
async function sendUsername(address,username) {
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify({from:process.env.MAIL_FROM,to:address,subject:'Your Spiketail username',
      text:username ? `Your Spiketail username is ${username}. If you did not request this email, you can ignore it.` : 'No confirmed Spiketail account was found for this email. If you did not request this email, you can ignore it.'}),
    signal:AbortSignal.timeout(10000)
  });
  if(!response.ok) throw new Error('Recovery email could not be sent.');
}
const remindersEnabled=process.env.REMINDERS_ENABLED==='true';
const sendPush=remindersEnabled?pushSender(process.env):null;
if(remindersEnabled){
  const check=await db.from('reminder_settings').select('user_id').limit(0);
  if(check.error)throw new Error('Apply supabase/migrations/202611020001_event_reminders.sql before enabling reminders.');
  if(!sendPush)throw new Error('Configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT to enable device notifications.');
}
const app=createApp({db,authClient,origin,production,rateSecret:process.env.RATE_LIMIT_SECRET,sendUsername,
  remindersEnabled,pushPublicKey:sendPush?process.env.VAPID_PUBLIC_KEY:null,
  sendTestPush:sendPush?subscription=>sendPush(subscription,{title:"Spiketail test notification",date:new Date().toISOString().slice(0,10),start:"",timeZone:"UTC",due:new Date().toISOString()},{hideDetails:false}):null,
  trustProxy:process.env.TRUST_PROXY_HOPS ? Number(process.env.TRUST_PROXY_HOPS) : false});
const dist=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
app.get(['/about','/about/'],(req,res)=>res.sendFile(path.join(dist,'about/index.html')));
app.get(['/support','/support/'],(req,res)=>res.sendFile(path.join(dist,'support/index.html')));
app.get(['/try','/try/'],(req,res)=>{res.set('X-Robots-Tag','noindex, follow');res.sendFile(path.join(dist,'try/index.html'));});
// Only this worker may contact Supabase; page/API policies remain self-only.
serveNotificationWorker(app,{file:path.join(dist,'reminder-sw.js'),projectUrl:process.env.SUPABASE_URL});
app.use(express.static(dist,{index:false}));
app.get('/{*path}',(req,res)=>res.sendFile(path.join(dist,'index.html')));
app.listen(Number(process.env.PORT || 3001),'0.0.0.0',()=>console.log('Spiketail server ready.'));
