import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { agendaForDate, briefClock } from '../shared/agenda';
import { dateKey } from '../shared/calendar';

export function DailyBrief({data,onReview}){
  const [day,setDay]=useState(null),[error,setError]=useState('');
  const requested=useRef({day:null,pending:false});
  const enabled=data.preferences?.agenda?.bannerEnabled!==false;
  const agenda=useMemo(()=>day?agendaForDate(data,day):null,[data,day]);
  useEffect(()=>{
    let live=true;
    const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    async function enter(){
      const clock=briefClock(timeZone);
      if(!enabled||!clock.eligible||document.visibilityState!=='visible'||document.querySelector('[role="dialog"],.backdrop')||requested.current.pending||requested.current.day===clock.day)return;
      requested.current.pending=true;
      try{const result=await api('/brief/claim',{timeZone});if(live){requested.current.day=clock.day;if(result.show&&result.day===clock.day)setDay(result.day);}}
      catch{/* The calendar remains usable; retry on the next eligible entry. */}
      finally{requested.current.pending=false;}
    }
    const frame=requestAnimationFrame(enter);
    window.addEventListener('focus',enter);document.addEventListener('visibilitychange',enter);
    return()=>{live=false;cancelAnimationFrame(frame);window.removeEventListener('focus',enter);document.removeEventListener('visibilitychange',enter);};
  },[enabled]);
  useEffect(()=>{
    if(!day)return;
    const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    async function refresh(){const clock=briefClock(timeZone);if(clock.day!==day||!clock.eligible){setDay(null);return;}
      try{const result=await api('/brief?timeZone='+encodeURIComponent(timeZone));if(result.day!==day||result.status!=='shown')setDay(null);}catch{/* Next refresh retries without interrupting calendar work. */}}
    const timer=setInterval(refresh,10000);return()=>clearInterval(timer);
  },[day]);
  async function finish(action){setError('');try{
    await api('/brief/action',{timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,day,action});
    setDay(null);if(action==='reviewed')onReview();
  }catch(e){setError(e.message);}}
  if(!enabled||!day||day!==dateKey(new Date())||!agenda)return null;
  return <section className="daily-brief panel" aria-label="Daily agenda reminder"><div className="daily-brief-copy"><span className="daily-brief-dot" aria-hidden="true"/><div><strong>Your day, at a glance.</strong><p className="muted">{agenda.events.length} {agenda.events.length===1?'event':'events'} · {agenda.taskCount} {agenda.taskCount===1?'task':'tasks'}</p>{error&&<p role="alert" className="error">{error}</p>}</div></div><div className="row"><button className="primary" onClick={()=>finish('reviewed')}>Review my day</button><button aria-label="Dismiss daily agenda reminder" onClick={()=>finish('dismissed')}>×</button></div></section>;
}
