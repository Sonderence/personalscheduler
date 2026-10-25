import { useEffect, useRef, useState } from 'react';
import { dateKey } from '../shared/calendar';

export function DatePicker({value,onChange,label='Choose date'}){
  const [open,setOpen]=useState(false);
  const [month,setMonth]=useState(()=>new Date(`${value}T12:00:00`));
  const [typedDate,setTypedDate]=useState(value),[error,setError]=useState('');
  const root=useRef(null),trigger=useRef(null);
  useEffect(()=>{
    if(!open)return;
    function position(){const popup=root.current?.querySelector('.date-picker-popup');if(!popup)return;popup.style.transform='none';const offset=Math.min(0,window.innerWidth-12-popup.getBoundingClientRect().right);popup.style.transform=`translateX(${offset}px)`;}
    position();window.addEventListener('resize',position);
    function outside(e){if(!root.current?.contains(e.target))setOpen(false);}
    function escape(e){if(e.key==='Escape'){e.preventDefault();setOpen(false);trigger.current?.focus();}}
    document.addEventListener('pointerdown',outside);document.addEventListener('focusin',outside);document.addEventListener('keydown',escape);
    return()=>{window.removeEventListener('resize',position);document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  const first=new Date(month.getFullYear(),month.getMonth(),1);
  const days=Array.from({length:42},(_,i)=>new Date(month.getFullYear(),month.getMonth(),1-first.getDay()+i));
  const selectedVisible=days.some(date=>dateKey(date)===value);
  function choose(date){onChange(dateKey(date));setOpen(false);trigger.current?.focus();}
  function applyDate(){const date=new Date(`${typedDate}T12:00:00`);if(/^\d{4}-\d{2}-\d{2}$/.test(typedDate) && Number.isFinite(date.getTime()) && dateKey(date)===typedDate)choose(date);else setError('Enter a valid date as YYYY-MM-DD.');}
  function moveFocus(e,date){
    const amounts={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    if(!(e.key in amounts))return;e.preventDefault();const next=new Date(date);next.setDate(next.getDate()+amounts[e.key]);setMonth(new Date(next.getFullYear(),next.getMonth(),1));
    requestAnimationFrame(()=>root.current?.querySelector(`[data-date="${dateKey(next)}"]`)?.focus());
  }
  return <div className="date-picker" ref={root} onKeyDown={e=>{if(open && e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);trigger.current?.focus();}}}>
    <button ref={trigger} type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={()=>{setMonth(new Date(`${value}T12:00:00`));setTypedDate(value);setError('');setOpen(!open);}}>
      {new Date(`${value}T12:00:00`).toLocaleDateString()} <span aria-hidden="true">▦</span>
    </button>
    {open && <section className="date-picker-popup panel" role="dialog" aria-label="Choose calendar date">
      <div className="heading"><button type="button" aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>‹</button><strong aria-live="polite">{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</strong><button type="button" aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>›</button></div>
      <div className="date-picker-grid">{['Su','Mo','Tu','We','Th','Fr','Sa'].map(day=><span key={day} className="muted" aria-hidden="true">{day}</span>)}
        {days.map(date=>{const day=dateKey(date);return <button key={day} type="button" data-date={day} tabIndex={day===value || (!selectedVisible && date.getDate()===1 && date.getMonth()===month.getMonth()) ? 0:-1} aria-label={date.toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'})} aria-pressed={day===value} aria-current={day===dateKey(new Date()) ? 'date':undefined} className={`${day===value?'active':''} ${date.getMonth()!==month.getMonth()?'outside':''}`} onClick={()=>choose(date)} onKeyDown={e=>moveFocus(e,date)}>{date.getDate()}</button>;})}
      </div><button type="button" onClick={()=>choose(new Date())}>Today</button>
      <label className="date-entry">Enter date (YYYY-MM-DD)<div className="row"><input aria-label="Enter date (YYYY-MM-DD)" type="text" inputMode="numeric" maxLength={10} value={typedDate} onChange={e=>{setTypedDate(e.target.value);setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();applyDate();}}}/><button type="button" onClick={applyDate}>Go</button></div></label>
      {error && <p className="error" role="alert">{error}</p>}
    </section>}
  </div>;
}
