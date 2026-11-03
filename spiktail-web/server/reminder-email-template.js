const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function readableDate(value){
  const date=new Date(`${value}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(+date)?date.toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'}):String(value??'');
}
function readableTime(value){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return String(value??'');
  const [hour,minute]=value.split(':').map(Number);
  return `${hour%12||12}:${String(minute).padStart(2,'0')} ${hour<12?'AM':'PM'}`;
}
export function renderReminderEmail(event,appOrigin){
  const url=new URL(appOrigin);if(!['https:','http:'].includes(url.protocol))throw new Error('Use an HTTP(S) application origin.');
  const origin=url.origin,openUrl=`${origin}/?reminderDate=${encodeURIComponent(event.date)}`,settingsUrl=`${origin}/settings?section=notifications`;
  const date=readableDate(event.date),time=readableTime(event.start)+(event.end?` – ${readableTime(event.end)}${event.endNextDay?' (next day)':''}`:'');
  const reminder=Number.isInteger(event.minutes)?event.minutes===0?(event.kind==='task'?'At your chosen time':'At event start'):event.minutes%1440===0?`${event.minutes/1440} ${event.minutes===1440?'day':'days'} before`:event.minutes%60===0?`${event.minutes/60} ${event.minutes===60?'hour':'hours'} before`:`${event.minutes} minutes before`:'';
  const label=event.kind==='task'?'Task reminder':'Event reminder';
  const title=escapeHtml(event.title),safeDate=escapeHtml(date),safeTime=escapeHtml(time),zone=escapeHtml(event.timeZone),safeReminder=escapeHtml(reminder);
  const text=`Spiketail · ${label}\n\n${event.title}\n${date}\n${time}\n${event.timeZone}${reminder?'\nReminder: '+reminder:''}\n\nOpen Spiketail: ${openUrl}\n\nYou received this because email reminders are enabled in your account.\nManage email reminders: ${settingsUrl}`;
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Spiketail ${label.toLowerCase()}</title></head>
<body style="margin:0;padding:0;background-color:#131314;color:#e5ece7;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;opacity:0;mso-hide:all;">${title} · ${safeDate} · ${safeTime}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#131314"><tr><td align="center" style="padding:40px 16px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1a211c" style="width:100%;max-width:560px;border:1px solid #71887a;border-radius:16px;">
<tr><td style="padding:30px 28px 24px;border-bottom:1px solid #71887a;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:10px;"><img src="${escapeHtml(origin)}/pwa-192.png" alt="" width="36" height="36" style="display:block;border:0;border-radius:8px;"></td><td style="font-size:27px;line-height:36px;font-weight:bold;color:#a5d9bd;">Spiketail</td></tr></table>
<p style="margin:10px 0 0;font-size:13px;line-height:20px;color:#b0c3b7;">Calm the daily buzz.</p></td></tr>
<tr><td style="padding:30px 28px 28px;">
<p style="margin:0 0 12px;color:#a5d9bd;font-size:11px;line-height:18px;font-weight:bold;letter-spacing:1.6px;">${label.toUpperCase()}</p>
<h1 style="margin:0 0 24px;color:#e5ece7;font-size:28px;line-height:36px;font-weight:bold;overflow-wrap:anywhere;word-break:break-word;">${title}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#202923" style="border-left:3px solid #a5d9bd;border-radius:8px;"><tr><td style="padding:20px;">
<p style="margin:0 0 8px;color:#e5ece7;font-size:16px;line-height:24px;font-weight:bold;">${safeDate}</p>
<p style="margin:0;color:#e5ece7;font-size:19px;line-height:28px;">${safeTime}</p>
<p style="margin:6px 0 0;color:#b0c3b7;font-size:12px;line-height:20px;overflow-wrap:anywhere;">${zone}</p>
${reminder?`<p style="margin:14px 0 0;padding-top:12px;border-top:1px solid #71887a;color:#b0c3b7;font-size:13px;line-height:20px;">Reminder · ${safeReminder}</p>`:''}
</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:26px;"><tr><td align="center" bgcolor="#a5d9bd" style="border-radius:8px;"><a href="${escapeHtml(openUrl)}" style="display:inline-block;padding:14px 24px;color:#183323;font-size:15px;line-height:22px;font-weight:bold;text-decoration:none;border:1px solid #a5d9bd;border-radius:8px;">Open Spiketail</a></td></tr></table>
<p style="margin:16px 0 0;color:#b0c3b7;font-size:13px;line-height:21px;">Open your calendar to see the rest of your day.</p>
</td></tr>
<tr><td style="padding:22px 28px;border-top:1px solid #71887a;"><p style="margin:0 0 9px;color:#b0c3b7;font-size:12px;line-height:20px;">You received this because email reminders are enabled in your account.</p><a href="${escapeHtml(settingsUrl)}" style="color:#a5d9bd;font-size:12px;line-height:20px;text-decoration:underline;">Manage email reminders</a></td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  return {html,text};
}
