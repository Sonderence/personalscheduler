import { expandEvents } from './recurrence.js';
import { nextDate } from './calendar.js';

export const reminderLimit = tier => ({free:1,premium:3,pro:5})[tier] || 1;
export const paidReminders = tier => tier==='premium'||tier==='pro';
export const DEFAULT_REMINDER_SETTINGS = {enabled:true,inApp:false,device:false,email:false,hideDetails:true,timeZone:'UTC',quietEnabled:false,quietStart:'22:00',quietEnd:'07:00',defaults:[{minutes:10,delivery:'notification'}]};
const formatters=new Map();
function formatter(zone){if(!formatters.has(zone)){if(formatters.size>=128)formatters.delete(formatters.keys().next().value);formatters.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));}return formatters.get(zone);}
export function validZone(zone){try{return typeof zone==='string'&&zone.length<=100&&Boolean(new Intl.DateTimeFormat('en',{timeZone:zone}));}catch{return false;}}
export function validateReminders(list,check){
  check(Array.isArray(list)&&list.length<=5,'Use at most five reminders.');
  const times=new Set();
  for(const r of list){check(r&&Object.keys(r).every(k=>['minutes','delivery'].includes(k))&&Number.isInteger(r.minutes)&&r.minutes>=0&&r.minutes<=40320&&['notification','email','both'].includes(r.delivery)&&!times.has(r.minutes),'Use unique reminder times from the event start to four weeks before.');times.add(r.minutes);}
}
export function validateReminderSettings(value,tier,check,previous){
  check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>Object.hasOwn(DEFAULT_REMINDER_SETTINGS,k)),'Invalid notification settings.');
  const s={...DEFAULT_REMINDER_SETTINGS,...value};
  for(const key of ['enabled','inApp','device','email','hideDetails','quietEnabled'])check(typeof s[key]==='boolean','Invalid notification preference.');
  check(validZone(s.timeZone)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.quietStart)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.quietEnd),'Choose a valid time zone and quiet hours.');
  validateReminders(s.defaults,check);
  const keptDefaults=JSON.stringify(s.defaults)===JSON.stringify(previous?.defaults);
  check(keptDefaults||s.defaults.length<=reminderLimit(tier),'This plan has fewer reminder slots.',403);
  check(paidReminders(tier)||(!s.email||previous?.email===s.email)&&(keptDefaults||s.defaults.every(r=>r.delivery==='notification')),'Email reminders require Premium or Pro.',403);
  return s;
}
export function validateEventReminders(event,check){
  if(event.reminders!==undefined)validateReminders(event.reminders,check);
  check(!event.reminders?.length||validZone(event.reminderTimeZone),'Choose a reminder time zone.');
}
export function validateReminderTier(data,previous,tier,check){
  const checkEvent=(e,old)=>{
    if(JSON.stringify([e?.reminders,e?.reminderTimeZone])===JSON.stringify([old?.reminders,old?.reminderTimeZone]))return;
    const list=e?.reminders||[];
    check(list.length<=reminderLimit(tier),'This plan has fewer reminder slots.',403);
    check(paidReminders(tier)||list.every(r=>r.delivery==='notification'),'Email reminders require Premium or Pro.',403);
  };
  for(const e of data.events){const old=previous.events.find(x=>x.id===e.id);checkEvent(e,old);for(const [day,override] of Object.entries(e.exceptions||{}))if(override)checkEvent(override,old?.exceptions?.[day]||old);}
}
export function zonedParts(time,zone){return Object.fromEntries(formatter(zone).formatToParts(new Date(time)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));}
export function zoneDay(time,zone){const p=zonedParts(time,zone);return `${p.year}-${p.month}-${p.day}`;}
// Resolve wall time explicitly: earlier instant for a repeated time; skip a
// nonexistent spring-forward time rather than silently alerting at another time.
export function wallInstant(day,time,zone){
  const wall=Date.parse(`${day}T${time}:00Z`),offsets=new Set();
  for(const delta of [-86400000,0,86400000]){const t=wall+delta,p=zonedParts(t,zone);offsets.add(Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)-t);}
  const matches=[...offsets].map(offset=>wall-offset).filter(t=>{const p=zonedParts(t,zone);return `${p.year}-${p.month}-${p.day}`===day&&`${p.hour}:${p.minute}`===time;});
  return matches.length?Math.min(...matches):null;
}
export function quietAt(time,s){if(!s.quietEnabled||s.quietStart===s.quietEnd)return false;const p=zonedParts(time,s.timeZone),t=`${p.hour}:${p.minute}`;return s.quietStart<s.quietEnd?t>=s.quietStart&&t<s.quietEnd:t>=s.quietStart||t<s.quietEnd;}
export function dueReminders(data,settings,tier,now=new Date()){
  const s={...DEFAULT_REMINDER_SETTINGS,...settings},current=+now,result=[];
  if(s.enabled===false)return result;
  for(const series of data.events){
    const lists=[series.reminders||[],...Object.values(series.exceptions||{}).filter(Boolean).map(e=>e.reminders||series.reminders||[])];
    const minutes=lists.flatMap(rows=>rows.map(r=>r.minutes));if(!minutes.length)continue;
    const leadDays=Math.min(29,Math.ceil(Math.max(...minutes)/1440)+1);
    const zone=series.reminderTimeZone||s.timeZone;if(!validZone(zone))continue;
    const day=zoneDay(current,zone);
    // A four-week lead plus date-boundary margin; expansion is bounded even for never-ending series.
    for(const e of expandEvents([series],nextDate(day,-1),nextDate(day,leadDays))){
      const eventZone=e.reminderTimeZone||zone,start=wallInstant(e.date,e.start,eventZone);if(start===null)continue;
      const rows=(e.reminders||[]).slice(0,reminderLimit(tier));
      for(const r of rows){const due=start-r.minutes*60000;if(due>current||due<current-300000||current>=start+60000||quietAt(due,s))continue;
        const base={eventId:series.id,occurrence:e.occurrenceDate||e.date,date:e.date,start:e.start,end:e.end,endNextDay:Boolean(e.endNextDay),timeZone:eventZone,title:e.title,minutes:r.minutes,due:new Date(due).toISOString()};
        if(r.delivery!=='email'){if(s.inApp)result.push({...base,channel:'inApp'});if(s.device)result.push({...base,channel:'device'});}
        if(r.delivery!=='notification'&&s.email&&paidReminders(tier))result.push({...base,channel:'email'});
      }
    }
  }
  return result;
}
