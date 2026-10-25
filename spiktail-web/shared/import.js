import { validateState } from './validation.js';
export function normalizeLegacy(value) {
  if(!value || !Array.isArray(value.events) || !Array.isArray(value.tasks))throw new Error('The browser data is not a Spiketail calendar.');
  const defaults=item=>({description:'',repeat:'none',global:false,start:'09:00',end:'10:00',color:'Green',...item});
  const tasks=value.tasks.map(defaults);
  const history=[];
  for(const t of tasks){
    for(const [date,done] of Object.entries(t.done || {}))if(done)history.push({id:`legacy:${t.id}:${date}`,taskId:t.id,title:t.title,date,at:Date.parse(`${date}T12:00:00Z`)});
    if(t.global && t.completedAt)history.push({id:`legacy:${t.id}:global`,taskId:t.id,title:t.title,date:new Date(t.completedAt).toISOString().slice(0,10),at:t.completedAt});
  }
  return validateState({events:value.events.map(defaults),tasks,history,theme:'Spiketail'});
}
export function mergeImport(account,legacy) {
  const merge=(a,b)=>[...a,...b.filter(item=>!a.some(existing=>existing.id===item.id))];
  return validateState({...account,events:merge(account.events,legacy.events),tasks:merge(account.tasks,legacy.tasks),history:merge(account.history,legacy.history)});
}
