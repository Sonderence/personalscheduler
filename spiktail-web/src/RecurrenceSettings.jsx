import { makeRecurrence, WEEKDAYS, ordinalName } from '../shared/recurrence';
import { DatePicker } from './DatePicker';

export function RecurrenceSettings({date,value,onChange}){
  const anchor=new Date(`${date}T12:00:00`),weekday=anchor.getDay();
  const monthly=makeRecurrence('monthly',date);
  const preset=value?.preset || (value?'custom':'none');
  const monthlyLabel=preset==='monthly'?value:monthly;
  const annual=preset==='yearly'?new Date(2000,value.month-1,value.monthDay):anchor;
  function update(patch){onChange({...value,...patch,preset:'custom'});}
  function unit(frequency){const anchorRule=makeRecurrence('custom',date);update({frequency,month:anchorRule.month,monthDay:anchorRule.monthDay,monthMode:'date',weekday:anchorRule.weekday,ordinal:anchorRule.ordinal});}
  return <div className="recurrence-settings">
    <label>Repeat<select aria-label="Event repeat" value={preset} onChange={e=>onChange(e.target.value==='custom' && value?{...value,preset:'custom'}:makeRecurrence(e.target.value,date))}>
      <option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly on {WEEKDAYS[preset==='weekly'?value.weekdays[0]:weekday]}</option>
      <option value="monthly">Monthly on the {ordinalName(monthlyLabel.ordinal)} {WEEKDAYS[monthlyLabel.weekday]}</option>
      <option value="yearly">Annually on {annual.toLocaleDateString(undefined,{month:'long',day:'numeric'})}</option>
      <option value="weekdays">Every weekday (Monday to Friday)</option><option value="custom">Custom…</option>
    </select></label>
    {preset==='custom' && <fieldset className="custom-recurrence"><legend>Custom recurrence</legend>
      <div className="recurrence-interval"><label>Repeat every<input aria-label="Repeat interval" type="number" min="1" max="99" required value={value.interval} onChange={e=>update({interval:e.target.value===''?'':Number(e.target.value)})}/></label>
      <label>Unit<select aria-label="Repeat unit" value={value.frequency} onChange={e=>unit(e.target.value)}><option value="daily">day{value.interval===1?'':'s'}</option><option value="weekly">week{value.interval===1?'':'s'}</option><option value="monthly">month{value.interval===1?'':'s'}</option><option value="yearly">year{value.interval===1?'':'s'}</option></select></label></div>
      {value.frequency==='weekly' && <fieldset className="repeat-weekdays"><legend>Repeat on</legend><div>{WEEKDAYS.map((day,i)=><button key={day} type="button" aria-label={`Repeat on ${day}`} aria-pressed={value.weekdays.includes(i)} className={value.weekdays.includes(i)?'active':''} onClick={()=>update({weekdays:value.weekdays.includes(i)?value.weekdays.filter(d=>d!==i):[...value.weekdays,i].sort()})}>{day[0]}</button>)}</div></fieldset>}
      {value.frequency==='monthly' && <label>Repeat monthly<select aria-label="Monthly repeat pattern" value={value.monthMode==='date'?'date':String(value.ordinal)} onChange={e=>update(e.target.value==='date'?{monthMode:'date',monthDay:anchor.getDate()}:{monthMode:'weekday',weekday,ordinal:Number(e.target.value)})}>
        <option value="date">Monthly on day {value.monthMode==='date'?value.monthDay:anchor.getDate()}</option>
        {[...new Set([Math.ceil(anchor.getDate()/7),-1,value.monthMode==='weekday'?value.ordinal:monthly.ordinal])].map(n=><option key={n} value={n}>Monthly on the {ordinalName(n)} {WEEKDAYS[value.monthMode==='weekday'&&value.ordinal===n?value.weekday:weekday]}</option>)}
      </select></label>}
      {(value.frequency==='monthly' && value.monthMode==='date' && value.monthDay>28 || value.frequency==='yearly' && value.month===2 && value.monthDay===29) && <p className="muted">Dates that do not exist in a month or year are skipped.</p>}
      <fieldset className="repeat-ending"><legend>Ends</legend>
        <label className="inline-check"><input type="radio" name="recurrence-end" value="never" checked={value.end==='never'} onChange={()=>update({end:'never'})}/>Never</label>
        <label className="inline-check"><input type="radio" name="recurrence-end" value="until" checked={value.end==='until'} onChange={()=>update({end:'until'})}/>On a date</label>
        {value.end==='until' && <DatePicker label="Repeat end date" value={value.until} onChange={until=>update({until})}/>}
        <label className="inline-check"><input type="radio" name="recurrence-end" value="count" checked={value.end==='count'} onChange={()=>update({end:'count'})}/>After a number of occurrences</label>
        {value.end==='count' && <label>Occurrences<input aria-label="Occurrence count" type="number" min="1" max="730" required value={value.count} onChange={e=>update({count:e.target.value===''?'':Number(e.target.value)})}/></label>}
      </fieldset>
    </fieldset>}
  </div>;
}
