import { TagPill } from './Tags';
const time=value=>{const [h,m]=value.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
export function DailyAgenda({day,agenda,renderTasks,expanded,onExpanded,onAddDaily,onAddGlobal,onReminderSettings,tags=[]}){
  return <aside className="daily-sidebar agenda-sidebar"><details className="panel global-disclosure daily-agenda" open={expanded} onToggle={e=>{if(e.currentTarget.open!==expanded)onExpanded(e.currentTarget.open);}}>
    <summary aria-label={expanded?'Collapse daily agenda':'Expand daily agenda'}><h2>Daily agenda</h2><svg aria-hidden="true" className="disclosure-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg></summary>
    <p className="muted">{new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</p>
    <p className="muted">{agenda.events.length} {agenda.events.length===1?'event':'events'} · {agenda.taskCount} {agenda.taskCount===1?'task':'tasks'}</p>
    <h3>On your calendar</h3>{agenda.events.length?<ul className="agenda-events">{agenda.events.map(e=><li key={e.id}><span className="agenda-event-time">{e.date<day?'Continues':time(e.start)}</span><span>{e.title}<small>{e.date<day?'From previous day · until '+time(e.end):time(e.start)+' – '+time(e.end)+(e.endNextDay?' (next day)':'')}</small><TagPill tag={tags.find(t=>t.id===e.tagId)}/></span></li>)}</ul>:<p className="muted">No events scheduled.</p>}
    <div className="agenda-section-heading"><h3>Today’s tasks</h3><button className="text-link agenda-add-action" onClick={onAddDaily}><span aria-hidden="true">+</span> Add daily task</button></div><p className="muted">Tasks for this date. Unfinished tasks stay for two more days; completed tasks stay on their original day.</p>
    {agenda.tasks.length?renderTasks(agenda.tasks,day):<p className="muted">No tasks for this date.</p>}
    <div className="agenda-section-heading"><h3>Global tasks</h3><button className="text-link agenda-add-action" onClick={onAddGlobal}><span aria-hidden="true">+</span> Add global task</button></div><p className="muted">No dates. No rush. Completed tasks clear after 24 hours.</p>
    {agenda.globals.length?renderTasks(agenda.globals,day):<p className="muted">No global tasks.</p>}
    {onReminderSettings && <p className="agenda-reminder-settings"><button className="text-link" onClick={onReminderSettings}>Reminder settings</button></p>}
  </details></aside>;
}
