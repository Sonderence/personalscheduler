const minutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const clock=n=>`${String(Math.floor(((n%1440)+1440)%1440/60)).padStart(2,'0')}:${String(((n%60)+60)%60).padStart(2,'0')}`;
export function parseTime(value){
  const text=value.trim().toLowerCase();
  if(text==='noon')return '12:00';if(text==='midnight')return '00:00';
  const match=text.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?$/);
  if(match){const h=Number(match[1]),m=Number(match[2]||0);return h>=1&&h<=12&&m<60?clock((h%12+(match[3]==='p'?12:0))*60+m):null;}
  const military=text.match(/^(\d{1,2}):(\d{2})$/)||text.match(/^(\d{1,2})(\d{2})$/)||text.match(/^(\d{1,2})$/);
  if(!military)return null;const h=Number(military[1]),m=Number(military[2]||0);return h<24&&m<60?clock(h*60+m):null;
}
export function shiftEventTime(event,field,value){
  const next={...event,[field]:value};
  if(field==='end'&&value==='23:59')next.endNextDay=false;
  const s=minutes(next.start),e=minutes(next.end);
  if(next.endNextDay){if(e>s)next.endNextDay=false;return next;}
  if(s<e)return next;
  const oldDuration=minutes(event.end)+(event.endNextDay?1440:0)-minutes(event.start);
  const duration=oldDuration>0&&oldDuration<=1440&&!(field==='end'&&value==='23:59'&&oldDuration===1440)?oldDuration:60;
  if(field==='start'){next.end=clock(s+duration);next.endNextDay=s+duration>=1440;}
  else{next.start=clock(e-duration);next.endNextDay=e-duration<0;}
  return next;
}
