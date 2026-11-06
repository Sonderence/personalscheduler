import { installReminderRoutes } from './reminders.js';
import { validateReminderTier } from '../shared/reminders.js';
import { validateTagTier, tagClock } from '../shared/tags.js';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { createHash, randomBytes, createHmac } from 'node:crypto';
import { email, username, signup, passwordValid, text, requireValue, validateState } from '../shared/validation.js';
import { validateTierPreferences, repairThemeNames } from '../shared/preferences.js';
import { briefClock } from '../shared/agenda.js';
import { TIERS, themeAllowed, premiumTier } from '../shared/tiers.js';

export const hash = value => createHash('sha256').update(value).digest('hex');
export function createApp({ db, authClient, origin, production = false, rateSecret, sendUsername, pushPublicKey, sendTestPush, remindersEnabled = false, trustProxy = false, now = ()=>new Date() }) {
  const app = express();
  const cookie = production ? '__Host-spiketail' : 'spiketail';
  const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'style-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:'], 'connect-src': ["'self'"] } } }));
  app.use('/api', (req,res,next) => {
    res.set('Cache-Control','no-store');
    // No CORS: exact Origin and JSON required for every state-changing request.
    if (req.method !== 'GET' && (req.headers.origin !== origin || !req.is('application/json'))) return res.status(403).json({error:'Request origin or content type rejected.'});
    next();
  });
  app.use(express.json({limit:'4mb'}));
  app.use(cookieParser());
  app.use('/api',(req,res,next)=>{
    if(req.method!=='GET' && (!req.body || Array.isArray(req.body) || typeof req.body!=='object'))return res.status(400).json({error:'A JSON object is required.'});
    next();
  });
  const checked = result => { if (result.error) throw Object.assign(new Error('Service unavailable. Please try again.'), {status:503}); return result.data; };
  async function rate(key, limit, seconds) {
    const bucket = createHmac('sha256',rateSecret).update(key).digest('hex');
    requireValue(checked(await db.rpc('take_rate',{p_bucket:bucket,p_limit:limit,p_seconds:seconds})), 'Too many attempts. Please try again later.',429);
  }
  app.use('/api', async (req,res,next) => {
    try { await rate(`all:${req.ip}`,600,60); next(); } catch(e) { next(e); }
  });
  async function authRate(req, limit = 10) {
    await rate(`auth-ip:${req.ip}`,30,900);
    const identifier = String(req.account || req.body.identifier || req.body.email || '').trim().toLowerCase().slice(0,254);
    await rate(`auth-id:${identifier}`,limit,900);
  }
  async function session(req,res,next) {
    try {
      const token = req.cookies[cookie];
      requireValue(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token), 'Please log in.',401);
      const rows = checked(await db.rpc('check_app_session',{p_hash:hash(token),p_touch:req.path === '/api/activity'}));
      requireValue(rows?.length === 1,'Session expired. Please log in.',401);
      req.account = rows[0].user_id;
      req.sessionHash = hash(token);
      // Also fail closed if the access migration/functions are unavailable.
      const allowed=checked(await db.rpc('user_access_allowed',{p_user:req.account}));
      if(allowed !== true){
        checked(await db.from('app_sessions').delete().eq('user_id',req.account));
        res.clearCookie(cookie,cookieOptions);
        requireValue(false,betaMessage,401);
      }
      req.access=checked(await db.rpc('account_access',{p_user:req.account,p_preview:rows[0].preview_tier || null}));
      requireValue(req.access && ['admin','member'].includes(req.access.role) && TIERS.includes(req.access.effectiveTier),'Account access unavailable.',503);
      next();
    } catch(e) { next(e); }
  }
  async function identity(identifier) {
    return checked(await db.rpc('login_identity',{p_identifier:identifier}))?.[0];
  }
  const betaMessage='Spiketail is in private beta. Only approved email addresses can access the app.';
  async function approvedEmail(address) {
    requireValue(checked(await db.rpc('email_access_allowed',{p_email:address})) === true,betaMessage,403);
  }
  function signupFailure(error,res) {
    const code=typeof error.code === 'string' && /^[a-z_]{1,80}$/.test(error.code) ? error.code : 'unknown_error';
    const messages={
      weak_password:'Supabase rejected the password. Its configured password rules may be stricter than the rules shown here.',
      email_address_invalid:'Supabase rejected the email address. Check the address and try again.',
      email_address_not_authorized:'Supabase is not authorized to email this address. Check the custom SMTP settings.',
      signup_disabled:'Signup is disabled in Supabase.',
      email_provider_disabled:'Email signup is disabled in Supabase.',
      captcha_failed:'Supabase requires CAPTCHA verification, but it is not configured in this app.',
      over_email_send_rate_limit:'The email sending limit has been reached. Wait before trying again.',
      over_request_rate_limit:'Too many signup requests. Wait before trying again.'
    };
    // Never log credentials, addresses, codes, or the provider's raw error text.
    console.error(`[Spiketail signup] status=${Number(error.status)||0} code=${code}`);
    return res.status(error.status===429 ? 429 : messages[code] ? 400 : 503).json({error:messages[code] || `Signup could not be completed (${code}). Check Supabase Auth logs for the cause.`});
  }
  async function establish(user,res,req,version) {
    requireValue(user?.email_confirmed_at,'Confirm your email before logging in.',401);
    if(checked(await db.rpc('user_access_allowed',{p_user:user.id})) !== true){
      const profile=checked(await db.from('profiles').select('suspended_at').eq('id',user.id).maybeSingle());
      requireValue(!profile?.suspended_at,'This account is suspended due to inactivity. Contact support@spiketailtasks.com to request recovery.',403);
      requireValue(false,betaMessage,403);
    }
    if (req.cookies[cookie]) checked(await db.from('app_sessions').delete().eq('token_hash',hash(req.cookies[cookie])));
    const token = randomBytes(32).toString('hex');
    requireValue(checked(await db.rpc('establish_app_session',{p_hash:hash(token),p_user:user.id,p_version:version})), 'Account credentials changed. Please log in again.',401);
    // Browser-session cookie; database is the authority for the inactivity deadline.
    res.cookie(cookie,token,cookieOptions);
    res.json({ok:true});
  }
  app.post('/api/auth/signup', async(req,res) => {
    await authRate(req);
    const input = signup(req.body);
    await approvedEmail(input.email);
    const client = authClient();
    const {error} = await client.auth.signUp({email:input.email,password:input.password,options:{data:{name:input.name,username:input.username,policy_acknowledgment:{version:'2026-11-06',at:now().toISOString()}}}});
    // Do not reveal whether a username/email already exists. The DB unique constraint arbitrates races.
    if (error && !['user_already_exists','email_exists'].includes(error.code)) return signupFailure(error,res);
    res.json({message:'If the details are available, a confirmation code has been emailed. Otherwise try another username or recover your account.'});
  });
  app.post('/api/auth/verify', async(req,res) => {
    await authRate(req);
    const address=email(req.body.email);
    await approvedEmail(address);
    const profile=await identity(address);
    requireValue(typeof req.body.code === 'string' && /^\d{6,10}$/.test(req.body.code),'Enter the emailed code.');
    const {data,error}=await authClient().auth.verifyOtp({email:address,token:req.body.code,type:'signup'});
    requireValue(!error && data.user && profile?.id===data.user.id,'Invalid or expired code.',401);
    await establish(data.user,res,req,profile.credential_version);
  });
  app.post('/api/auth/resend', async(req,res) => {
    await authRate(req,4);
    const address=email(req.body.email);
    await approvedEmail(address);
    const result = await authClient().auth.resend({type:'signup',email:address});
    if(result.error && !['user_not_found','email_not_confirmed'].includes(result.error.code)) return signupFailure(result.error,res);
    res.json({message:'If eligible, a new confirmation code has been sent.'});
  });
  app.post('/api/auth/login', async(req,res) => {
    await authRate(req);
    requireValue(text(req.body.identifier,1,254) && text(req.body.password,1,128),'Enter your login and password.');
    requireValue(passwordValid(req.body.password),'Invalid login or unconfirmed email.',401);
    const identifier=req.body.identifier.trim().toLowerCase();
    if(!identifier.includes('@'))username(identifier);
    const profile=await identity(identifier);
    const {data,error}=await authClient().auth.signInWithPassword({email:profile?.email || 'missing-user@invalid.example',password:req.body.password});
    requireValue(!error && data.user?.email_confirmed_at && profile?.id===data.user.id,'Invalid login or unconfirmed email.',401);
    await establish(data.user,res,req,profile.credential_version);
  });
  app.post('/api/auth/recover', async(req,res) => {
    await authRate(req,4);
    const address=email(req.body.email);
    await approvedEmail(address);
    requireValue(['username','password'].includes(req.body.kind));
    if(req.body.kind === 'password') {
      const result=await authClient().auth.resetPasswordForEmail(address);
      if(result.error && result.error.status >= 500) throw Object.assign(new Error('Email service unavailable.'),{status:503});
    } else {
      // Always queue the same provider request, including for unknown emails, to limit timing leaks.
      const {data,error}=await db.rpc('lookup_username_email',{p_email:address});
      checked({data,error});
      await sendUsername(address,data?.[0]?.username);
    }
    res.json({message:'If an eligible account exists, recovery instructions have been emailed.'});
  });
  app.post('/api/auth/reset', async(req,res) => {
    await authRate(req,5);
    const address=email(req.body.email);
    await approvedEmail(address);
    requireValue(passwordValid(req.body.password) && req.body.password === req.body.passwordAgain,'Passwords must match and meet all requirements.');
    requireValue(typeof req.body.code === 'string' && /^\d{6,10}$/.test(req.body.code),'Enter the emailed code.');
    const {data,error}=await authClient().auth.verifyOtp({email:address,token:req.body.code,type:'recovery'});
    requireValue(!error && data.user,'Invalid or expired recovery code.',401);
    checked(await db.from('app_sessions').delete().eq('user_id',data.user.id));
    checked(await db.auth.admin.updateUserById(data.user.id,{password:req.body.password}));
    res.clearCookie(cookie,cookieOptions).json({message:'Password reset. Log in again on each device.'});
  });
  app.get('/api/auth/config',async(req,res) => {
    const privateBeta=checked(await db.rpc('private_beta_enabled'));
    requireValue(typeof privateBeta === 'boolean','Access configuration unavailable.',503);
    res.json({privateBeta});
  });
  app.get('/api/account',session,async(req,res) => {
    const profile=checked(await db.from('profiles').select('name,username').eq('id',req.account).single());
    res.json({...profile,...req.access});
  });
  function admin(req,res,next){try{requireValue(req.access.role==='admin','Administrator access required.',403);next();}catch(e){next(e);}}
  app.get('/api/admin',session,admin,(req,res)=>res.json(req.access));
  app.post('/api/admin/preview',session,admin,async(req,res)=>{
    requireValue(req.body.tier===null || TIERS.includes(req.body.tier),'Choose Free, Premium, or Pro.');
    // Keep preview limits separate from login/recovery; resetting to Pro is
    // always allowed within the standard API limit, even after preview throttling.
    if(req.body.tier!==null)await rate(`tier-preview:${req.account}`,60,60);
    const row=checked(await db.from('app_sessions').update({preview_tier:req.body.tier}).eq('token_hash',req.sessionHash).eq('user_id',req.account).select('preview_tier').maybeSingle());
    requireValue(row,'Session expired. Please log in.',401);
    res.json(checked(await db.rpc('account_access',{p_user:req.account,p_preview:row.preview_tier})));
  });
  function paid(req,res,next){try{requireValue(premiumTier(req.access.effectiveTier),'Daily agenda requires Premium or Pro.',403);next();}catch(e){next(e);}}
  function clock(zone){try{return briefClock(zone,now());}catch{requireValue(false,'Choose a valid time zone.');}}
  app.post('/api/brief/claim',session,paid,async(req,res)=>{
    const local=clock(req.body.timeZone);
    const current=checked(await db.from('account_state').select('data').eq('user_id',req.account).single());
    if(!local.eligible || current.data.preferences?.agenda?.bannerEnabled===false)return res.json({day:local.day,show:false});
    const show=checked(await db.rpc('claim_daily_brief',{p_user:req.account,p_day:local.day}));
    res.json({day:local.day,show:show===true});
  });
  app.get('/api/brief',session,paid,async(req,res)=>{
    const local=clock(req.query.timeZone);
    const row=checked(await db.from('daily_briefs').select('status').eq('user_id',req.account).eq('day',local.day).maybeSingle());
    res.json({day:local.day,status:row?.status||null});
  });
  app.post('/api/brief/action',session,paid,async(req,res)=>{
    const local=clock(req.body.timeZone);requireValue(req.body.day===local.day&&['reviewed','dismissed'].includes(req.body.action),'Invalid reminder action.');
    const row=checked(await db.from('daily_briefs').update({status:req.body.action}).eq('user_id',req.account).eq('day',local.day).select('status').maybeSingle());
    requireValue(row,'This reminder is no longer available.',409);res.json({ok:true});
  });
  app.get('/api/admin/agenda-metrics',session,admin,async(req,res)=>res.json(checked(await db.rpc('daily_brief_metrics'))));
  app.post('/api/activity',session,async(req,res) => {
    if(req.body.timeZone!==undefined){
      try{tagClock(now(),req.body.timeZone);}catch{requireValue(false,'Choose a valid time zone.');}
      checked(await db.from('account_state').update({task_time_zone:req.body.timeZone}).eq('user_id',req.account));
    }
    res.json({ok:true});
  });
  app.post('/api/logout',session,async(req,res) => {
    checked(await db.from('app_sessions').delete().eq('token_hash',req.sessionHash));
    res.clearCookie(cookie,cookieOptions).json({ok:true});
  });
  app.patch('/api/account/name',session,async(req,res) => {
    requireValue(text(req.body.name,1,80),'Name must be 1–80 characters.');
    checked(await db.from('profiles').update({name:req.body.name.trim()}).eq('id',req.account));
    res.json({ok:true});
  });
  app.delete('/api/account',session,async(req,res) => {
    await authRate(req,5);
    requireValue(req.access.role!=='admin','The owner account is protected from deletion. Use the documented ownership recovery process first.',409);
    requireValue(req.body.confirmation === 'delete','Type delete to confirm account deletion.');
    requireValue(text(req.body.currentPassword,1,128),'Enter your current password.');
    const {user}=checked(await db.auth.admin.getUserById(req.account));
    requireValue(user?.email,'Account could not be verified.',401);
    const {data,error}=await authClient().auth.signInWithPassword({email:user.email,password:req.body.currentPassword});
    requireValue(!error && data?.user?.id===req.account,'Current password is incorrect.',400);
    // Hard deletion cascades through profiles, account_state, and app_sessions.
    // Use only the authenticated identity; never accept a user ID from the browser.
    checked(await db.auth.admin.deleteUser(req.account,false));
    res.clearCookie(cookie,cookieOptions).json({ok:true});
  });
  app.post('/api/account/password',session,async(req,res) => {
    await authRate(req,5);
    requireValue(passwordValid(req.body.password) && req.body.password === req.body.passwordAgain,'Passwords must match and meet all requirements.');
    requireValue(text(req.body.currentPassword,1,128),'Enter your current password.');
    const user=checked(await db.auth.admin.getUserById(req.account)).user;
    const {error}=await authClient().auth.signInWithPassword({email:user.email,password:req.body.currentPassword});
    requireValue(!error,'Current password is incorrect.',400);
    checked(await db.from('app_sessions').delete().eq('user_id',req.account));
    checked(await db.auth.admin.updateUserById(req.account,{password:req.body.password}));
    res.clearCookie(cookie,cookieOptions).json({message:'Password changed. Log in again on each device.'});
  });
  installReminderRoutes(app,{db,session,rate,now,pushPublicKey,sendTestPush,enabled:remindersEnabled});
  app.get('/api/state',session,async(req,res) => {
    let row=checked(await db.from('account_state').select('data,revision').eq('user_id',req.account).single());
    const data=repairThemeNames(row.data);
    if(data!==row.data){
      // Preserve legacy themes and IDs; a conditional write cannot overwrite a concurrent edit.
      const repaired=checked(await db.from('account_state').update({data,revision:row.revision+1}).eq('user_id',req.account).eq('revision',row.revision).select('data,revision').maybeSingle());
      row=repaired||checked(await db.from('account_state').select('data,revision').eq('user_id',req.account).single());
    }
    res.json(row);
  });
  app.put('/api/state',session,async(req,res) => {
    let localNow;try{localNow=tagClock(now(),req.body.timeZone??'UTC');}catch{requireValue(false,'Choose a valid time zone.');}
    const data=validateState(req.body.data,localNow);
    requireValue(Number.isSafeInteger(req.body.revision) && req.body.revision >= 0,'Invalid revision.');
    const current=checked(await db.from('account_state').select('data,revision').eq('user_id',req.account).single());
    validateTierPreferences(data,current.data,req.access.effectiveTier,requireValue);
    validateTagTier(data,current.data,req.access.effectiveTier,requireValue);
    validateReminderTier(data,current.data,req.access.effectiveTier,requireValue);
    const ownsCustom=req.access.effectiveTier==='pro' && data.customThemes?.some(t=>t.id===data.theme);
    if(!ownsCustom && !themeAllowed(data.theme,req.access.effectiveTier)){
      // A Free preview can retain its owner's saved Fantasy preference without
      // displaying it or letting a Free account select a premium theme.
      requireValue(req.access.role==='admin' && current.data.theme===data.theme,'This theme requires Premium or Pro.',403);
    }
    const row=checked(await db.from('account_state').update({data,revision:req.body.revision+1,
      ...(req.body.timeZone===undefined?{}:{task_time_zone:req.body.timeZone})}).eq('user_id',req.account).eq('revision',req.body.revision).select('revision').maybeSingle());
    requireValue(row,'Another device changed this calendar. Resolve the conflict before saving.',409);
    res.json(row);
  });
  app.use('/api',(req,res) => res.status(404).json({error:'Not found.'}));
  // Express recognizes an error handler by its four-argument signature.
  app.use((err,req,res,_next) => {
    const status=err.status || 500;
    res.status(status).json({error:status < 500 ? err.message : 'Service unavailable. Please try again.'});
  });
  return app;
}
