export const EVENT_COLORS = {
  Green:'#A5D9BD', Red:'#FF6859', Brown:'#E0BB90', 'Lime green':'#C0EE63',
  Lavender:'#E1C7FF', Silver:'#D5DCE5', Cyan:'#9DF4F0', 'Light blue':'#A3CCFF', Yellow:'#F2DB79',
  Rose:'#F3B9D3','Hot pink':'#FF93DC',Amethyst:'#D8ACFF',Coral:'#F49A98',Clay:'#F2B27C',
  Olive:'#C9D77D',Teal:'#81E1CE',Ash:'#D0D7B5',Gold:'#F5DC65'
};
export const LEGACY_EVENT_COLORS = { Blue:'#79a9e8', Purple:'#b29add', Orange:'#e4a16c', Pink:'#df94b6' };
export const THEME_EVENT_COLOR = {
  Grass:'Green',Spiketail:'Green',Fire:'Red',Earth:'Brown',Forest:'Lime green',
  Air:'Lavender',Metal:'Silver',Ice:'Cyan',Water:'Light blue',Thunder:'Yellow',
  Fairy:'Rose',Unicorn:'Hot pink',Dragon:'Amethyst',Phoenix:'Coral',Golem:'Clay',Goblin:'Olive',Siren:'Teal',Basilisk:'Ash',Griffin:'Gold'
};
export const eventColor = name => EVENT_COLORS[name] || LEGACY_EVENT_COLORS[name] || EVENT_COLORS.Green;
export function dateKey(date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
export function nextDate(value,days=1){const date=new Date(`${value}T12:00:00`);date.setDate(date.getDate()+days);return dateKey(date);}
export function retainedTasks(tasks,now=new Date()){
  const oldest=nextDate(dateKey(now),-2);
  return tasks.filter(task=>task.global ? !task.completedAt||now.getTime()-task.completedAt<86400000 : task.repeat!=='none'||task.date>=oldest||task.done?.[task.date]);
}
export function taskOccurs(task,day){
  if(task.global||day<task.date||task.skippedDates?.includes(day))return false;
  return task.repeat==='daily'||task.repeat==='weekly'&&new Date(day+'T12:00:00').getDay()===new Date(task.date+'T12:00:00').getDay()||task.repeat==='none'&&day===task.date;
}
export function taskVisibleOn(task,day,today=dateKey(new Date())){return taskOccurs(task,day)&&(day>=nextDate(today,-2)||Boolean(task.done?.[day]));}
export function taskCarryover(task,day,today=dateKey(new Date())){
  if(!taskVisibleOn(task,day,today)||task.done?.[day]||day>=today)return null;
  return day===nextDate(today,-1)?'yellow':'red';
}
const formatMinutes=minutes=>`${String(Math.floor(minutes/60)%24).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
export function defaultEventTime(now=new Date()){
  const minutes=now.getHours()*60+now.getMinutes();
  const floor=Math.floor(minutes/30)*30;
  const elapsed=(minutes-floor)*60000+now.getSeconds()*1000+now.getMilliseconds();
  const start=elapsed<=180000 ? floor : floor+30;
  return {start:formatMinutes(start),end:formatMinutes(start+60),dateOffset:Math.floor(start/1440),endNextDay:Math.floor((start+60)/1440)>Math.floor(start/1440)};
}
const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
export function eventSegment(event,date){
  if(event.date===date)return {start:minutes(event.start),end:event.endNextDay ? 1440 : minutes(event.end)};
  if(event.endNextDay && nextDate(event.date)===date && minutes(event.end)>0)return {start:0,end:minutes(event.end)};
  return null;
}

export function eventDescriptionPreview(event){
  const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
  if(minutes(event.end)+(event.endNextDay?1440:0)-minutes(event.start)<90||!event.description)return null;
  const chars=Array.from(event.description);return chars.slice(0,30).join('')+(chars.length>30?'…':'');
}
