import { dateKey, eventSegment } from './calendar.js';
import { expandEvents } from './recurrence.js';

export function agendaTasks(data,day,today=dateKey(new Date())){
  return data.tasks.filter(t=>!t.global&&day>=t.date&&(t.repeat==='daily'||t.repeat==='weekly'&&new Date(day+'T12:00:00').getDay()===new Date(t.date+'T12:00:00').getDay()||t.repeat==='none'&&day===t.date)&&(day>=today||t.done?.[day]));
}
export function agendaForDate(data,day,today=dateKey(new Date())){
  const tasks=agendaTasks(data,day,today),globals=data.tasks.filter(t=>t.global);
  const events=expandEvents(data.events,day,day).filter(e=>eventSegment(e,day)).sort((a,b)=>eventSegment(a,day).start-eventSegment(b,day).start||a.title.localeCompare(b.title));
  return {tasks,globals,events,taskCount:tasks.filter(t=>!t.done?.[day]).length+globals.filter(t=>!t.completedAt).length};
}
export function briefClock(timeZone,now=new Date()){
  if(typeof timeZone!=='string'||timeZone.length>100)throw new Error('Invalid time zone.');
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  return {day:`${parts.year}-${parts.month}-${parts.day}`,eligible:Number(parts.hour)>=4&&Number(parts.hour)<18};
}
