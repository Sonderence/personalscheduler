import { EVENT_COLORS, dateKey, nextDate } from './calendar.js';
import { upcomingOccurrence, WEEKDAYS, ordinalName } from './recurrence.js';
import { premiumTier } from './tiers.js';
export const TAG_ITEM_LIMIT=30;
export const tagLimit=tier=>tier==='pro'?10:tier==='premium'?5:0;
export const tagsOf=data=>data.tags===undefined?[]:data.tags;
export const tagNameKey=name=>typeof name==='string'?name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():'';
export const tagMembers=(data,id)=>[...data.events.map(item=>({field:'events',item})),...data.tasks.map(item=>({field:'tasks',item}))].filter(({item})=>item.tagId===id);
// Use the server's current instant in the device's validated IANA time zone.
// Calendar dates/times are device-local throughout the existing app.
export function tagClock(now,timeZone){
  if(typeof timeZone!=='string'||timeZone.length>100)throw new Error('Invalid time zone.');
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  return new Date(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`);
}
export function activeTagCount(data,id,now=new Date()){
  const group=tagGroups(data,id,now);return group.events.length+group.daily.length+group.global.length;
}
export function validateTags(data,check,now=new Date()){
  const tags=tagsOf(data);check(Array.isArray(tags)&&tags.length<=10,'Create up to ten tags.');
  const ids=new Set(),names=new Set();
  for(const tag of tags){
    check(tag&&typeof tag.id==='string'&&/^tag:[a-zA-Z0-9_-]{1,64}$/.test(tag.id)&&!ids.has(tag.id),'Invalid or duplicate tag.');
    check(typeof tag.name==='string'&&Array.from(tag.name.trim()).length>=1&&Array.from(tag.name).length<=12&&!names.has(tagNameKey(tag.name)),'Tag names must be unique and 1–12 characters.');
    check(Object.hasOwn(EVENT_COLORS,tag.color)&&Object.keys(tag).every(k=>['id','name','color'].includes(k)),'Invalid tag color or fields.');
    ids.add(tag.id);names.add(tagNameKey(tag.name));
  }
  for(const item of [...data.events,...data.tasks]){
    check(!Object.hasOwn(item,'tagIds')&&!Object.hasOwn(item,'tags'),'Assign at most one tag to an item.');
    check(item.tagId===undefined||item.tagId===null||typeof item.tagId==='string'&&ids.has(item.tagId),'Choose an existing tag or no tag.');
  }
  for(const tag of tags)check(activeTagCount(data,tag.id,now)<=TAG_ITEM_LIMIT,`Assign up to ${TAG_ITEM_LIMIT} active items per tag; a recurring series counts once. Past events and completed tasks do not count.`);
}
export function validateTagTier(next,current,tier,check){
  const tags=tagsOf(next),old=tagsOf(current),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(!premiumTier(tier)){
    check(same(tags,old),'Tags require Premium or Pro.',403);
    for(const field of ['events','tasks'])for(const item of next[field])if(item.tagId)check(current[field].find(t=>t.id===item.id)?.tagId===item.tagId,'Tag assignment requires Premium or Pro.',403);
  }else if(tags.length>tagLimit(tier))check(tags.length<=old.length&&tags.every(t=>old.some(before=>same(t,before))),`Your tier supports ${tagLimit(tier)} tags. Remove existing tags before creating more.`,403);
}
export function removeTagAssignment(data,field,id){return {...data,[field]:data[field].map(item=>item.id===id?{...item,tagId:null}:item)};}
export function applySeriesTag(events,id,edited){
  const source=events.find(e=>e.id===id);
  if(!source||(source.tagId||null)===(edited.tagId||null))return events;
  return events.map(e=>e.id!==id?e:{...e,tagId:edited.tagId||null,...(edited.tagId?{color:edited.color,exceptions:Object.fromEntries(Object.entries(e.exceptions||{}).map(([date,value])=>[date,value===null?null:{...value,color:edited.color}]))}:{})});
}
export function deleteTag(data,id){return {...data,tags:tagsOf(data).filter(t=>t.id!==id),events:data.events.map(e=>e.tagId===id?{...e,tagId:null}:e),tasks:data.tasks.map(t=>t.tagId===id?{...t,tagId:null}:t)};}
export function cadence(item){
  const r=item.recurrence;if(!r)return item.repeat==='daily'?'Every day':item.repeat==='weekly'?'Every week · '+WEEKDAYS[new Date(item.date+'T12:00:00').getDay()]:'';
  const base=r.interval===1?({daily:'Every day',weekly:'Every week',monthly:'Every month',yearly:'Every year'})[r.frequency]:`Every ${r.interval} ${{daily:'days',weekly:'weeks',monthly:'months',yearly:'years'}[r.frequency]}`;
  if(r.frequency==='weekly')return base+' · '+r.weekdays.map(d=>WEEKDAYS[d].slice(0,3)).join(', ');
  if(r.frequency==='monthly')return base+' · '+(r.monthMode==='weekday'?ordinalName(r.ordinal)+' '+WEEKDAYS[r.weekday]:'day '+r.monthDay);
  return base;
}
function nextTaskDate(task,today){
  if(task.global)return task.completedAt?null:today;
  if(task.repeat==='none')return task.date>=today&&!task.done?.[task.date]?task.date:null;
  let date=task.date>today?task.date:today;
  if(task.repeat==='weekly'){const weekday=new Date(task.date+'T12:00:00').getDay();date=nextDate(date,(weekday-new Date(date+'T12:00:00').getDay()+7)%7);}
  const skipped=new Set(task.skippedDates||[]);
  for(let i=0;i<=Object.keys(task.done||{}).length+skipped.size;i++){if(!task.done?.[date]&&!skipped.has(date))return date;date=nextDate(date,task.repeat==='weekly'?7:1);}
  return null;
}
export function tagGroups(data,id,now=new Date()){
  const today=dateKey(now),result={events:[],daily:[],global:[],inactive:[]};
  for(const {field,item} of tagMembers(data,id)){
    if(field==='events'){const next=upcomingOccurrence(item,now);if(next)result.events.push({field,item,nextDate:next.date,nextTime:next.start});else result.inactive.push({field,item});}
    else {const date=nextTaskDate(item,today);if(date)result[item.global?'global':'daily'].push({field,item,nextDate:date});else result.inactive.push({field,item});}
  }
  result.events.sort((a,b)=>(a.nextDate+a.nextTime).localeCompare(b.nextDate+b.nextTime));
  result.daily.sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
  return result;
}
