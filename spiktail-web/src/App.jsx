import { EventReminders } from './Reminders';
import { TaskReminder } from './TaskReminder';
import { reminderDeliveryOptions } from './reminder-options';
import { useReminders } from './reminder-context';
import { reminderLimit } from '../shared/reminders';
import { TimeField } from './TimeField';
import { shiftEventTime } from '../shared/time';
import { TagPill } from './Tags';
import { tagsOf, activeTagCount, TAG_ITEM_LIMIT, applySeriesTag } from '../shared/tags';
import { moveTaskToToday } from '../shared/tasks';
import { DailyAgenda } from './DailyAgenda';
import { DailyBrief } from './DailyBrief';
import { agendaForDate } from '../shared/agenda';
import { premiumTier } from '../shared/tiers';
import './agenda.css';
import { SpiketailLogo } from "./SpiketailLogo";
import { useEffect, useMemo, useRef, useState } from "react";
import { DatePicker } from './DatePicker';
import { eventColor, defaultEventTime, eventSegment, nextDate, eventDescriptionPreview, retainedTasks, taskVisibleOn, taskCarryover } from '../shared/calendar';
import { expandEvents, eventDetails, changeSeries, makeRecurrence, recurrenceEqual } from '../shared/recurrence';
import { validateState } from '../shared/validation';
import { RecurrenceSettings } from './RecurrenceSettings';
import { AddLabel } from './AddLabel';
import { eventOptions, defaultColor } from '../shared/preferences';
import { LegalLinks } from './LegalLinks';

function key(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function fromKey(value) {
  return new Date(value + "T00:00:00");
}

function move(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function formatTime(value) {
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

const TIME_OPTIONS = [...Array.from({ length: 96 }, (_, index) => {
  const hour = Math.floor(index / 4);
  const minute = (index % 4) * 15;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}), '23:59'];



function selectingText(node){const selection=window.getSelection();return Boolean(selection&&!selection.isCollapsed&&selection.toString()&&selection.rangeCount&&selection.getRangeAt(0).intersectsNode(node));}

const styles = `
.event,.task .task-edit{user-select:text;-webkit-user-select:text;}
.daily-tasks-heading{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:10px 0 0;}.daily-tasks-heading p{margin:0;}.week-add-task{font-size:11px;white-space:nowrap;text-decoration:none;}.more-tasks{display:block;clear:both;}
.event.timed{display:flex;flex-direction:column;justify-content:flex-start;gap:3px;height:auto;padding:7px 8px;}.event.timed strong{line-height:16px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;flex-shrink:0;}.event.timed small{line-height:13px;margin-top:0;flex-shrink:0;}.timed .event-description{white-space:normal;}
.row.time-fields{display:grid;align-items:start;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;width:100%;}.time-field{min-width:0;font-size:12px;margin:15px 0;}.time-combo{position:relative;margin-top:7px;}.time-combo input{width:100%;min-width:0;padding:10px 35px 10px 10px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;font-size:13px;}.time-combo select{position:absolute;right:0;top:0;width:32px;height:100%;opacity:0;cursor:pointer;}.time-arrow{position:absolute;right:10px;top:50%;transform:translateY(-50%);pointer-events:none;}.time-combo:focus-within{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px;}.time-combo input:focus{outline:none;}.app .overnight-toggle{display:inline-flex;cursor:pointer;width:fit-content;max-width:100%;}

* { box-sizing: border-box; }
html, body, #root {
  margin: 0; padding: 0; width: 100%; min-height: 100vh;
  max-width: none; text-align: left;
}
body {
  display: block; background: var(--bg); color: var(--text);
  font: 14px "Segoe UI", sans-serif;
}
button, input, select, textarea { font: inherit; }
button {
  cursor: pointer; border: 1px solid var(--border);
  border-radius: 8px; padding: 9px 13px;
  background: var(--raised); color: var(--text);
}
button:hover { border-color: var(--accent); }
button:focus-visible, input:focus, select:focus, textarea:focus {
  outline: 2px solid var(--accent); outline-offset: 2px;
}
.primary, button.active {
  background: var(--accent); color: var(--on-accent); border-color: var(--accent);
}
.app { max-width: 1700px; margin: auto; padding: 28px; }
header, .toolbar, .row, .heading {
  display: flex; align-items: center; gap: 12px;
}
header, .toolbar, .heading { justify-content: space-between; }
header { margin-bottom: 30px; flex-wrap: wrap; }
.brand { color: var(--accent); font-size: 30px; font-weight: 650; }
.subtitle, .muted { color: var(--muted); font-size: 12px; }
h1 { font-size: 26px; font-weight: 500; margin: 6px 0; }
h2 { font-size: 18px; font-weight: 500; margin: 0; }
.toolbar { flex-wrap: wrap; margin-bottom: 20px; }
.row { flex-wrap: wrap; }
.layout { display: flex; align-items: flex-start; gap: 20px; }
.calendar { flex: 1; min-width: 0; }
.panel {
  background: var(--panel); border: 1px solid var(--border);
  border-radius: 12px; padding: 20px; margin-bottom: 18px;
}
aside { width: 280px; flex-shrink: 0; }
.week { display: grid; grid-template-columns: repeat(7, minmax(125px,1fr)); overflow-x:auto; }
.day-card {
  border: 1px solid var(--border); background: var(--card);
  min-height: 300px; padding: 10px; min-width: 0;
}
.day-name { color: var(--muted); font-size: 11px; }
.date-button { margin: 8px 0 14px; }
.month { display: grid; grid-template-columns: repeat(7, minmax(0,1fr)); }
.month .day-card { min-height: 130px; }
.outside { opacity: 1; }
.event {
  display: block; width: 100%; text-align: left;
  border: 0; border-left: 4px solid var(--event);
  background: var(--event-bg); color: var(--text);
  border-radius: 5px; padding: 8px; margin: 6px 0;
  overflow-wrap: anywhere;
}
.event small { display: block; margin-top: 5px; font-size: 10px; }
.task {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 12px 0; border-bottom: 1px solid var(--border);
}
.task input { width: 17px; height: 17px; flex: none; accent-color: var(--accent); }
.task span { flex: 1; overflow-wrap: anywhere; }
.task small { display: block; font-size: 10px; color: var(--muted); }
.task .done { text-decoration: line-through; color: var(--muted); }
.task button { padding: 0 5px; background: none; border: 0; }
.add { margin-top: 12px; color: var(--accent); }
.timeline { height: 650px; overflow-y: auto; border-radius: 10px; }
.timeline-inner { position: relative; height: 1440px; margin-left: 58px; }
.hour {
  position: absolute; width: 100%; height: 60px;
  border-top: 1px solid var(--border);
}
.hour span { position: absolute; left: -56px; top: 3px; font-size: 10px; color: var(--muted); }
.hour button { width: 100%; height: 100%; border: 0; background: transparent; }
.timed { position: absolute; margin: 0; overflow: hidden; }
.backdrop {
  position: fixed; inset: 0; z-index: 10; background: #000b;
  display: flex; align-items: center; justify-content: center; padding: 20px;
}
.dialog {
  width: 440px; max-height: 90vh; overflow-y: auto;
  background: var(--panel); border: 1px solid var(--border);
  border-radius: 14px; padding: 25px;
}
label { display: block; margin: 15px 0; color: var(--text); font-size: 12px; }
label input, label select, label textarea {
  display: block; width: 100%; padding: 10px; margin-top: 7px;
  background: var(--bg); color: var(--text); border: 1px solid var(--border);
  border-radius: 6px; color-scheme: dark;
}
textarea { min-height: 90px; }
.actions { justify-content: flex-end; margin-top: 22px; }
a { color: var(--accent); overflow-wrap: anywhere; }
.error { color: #f1a8a8; }
footer { padding-top: 25px; color: var(--muted); font-size: 11px; }
@media(max-width: 900px) {
  .layout { flex-direction: column; }
  .layout > .calendar { width:100%; }
  aside { width: 100%; }
  .week { overflow-x: auto; grid-template-columns: repeat(7, 150px); }
}
@media(max-width: 550px) {
  .app { padding: 15px; }
  .month .day-card { padding: 3px; min-height: 100px; }
  .month .event { padding: 4px; font-size: 10px; }
  .month .event small { display: none; }
}
/* Spiketail layout refinements */
html, body, #root {
  max-width: none !important;
  width: 100%;
}
#root { padding: 0 !important; }
.app {
  width: 100%;
  max-width: 1900px;
  margin: 0 auto;
  padding: 28px;
}
.layout { gap: 14px; }
.calendar { flex: 1 1 0; min-width: 0; }
.daily-sidebar { width: 230px; }
.global-sidebar { width: 224px; }
.panel { padding: 16px; }
.brand { display: flex; align-items: center; gap: 10px; }

.day-top {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 4px;
  margin: 8px 0 14px;
}
.day-top .date-button { margin: 0; }
.day-top .new-event { margin-left: auto; padding-inline: 2px; }
.new-event {
  white-space: nowrap;
  font-size: 11px;
  padding: 6px;
  color: var(--accent);
  background: transparent;
  border-color: transparent;
}
.more-tasks {
  margin-top: 10px;
  padding: 6px 0;
  font-size: 11px;
  border: 0;
  background: none;
  color: var(--accent);
  text-align: left;
}
.day-card.weekend { background: var(--raised); }
.day-card.weekend.outside { background: var(--panel); }

.month .event {
  padding: 3px 6px;
  margin: 4px 0;
  min-height: 0;
  line-height: 1.35;
  font-size: 11px;
}
.month .event strong { font-weight: 500; }
.month .event small { display: none; }

.color-control {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 7px;
}
.color-control select {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.color-swatch {
  display: inline-block;
  width: 23px;
  height: 23px;
  flex: none;
  border-radius: 4px;
  border: 1px solid #ffffff30;
}

@media (min-width: 901px) and (max-width: 1150px) {
  .daily-sidebar { width: 200px; }
  .global-sidebar { width: 185px; }
}
@media (max-width: 900px) {
  .daily-sidebar, .global-sidebar { width: 100%; }
}
@media (max-width: 550px) {
  .app { padding: 12px; }
  .month .day-top { gap: 2px; flex-wrap:wrap; }
  .month .date-button { padding:3px 4px; font-size:12px; }
  .month .new-event { padding: 2px 1px; font-size: 9px; }
}
`;

export default function App({ data, setData, profile, tier='free', onReminderSettings, temporary=false, reminderTarget }) {
  const colorOptions=eventOptions(data,tier);
  const reminderContext=useReminders();
  const paid=premiumTier(tier);

  const [date, setDate] = useState(() => {
    const current = new Date();
    return key(move(current, -current.getDay()));
  });
  const [view, setView] = useState("week");
  const [globalOpen, setGlobalOpen] = useState(true);
  const [monthOffset,setMonthOffset]=useState(0);
  const [today, setToday] = useState(key(new Date()));
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");
  const [seriesAction,setSeriesAction]=useState(null);
  const timeline=useRef(null);

  useEffect(()=>{if(!reminderTarget)return;const timer=setTimeout(()=>{setDate(reminderTarget.date);setView('day');setMonthOffset(0);},0);return()=>clearTimeout(timer);},[reminderTarget]);
  useEffect(()=>{if(view==='day' && timeline.current)timeline.current.scrollTop=7*60;},[view,date]);



  useEffect(() => {
    function cleanup() {
      const now = new Date();
      const current = key(new Date());
      setToday(current);
      setData((old) => ({
        ...old,
        tasks: retainedTasks(old.tasks,now),
      }));
    }
    cleanup();
    const timer = setInterval(cleanup, 1000);
    window.addEventListener("focus", cleanup);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", cleanup);
    };
  }, [setData]);

  const selected = fromKey(date);
  const weekStart = selected;
  const monthStart = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const dates =
    view === "month"
      ? Array.from({ length: 42 }, (_, i) =>
          move(monthStart, i - monthStart.getDay() + monthOffset*7)
        )
      : view === "week"
        ? Array.from({ length: 7 }, (_, i) => move(weekStart, i))
        : [selected];
  const rangeStart=key(dates[0]),rangeEnd=key(dates.at(-1));
  const visibleEvents=useMemo(()=>expandEvents(data.events,rangeStart,rangeEnd),[data.events,rangeStart,rangeEnd]);

  const dayAgenda=useMemo(()=>view==='day'&&paid?agendaForDate(data,date,today):null,[view,paid,data,date,today]);
  function reviewToday(){setDate(key(new Date()));setView('day');setMonthOffset(0);}

  function open(type, extra = {}) {
    setError("");
    const times=defaultEventTime(),deliveries=reminderDeliveryOptions(reminderContext?.settings,tier);
    const initialDate=extra.date || date;
    setDialog({
      type,
      title: "",
      start: times.start,
      end: times.end,
      endNextDay:extra.id ? Boolean(extra.endNextDay) : times.endNextDay,
      description: "",
      color: defaultColor(data),
      repeat: "none",
      ...(type==='event'&&!extra.id&&!temporary?{reminders:(reminderContext?.settings?.defaults||[]).slice(0,reminderLimit(tier)).map(r=>({...r,delivery:deliveries.length&&!deliveries.includes(r.delivery)?deliveries[0]:paid?r.delivery:'notification'})),reminderTimeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}:{}),
      tagId: null,
      global: false,
      ...extra,
      date:type==='event' && !extra.id && !extra.start ? nextDate(initialDate,times.dateOffset) : initialDate,
      original:extra.seriesId?eventDetails(extra):undefined,
    });
  }

  function save(event) {
    event.preventDefault();
    if (!dialog.title.trim()) return;
    if (dialog.type === "event" && (dialog.endNextDay ? dialog.end>dialog.start : dialog.end<=dialog.start)) {
      setError("Choose a positive duration of up to 24 hours. Select ‘Ends next day’ for an overnight event.");
      return;
    }
    if (dialog.type === "task" && !dialog.global && dialog.date < today && (!dialog.id || data.tasks.find(t=>t.id===dialog.id)?.date!==dialog.date)) {
      setError("Choose today or a future date for a daily task.");
      return;
    }
    const field = dialog.type === "event" ? "events" : "tasks";
    const item = {
      ...dialog,
      title: dialog.title.trim(),
      id: dialog.id || crypto.randomUUID(),
    };
    if(dialog.type==='event'){
      const clean={id:dialog.seriesId || item.id,type:'event',global:false,repeat:'none',...eventDetails(item),tagId:item.tagId||null,recurrence:dialog.recurrence || null,exceptions:{}};
      if(dialog.seriesId){
        const source=data.events.find(e=>e.id===dialog.seriesId);
        const changed=!recurrenceEqual(source?.recurrence,clean.recurrence);
        setSeriesAction({action:'save',seriesId:dialog.seriesId,originalDate:dialog.occurrenceDate,edited:clean,previous:dialog.original,scope:changed?'following':'this',recurrenceChanged:changed});
      }else commitEvents(dialog.id?data.events.map(e=>e.id===dialog.id?clean:e):[...data.events,clean]);
      return;
    }
    delete item.taskOccurrenceDate;delete item.moveToToday;
    if(dialog.moveToToday&&!paid&&data.tasks.find(t=>t.id===dialog.id)?.repeat!=='none')item.tagId=null;
    try{const next=dialog.moveToToday?moveTaskToToday(data,dialog.id,dialog.taskOccurrenceDate,item,today):{...data,[field]:dialog.id?data[field].map(entry=>entry.id===item.id?item:entry):[...data[field],item]};validateState(next);setData(old=>({...old,[field]:next[field]}));setDialog(null);}catch(e){setError(e.message);}
  }

  function commitEvents(events){
    try{validateState({...data,events});setData(old=>({...old,events}));setDialog(null);setSeriesAction(null);setError('');}
    catch(e){setError(e.message);}
  }
  function deleteEvent(){
    if(dialog.seriesId){setError('');setSeriesAction({action:'delete',seriesId:dialog.seriesId,originalDate:dialog.occurrenceDate,scope:'this'});}
    else{remove('events',dialog.id);setDialog(null);}
  }
  function applySeries(){try{commitEvents(changeSeries(seriesAction.action==='save'?applySeriesTag(data.events,seriesAction.seriesId,seriesAction.edited):data.events,seriesAction));}catch(e){setError(e.message);}}

  function remove(field, id) {
    setData((old) => ({
      ...old,
      [field]: old[field].filter((entry) => entry.id !== id),
    }));
  }

  function toggle(task, day) {
    const next={
      ...data,
      history: (task.global ? !task.completedAt : !task.done?.[day])
        ? [...data.history, { id: crypto.randomUUID(), taskId: task.id, title: task.title, date: task.global ? key(new Date()) : day, at: Date.now() }]
        : data.history,
      tasks: data.tasks.map((entry) =>
        entry.id !== task.id
          ? entry
          : entry.global
            ? { ...entry, completedAt: entry.completedAt ? null : Date.now() }
            : { ...entry, done: { ...entry.done, [day]: !entry.done?.[day] } }
      ),
    };
    try{validateState(next);setData(old=>({...old,tasks:next.tasks,history:next.history}));setError('');}catch(e){setError(e.message);}
  }

  function dailyTasks(day) {
    return data.tasks.filter(task=>taskVisibleOn(task,day,today));
  }

  function taskList(tasks, day) {
    return tasks.map((task) => {
      const done = task.global ? Boolean(task.completedAt) : Boolean(task.done?.[day]);
      const carryover=taskCarryover(task,day,today);
      return (
        <div className={`task${task.global?' global-task':''}`} key={task.id}>
          <input
            type="checkbox"
            checked={done}
            aria-label={`Complete ${task.title}`}
            onChange={() => toggle(task, day)}
          />
          <span className={done ? "done" : ""}>
            <button className="task-title task-edit" title={task.title} aria-label={'Edit '+task.title} onClick={e=>{if(e.detail===0||!selectingText(e.currentTarget))open('task',{...task,taskOccurrenceDate:day});}}>{carryover&&<span className={'task-age-dot task-age-'+carryover} role="img" aria-label={carryover==='yellow'?'Scheduled yesterday':'Scheduled two days ago'} title={carryover==='yellow'?'Scheduled yesterday':'Scheduled two days ago'}/>} {task.title}</button>
            {view==='day'&&paid&&<TagPill tag={tagsOf(data).find(t=>t.id===task.tagId)}/>}
            {!task.global && task.repeat !== "none" && <small>↻ {task.repeat}</small>}
          </span>
          <button aria-label={`Delete ${task.title}`} onClick={() => remove("tasks", task.id)}>×</button>
        </div>
      );
    });
  }

  function eventButton(event, style = {}) {
    const preview=view==='day'?eventDescriptionPreview(event):null;
    return (
      <button
        key={event.id}
        data-occurrence-date={event.occurrenceDate || event.date}
        data-series-id={event.seriesId}
        className={`event ${view === "day" ? "timed" : ""}`}
        style={{ "--event": eventColor(event.color), ...style }}
        onClick={e=>{if(e.detail===0||!selectingText(e.currentTarget))open("event",event);}}
      >
        <strong>{event.recurrence && <span aria-label="Repeating event">↻ </span>}{event.title}{view==='day'&&paid&&<TagPill tag={tagsOf(data).find(t=>t.id===event.tagId)}/>}</strong>
        {view !== "month" && (
          <small>{formatTime(event.start)} – {formatTime(event.end)}{event.endNextDay ? ' (next day)':''}</small>
        )}
        {preview && <small className="event-description">{preview}</small>}
      </button>
    );
  }

  function navigate(amount) {
    setMonthOffset(0);
    setDate(key(
      view === "month"
        ? new Date(selected.getFullYear(), selected.getMonth() + amount, 1)
        : move(selected, amount)
    ));
  }

  function change(field, value) {
    setDialog((old) => {
      if(field==='start'||field==='end')return shiftEventTime(old,field,value);
      if(field==='date' && old.type==='event' && old.recurrence){
        if(old.seriesId)return {...old,date:value};
        const r=old.recurrence,base=makeRecurrence(r.preset||'custom',value);
        const recurrence=r.preset && r.preset!=='custom'?{...base,end:r.end,until:r.until,count:r.count}:{...r,...(r.frequency==='yearly'?{month:base.month,monthDay:base.monthDay}:r.frequency==='monthly'?{monthDay:base.monthDay,weekday:base.weekday,ordinal:r.ordinal===-1?-1:Math.ceil(new Date(`${value}T12:00:00`).getDate()/7)}:{})};
        return {...old,date:value,recurrence};
      }
      return {...old,[field]:value};
    });
  }

  function timeField(label, field) {
    const value = dialog[field];
    const choices = TIME_OPTIONS.includes(value)
      ? TIME_OPTIONS
      : [...TIME_OPTIONS, value].sort();

    return <TimeField label={label} field={field} value={value} choices={choices} onChange={value=>change(field,value)}/>;
  }

  function tagFull(tag){
    if(tag.id===dialog.tagId)return false;
    const field=dialog.type==='event'?'events':'tasks';
    const source=dialog.seriesId?(data.events.find(e=>e.id===dialog.seriesId)||dialog):dialog;
    const candidate={...source,id:source.id||'tag-candidate',tagId:tag.id};
    return activeTagCount({...data,[field]:[...data[field].filter(item=>item.id!==candidate.id),candidate]},tag.id)>TAG_ITEM_LIMIT;
  }
  return (
    <div
                 className="app"
                style={{
                        width: "88%",
                        maxWidth: "1500px",
                        margin: "0 auto",
                       padding: "28px 0",
  }}
>
      <style>{styles}</style>
      <header>
        <div className="calendar-brand">
          <div className="brand">
            <SpiketailLogo />
          </div>
          <p className="subtitle">Calm the daily buzz.</p>
        </div>
        <div className="row">
          <button className="primary add-button" onClick={() => open("event",view==='week'?{date:key(new Date())}:{})}><AddLabel>Create event</AddLabel></button>{profile}
        </div>
      </header>
      {error&&!dialog&&!seriesAction&&<p className="error" role="alert">{error}</p>}

      {paid && view==='week' && <DailyBrief data={data} onReview={reviewToday}/>}

      <div className="toolbar">
        <div>
          <h1>{selected.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h1>
          <div className="row">
            <button onClick={() => {
              const current = new Date();
              setMonthOffset(0);
              setDate(
                view === "week"
                  ? key(move(current, -current.getDay()))
                  : key(current)
              );
            }}>Today</button>
            {(view === "week" || view === "month") && (
              <button
                aria-label={view==='month'?'Previous week':undefined}
                title="Back seven days"
                onClick={() => view==='month'?setMonthOffset(n=>n-1):setDate(key(move(selected, -7)))}
              >{view==='month'?'Previous week':'Past week'}</button>
            )}
            <button
              aria-label={view === "week" ? "Previous day" : "Previous period"}
              title={view === "week" ? "Back one day" : "Previous period"}
              onClick={() => navigate(-1)}
            >‹</button>
            <button
              aria-label={view === "week" ? "Next day" : "Next period"}
              title={view === "week" ? "Forward one day" : "Next period"}
              onClick={() => navigate(1)}
            >›</button>
            {(view === "week" || view === "month") && (
              <button
                title="Forward seven days"
                onClick={() => view==='month'?setMonthOffset(n=>n+1):setDate(key(move(selected, 7)))}
              >Next week</button>
            )}
            <DatePicker value={date} onChange={value=>{setDate(value);setMonthOffset(0);}}/>
          </div>
          {view==='month' && <p className="muted month-range" aria-live="polite">{dates[0].toLocaleDateString(undefined,{month:'short',day:'numeric'})} – {dates.at(-1).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</p>}
        </div>
        <div className="row">
          {["day", "week", "month"].map((name) => (
            <button key={name} className={view === name ? "active" : ""} onClick={() => {
                if (name !== view || name==='day') {
                  const current = new Date();
                  if (name === "day") {
                    setDate(key(current));
                  } else if (name === "week") {
                    setDate(key(move(current, -current.getDay())));
                  } else if (name === "month") {
                    setDate(key(current));setMonthOffset(0);
                  }
                }
                setView(name);
              }}>
              {name[0].toUpperCase() + name.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="layout">
        <main className="calendar">
          {view === "day" ? (
            <section className="panel">
              <h2>{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h2>
              <p className="muted">Click a time to add an event. Click an event to edit it.</p>
              <div className="timeline" ref={timeline}>
                <div className="timeline-inner">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <div className="hour" key={hour} style={{ top: hour * 60 }}>
                      <span>{formatTime(`${String(hour).padStart(2, "0")}:00`)}</span>
                      <button
                        aria-label={`Add event at ${hour}:00`}
                        onClick={() => open("event", {
                          start: `${String(hour).padStart(2, "0")}:00`,
                          end: `${String((hour + 1)%24).padStart(2, "0")}:00`,
                          endNextDay: hour===23,
                        })}
                      />
                    </div>
                  ))}
                  {visibleEvents.filter((event) => eventSegment(event,date)).map((event, index, list) => {
                    const segment=eventSegment(event,date);
                    return eventButton(event, {
                      top: segment.start,
                      minHeight: Math.max(52, segment.end - segment.start),
                      left: `${index * 100 / list.length}%`,
                      width: `${100 / list.length}%`,
                    });
                  })}
                </div>
              </div>
            </section>
          ) : (
            <div className={view === "month" ? "month" : "week"}>
              {dates.map((day) => {
                const dayKey = key(day);
                return (
                  <div
                    key={dayKey}
                    className={`day-card ${[0, 6].includes(day.getDay()) ? "weekend" : ""} ${view === "month" && day.getMonth() !== selected.getMonth() ? "outside" : ""}`}
                  >
                    <div className="day-name">{day.toLocaleDateString(undefined, { weekday: "short" })}</div>
                    <div className="day-top">
                      <button
                        className={`date-button ${dayKey === today ? "active" : ""}`}
                        onClick={() => { setDate(dayKey); setView("day"); }}
                      >
                        {day.getDate()}
                      </button>
                      <button
                        className="new-event add-button"
                        aria-label={`Add event on ${dayKey}`}
                        onClick={() => open("event", { date: dayKey })}
                      ><AddLabel labelClassName="event-label">Event</AddLabel></button>
                    </div>
                    {(()=>{
                      const events=visibleEvents.filter(event=>eventSegment(event,dayKey)).sort((a,b)=>eventSegment(a,dayKey).start-eventSegment(b,dayKey).start);
                      return <>{events.slice(0,3).map(event=>eventButton(event))}{events.length>3 && <button className="more-tasks more-events" onClick={()=>{setDate(dayKey);setView('day');}}>View all {events.length} events</button>}</>;
                    })()}
                    {view === "week" && (
                      <>
                        <div className="daily-tasks-heading"><p className="muted">Daily tasks</p><button className="text-link week-add-task" aria-label={`Add task on ${dayKey}`} onClick={()=>open("task",{date:dayKey})}>+ Task</button></div>
                        {taskList(dailyTasks(dayKey).slice(0, 3), dayKey)}
                        {dailyTasks(dayKey).length > 3 && (
                          <button
                            className="more-tasks"
                            onClick={() => {
                              setDate(dayKey);
                              setView("day");
                            }}
                          >
                            View all {dailyTasks(dayKey).length} tasks
                          </button>
                        )}
                        {dailyTasks(dayKey).length===0&&<button className="add add-button" onClick={() => open("task", { date: dayKey })}><AddLabel>Task</AddLabel></button>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {view === 'day' && paid && <DailyAgenda day={date} agenda={dayAgenda} renderTasks={taskList} expanded={data.preferences?.agenda?.expanded!==false} onExpanded={expanded=>setData(old=>({...old,preferences:{...old.preferences,agenda:{...old.preferences?.agenda,expanded}}}))} onAddDaily={()=>open('task')} onAddGlobal={()=>open('task',{global:true})} onReminderSettings={onReminderSettings} tags={paid?tagsOf(data):[]}/>}
        {view === "day" && !paid && (
          <aside className="daily-sidebar">
            <section className="panel">
              <h2>Today’s tasks</h2>
              <p className="muted">
                Unfinished tasks stay for two more days: yellow the next day, red the day after.
                Completed tasks stay on their original day.
              </p>
              {taskList(dailyTasks(date), date)}
              <button className="add add-button" onClick={() => open("task")}>
                <AddLabel>Task</AddLabel>
              </button>
            </section>
          </aside>
        )}

          {!(view==='day'&&paid) && <aside className="global-sidebar">
            <details className="panel global-disclosure" open={globalOpen} onToggle={e=>setGlobalOpen(e.currentTarget.open)}>
              <summary aria-label={globalOpen?'Collapse global tasks':'Expand global tasks'}><h2>Global tasks</h2><svg aria-hidden="true" className="disclosure-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg></summary>
              <p className="muted">
                No dates. No rush. Completed tasks clear after 24 hours.
              </p>
              {taskList(data.tasks.filter((task) => task.global), date)}
              <button
                className="add add-button"
                onClick={() => open("task", { global: true })}
              >
                <AddLabel>Task</AddLabel>
              </button>
            </details>
          </aside>}
      </div>

      <footer>{temporary?'Temporary preview · Changes reset on refresh':'Private account sync'} · Device local time · No calendar integrations<LegalLinks /></footer>

      {dialog && !seriesAction && (
        <div className="backdrop">
          <form className="dialog" role="dialog" aria-modal="true" aria-label={`${dialog.id ? "Edit" : "Add"} ${dialog.type==='task'?(dialog.global?'global task':'daily task'):'event'}`} onSubmit={save}>
            <div className="heading">
              <h2>{dialog.id ? "Edit" : "Add"} {dialog.type==='task'?(dialog.global?'global task':'daily task'):'event'}</h2>
              <button type="button" aria-label="Close" onClick={() => setDialog(null)}>×</button>
            </div>
            <label>
              Title
              <input autoFocus required maxLength={200} value={dialog.title} onChange={(e) => change("title", e.target.value)} />
            </label>
            {!dialog.global && (
              <div className="date-field">
                <span>Date</span>
                {dialog.moveToToday?<p className="muted">{fromKey(today).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'})}</p>:<DatePicker label="Event or task date" value={dialog.date} onChange={value=>change('date',value)}/>}
              </div>
            )}
            {dialog.type === "event" ? (
              <>
                <div className="row time-fields">
                  {timeField("Starts", "start")}
                  {timeField("Ends", "end")}
                </div>
                <p className="muted">Type a time, such as 4:30 PM or 16:30, or choose one with the arrow.</p>
                <label className="inline-check overnight-toggle"><input type="checkbox" checked={Boolean(dialog.endNextDay)} onChange={e=>change('endNextDay',e.target.checked)}/>Ends next day</label>
                <EventReminders dialog={dialog} tier={tier} temporary={temporary} onChange={patch=>setDialog(old=>({...old,...patch}))}/>
                <RecurrenceSettings date={dialog.date} value={dialog.recurrence} onChange={value=>change('recurrence',value)}/>
                <label>
                  Description
                  <textarea value={dialog.description} onChange={(e) => change("description", e.target.value)} />
                </label>
                {(dialog.description.match(/https?:\/\/[^\s]+/g) || []).map((url, index) => (
                  <p key={index}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></p>
                ))}
                <label>
                  Color
                  <div className="color-control">
                    <span
                      className="color-swatch"
                      style={{ background: eventColor(dialog.color) }}
                      aria-hidden="true"
                    />
                    <select
                      aria-label="Color"
                      value={dialog.color}
                      onChange={(e) => change("color", e.target.value)}
                    >
                      {(colorOptions.includes(dialog.color) ? colorOptions : [...colorOptions,dialog.color]).map((color) => (
                        <option key={color} value={color} disabled={!colorOptions.includes(color)}>{color}{!colorOptions.includes(color)?' (saved color)':''}</option>
                      ))}
                    </select>
                  </div>
                </label>
              </>
            ) : !dialog.global && (
              <label>
                Repeat
                <select disabled={Boolean(dialog.moveToToday)&&data.tasks.find(t=>t.id===dialog.id)?.repeat!=='none'} value={dialog.repeat} onChange={(e) => change("repeat", e.target.value)}>
                  <option value="none">Does not repeat</option>
                  <option value="daily">Every day</option>
                  <option value="weekly">Every week on this weekday</option>
                </select>
              </label>
            )}
            {dialog.type==='task'&&<TaskReminder dialog={dialog} tier={tier} temporary={temporary} onChange={taskReminder=>change('taskReminder',taskReminder)}/>}
            {dialog.type==='task'&&dialog.id&&!dialog.global&&taskCarryover(data.tasks.find(t=>t.id===dialog.id)||{},dialog.taskOccurrenceDate,today)&&<div className="task-move-option"><button type="button" disabled={Boolean(dialog.moveToToday)} onClick={()=>setDialog(old=>({...old,date:today,repeat:data.tasks.find(t=>t.id===old.id)?.repeat==='none'?old.repeat:'none',moveToToday:true}))}>Move to today</button><p className="muted">{dialog.moveToToday?'Save to move this task to today.':'Keep this task, with today as its date.'}{data.tasks.find(t=>t.id===dialog.id)?.repeat!=='none'?' Only this occurrence moves; the future schedule stays the same.':''}{!paid&&data.tasks.find(t=>t.id===dialog.id)?.tagId&&data.tasks.find(t=>t.id===dialog.id)?.repeat!=='none'?' Tags are not part of Free; the moved occurrence will have no tag.':''}</p></div>}
            {paid && <><label>Tag<select value={dialog.tagId||''} onChange={e=>{const tagId=e.target.value||null,tag=tagsOf(data).find(t=>t.id===tagId);setDialog(old=>({...old,tagId,...(old.type==='event'&&tag?{color:tag.color}:{})}));}}><option value="">No tag</option>{tagsOf(data).map(tag=><option key={tag.id} value={tag.id} disabled={tagFull(tag)}>{tag.name}{tagFull(tag)?' · full':''}</option>)}</select></label>{dialog.type==='event'&&dialog.recurrence&&<p className="muted">Tag changes apply to the entire series, including its default color. You can choose a different event color after selecting a tag.</p>}{!tagsOf(data).length&&<p className="muted">Create tags in Account settings → Tags. Tag selection is optional.</p>}</>}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row actions">
              {dialog.id && (
                <button type="button" onClick={() => {
                  if(dialog.type==='event'){deleteEvent();return;}
                  remove(dialog.type === "event" ? "events" : "tasks", dialog.id);
                  setDialog(null);
                }}>Delete</button>
              )}
              <button type="button" onClick={() => setDialog(null)}>Cancel</button>
              <button className="primary" type="submit">Save</button>
            </div>
          </form>
        </div>
      )}
      {seriesAction && <div className="backdrop"><section className="dialog" role="dialog" aria-modal="true" aria-label={seriesAction.action==='delete'?'Delete repeating event':'Edit repeating event'}>
        <div className="heading"><h2>{seriesAction.action==='delete'?'Delete repeating event':'Edit repeating event'}</h2><button aria-label="Close" onClick={()=>setSeriesAction(null)}>×</button></div>
        <fieldset className="series-scope"><legend>Apply {seriesAction.action==='delete'?'deletion':'changes'} to</legend>{[['this','This event'],['following','This and following events'],['all','All events']].map(([scope,label])=><label className="inline-check" key={scope}><input type="radio" name="series-scope" checked={seriesAction.scope===scope} disabled={scope==='this' && seriesAction.recurrenceChanged} onChange={()=>setSeriesAction(old=>({...old,scope}))}/>{label}</label>)}</fieldset>
        {seriesAction.recurrenceChanged && <p className="muted">Repeat changes apply to this and following events, or all events.</p>}
        {seriesAction.action==='save' && seriesAction.scope!=='this' && (seriesAction.recurrenceChanged || seriesAction.edited.date!==seriesAction.previous.date) && <p className="muted">Changing the date or repeat schedule clears individual changes and cancellations for the affected part of the series.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row actions"><button onClick={()=>{setSeriesAction(null);setError('');}}>Cancel</button><button className="primary" onClick={applySeries}>{seriesAction.action==='delete'?'Delete':'Save'}</button></div>
      </section></div>}
    </div>
  );
}
