import { nextDate } from './calendar.js';
const DAY=86400000;
const dayNumber=value=>Math.floor(Date.parse(`${value}T00:00:00Z`)/DAY);
const fromNumber=value=>new Date(value*DAY).toISOString().slice(0,10);
const parsed=value=>new Date(`${value}T00:00:00Z`);
const utc=(year,month,day)=>{const d=new Date(0);d.setUTCFullYear(year,month,day);d.setUTCHours(0,0,0,0);return d;};
export const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export const ordinalName=n=>n===-1?'last':['','first','second','third','fourth','fifth'][n];
export function makeRecurrence(preset,date){
  if(preset==='none')return null;
  const d=parsed(date),weekday=d.getUTCDay(),day=d.getUTCDate();
  const ordinal=utc(d.getUTCFullYear(),d.getUTCMonth(),day+7).getUTCMonth()!==d.getUTCMonth() ? -1:Math.ceil(day/7);
  return {preset,frequency:({daily:'daily',weekly:'weekly',weekdays:'weekly',monthly:'monthly',yearly:'yearly',custom:'weekly'})[preset],interval:1,
    weekdays:preset==='weekdays'?[1,2,3,4,5]:[weekday],monthMode:preset==='monthly'?'weekday':'date',monthDay:day,weekday,ordinal,month:d.getUTCMonth()+1,end:'never',until:nextDate(date,90),count:10};
}
export function recurrenceEqual(a,b){
  if(!a || !b)return !a&&!b;
  const meaningful=r=>({frequency:r.frequency,interval:r.interval,
    ...(r.frequency==='weekly'?{weekdays:[...r.weekdays].sort()}:{}),
    ...(r.frequency==='monthly'?{monthMode:r.monthMode,...(r.monthMode==='date'?{monthDay:r.monthDay}:{weekday:r.weekday,ordinal:r.ordinal})}:{}),
    ...(r.frequency==='yearly'?{month:r.month,monthDay:r.monthDay}:{}),end:r.end,...(r.end==='until'?{until:r.until}:r.end==='count'?{count:r.count}:{})});
  return JSON.stringify(meaningful(a))===JSON.stringify(meaningful(b));
}
function periodIndex(series,date){
  const start=parsed(series.date),target=parsed(date),r=series.recurrence;
  if(r.frequency==='daily')return Math.floor((dayNumber(date)-dayNumber(series.date))/r.interval);
  if(r.frequency==='weekly')return Math.floor((dayNumber(date)-dayNumber(series.date)+start.getUTCDay())/(7*r.interval));
  if(r.frequency==='monthly')return Math.floor(((target.getUTCFullYear()-start.getUTCFullYear())*12+target.getUTCMonth()-start.getUTCMonth())/r.interval);
  return Math.floor((target.getUTCFullYear()-start.getUTCFullYear())/r.interval);
}
function candidates(series,period){
  const start=parsed(series.date),r=series.recurrence;
  if(r.frequency==='daily'){
    const n=dayNumber(series.date)+period*r.interval;
    return n<=dayNumber('9999-12-31')?[fromNumber(n)]:[];
  }
  if(r.frequency==='weekly'){
    const base=dayNumber(series.date)-start.getUTCDay()+period*r.interval*7;
    return [...r.weekdays].sort((a,b)=>a-b).map(d=>base+d).filter(n=>n>=dayNumber(series.date) && n<=dayNumber('9999-12-31')).map(fromNumber);
  }
  let year=start.getUTCFullYear(),month=start.getUTCMonth();
  if(r.frequency==='monthly'){const total=year*12+month+period*r.interval;year=Math.floor(total/12);month=total%12;}
  else {year+=period*r.interval;month=r.month-1;}
  if(year>9999)return [];
  const last=utc(year,month+1,0).getUTCDate();
  let day=r.monthDay;
  if(r.frequency==='monthly' && r.monthMode==='weekday'){
    day=r.ordinal===-1 ? last-(utc(year,month,last).getUTCDay()-r.weekday+7)%7 : 1+(r.weekday-utc(year,month,1).getUTCDay()+7)%7+(r.ordinal-1)*7;
  }
  if(day>last)return [];
  const value=utc(year,month,day).toISOString().slice(0,10);
  return value>=series.date?[value]:[];
}
/** Expand only the requested date window, using calendar-day arithmetic independent of DST. */
export function occurrenceDates(series,from,to){
  const r=series.recurrence;
  if(!r)return series.date>=from && series.date<=to?[series.date]:[];
  if(to<series.date)return [];
  const through=r.end==='until' && r.until<to?r.until:to;
  if(through<from)return [];
  const first=r.end==='count'?0:Math.max(0,periodIndex(series,from)-1);
  const last=Math.max(0,periodIndex(series,through)+1);
  let count=0;const result=[];
  for(let p=first;p<=last;p++)for(const date of candidates(series,p)){
    if(date>through)continue;
    count++;
    if(r.end==='count' && count>r.count)return result;
    if(date>=from)result.push(date);
  }
  return result;
}
export function occurrenceRank(series,date){
  const r=series.recurrence,p=periodIndex(series,date);
  if(p<0 || !candidates(series,p).includes(date))return null;
  let rank;
  if(r.frequency==='daily')rank=p+1;
  else if(r.frequency==='weekly'){
    const days=[...r.weekdays].sort((a,b)=>a-b),weekday=parsed(series.date).getUTCDay();
    rank=p*days.length-days.filter(d=>d<weekday).length+days.filter(d=>d<=parsed(date).getUTCDay()).length;
  }else{rank=0;for(let i=0;i<=p;i++)rank+=candidates(series,i).filter(d=>d<=date).length;}
  if(r.end==='until' && date>r.until || r.end==='count' && rank>r.count)return null;
  return rank;
}
export function firstOccurrence(series){
  const r=series.recurrence;
  if(!r)return series.date;
  const limit=Math.min({daily:1,weekly:2,monthly:4800,yearly:400}[r.frequency],Math.max(0,periodIndex(series,'9999-12-31')));
  for(let p=0;p<=limit;p++)for(const date of candidates(series,p))return r.end==='until' && date>r.until ? null:date;
  return null;
}
export function occurrenceExists(series,date){
  const r=series.recurrence,p=periodIndex(series,date);
  if(p<0 || !candidates(series,p).includes(date) || r.end==='until' && date>r.until)return false;
  return r.end!=='count' || occurrenceRank(series,date)!==null;
}
const basicFields=['title','date','start','end','endNextDay','description','color','reminders','reminderTimeZone'];
export function eventDetails(event){return {title:event.title,date:event.date,start:event.start,end:event.end,endNextDay:Boolean(event.endNextDay),description:event.description,color:event.color,...(event.reminders===undefined?{}:{reminders:event.reminders,reminderTimeZone:event.reminderTimeZone})};}
function instance(series,date,override={}){
  return {...series,...override,id:`${series.id}@${date}`,seriesId:series.id,occurrenceDate:date,date:override.date||date};
}
function inRange(event,from,to){return event.date<=to && (event.date>=from || event.endNextDay && nextDate(event.date)>=from);}
export function expandEvents(events,from,to){
  const result=[];
  for(const series of events){
    if(!series.recurrence){if(inRange(series,from,to))result.push(series);continue;}
    const originals=new Set(occurrenceDates(series,nextDate(from,-1),to));
    for(const date of originals){
      const override=series.exceptions?.[date];
      if(override===null)continue;
      const event=instance(series,date,override);
      if(inRange(event,from,to))result.push(event);
    }
    // A rescheduled occurrence may enter this window from another month or year.
    for(const [date,override] of Object.entries(series.exceptions||{})){
      if(override && !originals.has(date) && inRange(override,from,to))result.push(instance(series,date,override));
    }
  }
  return result;
}
/** Find one future/ongoing occurrence without expanding an unbounded series. */
export function upcomingOccurrence(series,now=new Date()){
  const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const end=e=>new Date(`${e.endNextDay?nextDate(e.date):e.date}T${e.end}:00`).getTime();
  if(!series.recurrence)return end(series)>now.getTime()?series:null;
  const overrides=Object.entries(series.exceptions||{}).filter(([,e])=>e&&end(e)>now.getTime()).map(([date,e])=>instance(series,date,e));
  const r=series.recurrence,through=r.end==='until'?r.until:'9999-12-31';
  const first=Math.max(0,periodIndex(series,nextDate(today,-1))-1),last=periodIndex(series,through)+1;
  let ordinary=null,rank;
  outer:for(let p=first;p<=last;p++)for(const date of candidates(series,p)){
    if(date>through)break outer;
    if(r.end==='count'){rank=rank===undefined?occurrenceRank(series,date):rank+1;if(rank===null||rank>r.count)break outer;}
    if(Object.hasOwn(series.exceptions||{},date))continue;
    const e=instance(series,date);
    if(end(e)>now.getTime()){ordinary=e;break outer;}
  }
  return [...overrides,...(ordinary?[ordinary]:[])].sort((a,b)=>(a.date+'T'+a.start).localeCompare(b.date+'T'+b.start))[0]||null;
}
function prefix(series,cut){
  if(occurrenceRank(series,cut)===1)return null;
  return {...series,recurrence:{...series.recurrence,end:'until',until:nextDate(cut,-1)},exceptions:Object.fromEntries(Object.entries(series.exceptions||{}).filter(([d])=>d<cut))};
}
export function changeSeries(events,{seriesId,originalDate,edited,previous,scope,action},newId=()=>crypto.randomUUID()){
  const series=events.find(e=>e.id===seriesId);
  if(!series?.recurrence || occurrenceRank(series,originalDate)===null)throw new Error('This occurrence is no longer part of the series. Reopen the event.');
  if(action==='delete'){
    if(scope==='all')return events.filter(e=>e.id!==seriesId);
    const replacement=scope==='following'?prefix(series,originalDate):{...series,exceptions:{...series.exceptions,[originalDate]:null}};
    return events.flatMap(e=>e.id!==seriesId?[e]:replacement?[replacement]:[]);
  }
  if(scope==='this'){
    if(!recurrenceEqual(series.recurrence,edited.recurrence))throw new Error('Repeat changes must apply to the series.');
    return events.map(e=>e.id!==seriesId?e:{...e,exceptions:{...e.exceptions,[originalDate]:eventDetails(edited)}});
  }
  const changes=Object.fromEntries(basicFields.filter(k=>JSON.stringify(eventDetails(previous)[k])!==JSON.stringify(eventDetails(edited)[k])).map(k=>[k,eventDetails(edited)[k]]));
  const scheduleChanged=changes.date!==undefined || !recurrenceEqual(series.recurrence,edited.recurrence);
  const patch={...changes};delete patch.date;
  let recurrence=edited.recurrence?{...edited.recurrence}:null;
  if(scope==='following' && recurrence?.end==='count' && recurrenceEqual(recurrence,series.recurrence))recurrence.count-=occurrenceRank(series,originalDate)-1;
  const shift=dayNumber(edited.date)-dayNumber(previous.date);
  const date=scope==='all'?nextDate(shift?firstOccurrence(series):series.date,shift):nextDate(originalDate,shift);
  if(recurrence && shift && recurrenceEqual(edited.recurrence,series.recurrence)){
    const anchor=parsed(date);
    if(recurrence.frequency==='weekly'){
      recurrence.weekdays=recurrence.weekdays.map(d=>((d+shift)%7+7)%7).sort();
      if(recurrence.preset==='weekdays')recurrence.preset='custom';
    }
    if(recurrence.frequency==='monthly'){
      recurrence.monthDay=anchor.getUTCDate();recurrence.weekday=anchor.getUTCDay();
      const stillLast=utc(anchor.getUTCFullYear(),anchor.getUTCMonth(),anchor.getUTCDate()+7).getUTCMonth()!==anchor.getUTCMonth();
      recurrence.ordinal=recurrence.ordinal===-1 && stillLast?-1:Math.ceil(anchor.getUTCDate()/7);
    }
    if(recurrence.frequency==='yearly'){recurrence.month=anchor.getUTCMonth()+1;recurrence.monthDay=anchor.getUTCDate();}
  }
  const exceptions=scheduleChanged || !recurrence?{}:Object.fromEntries(Object.entries(series.exceptions||{}).filter(([d])=>scope==='all'||d>=originalDate).map(([d,override])=>[d,override===null?null:{...override,...patch}]));
  const replacement={...series,...patch,date,recurrence,exceptions,id:scope==='all'?series.id:newId()};
  if(scope==='all')return events.map(e=>e.id===seriesId?replacement:e);
  const before=prefix(series,originalDate);
  return events.flatMap(e=>e.id!==seriesId?[e]:before?[before,replacement]:[replacement]);
}
