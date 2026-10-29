import { taskCarryover } from './calendar.js';
export function moveTaskToToday(data,id,day,edited,today,newId=()=>crypto.randomUUID()){
  const source=data.tasks.find(t=>t.id===id);
  if(!source||!taskCarryover(source,day,today))throw new Error('This task is no longer available to move. Reopen it.');
  if(source.repeat==='none')return {...data,tasks:data.tasks.map(t=>t.id===id?{...t,...edited,date:today}:t)};
  // Move only this occurrence. Keep the series cadence and completion history intact.
  const copy={...edited,id:newId(),date:today,repeat:'none',done:{},skippedDates:[],completedAt:null};
  return {...data,tasks:[...data.tasks.map(t=>t.id===id?{...t,skippedDates:[...new Set([...(t.skippedDates||[]),day])]}:t),copy]};
}
