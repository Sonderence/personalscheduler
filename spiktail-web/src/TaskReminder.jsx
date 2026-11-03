import { useReminders } from './reminder-context';
import { TimeZoneSelect } from './TimeZoneSelect';
import { dateKey } from '../shared/calendar';
import { DELIVERY_LABELS, reminderDeliveryOptions } from './reminder-options';

export function TaskReminder({dialog,onChange,tier,temporary}){
  const context=useReminders(),reminder=dialog.taskReminder;
  if(temporary)return <p className="muted">Task reminders require a signed-in account and aren’t sent from this preview.</p>;
  const deliveries=reminderDeliveryOptions(context?.settings,tier);
  if(!deliveries.length)return null;
  const update=patch=>onChange({...reminder,...patch});
  return <fieldset className="reminder-editor" disabled={!context?.settings}>
    <legend>Task reminder</legend>
    <label className="inline-check overnight-toggle"><input type="checkbox" checked={Boolean(reminder)} onChange={e=>onChange(e.target.checked?{time:'09:00',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,delivery:deliveries[0],...(dialog.global?{date:dateKey(new Date())}:{})}:null)}/>Remind me about this task</label>
    {reminder&&<>
      {dialog.global&&<label>Reminder date<input aria-label="Task reminder date" type="date" required value={reminder.date} onChange={e=>update({date:e.target.value})}/></label>}
      <label>Reminder time<input aria-label="Task reminder time" type="time" required value={reminder.time} onChange={e=>update({time:e.target.value})}/></label>
      <TimeZoneSelect label="Task reminder time zone" value={reminder.timeZone} onChange={timeZone=>update({timeZone})}/>
      <label>Delivery<select aria-label="Task reminder delivery" value={deliveries.includes(reminder.delivery)?reminder.delivery:''} onChange={e=>update({delivery:e.target.value})}>{!deliveries.includes(reminder.delivery)&&<option value="" disabled>Saved delivery is off</option>}{deliveries.map(option=><option key={option} value={option}>{DELIVERY_LABELS[option]}</option>)}</select></label>
      <p className="muted">{dialog.global?'One reminder on the selected date.':dialog.repeat==='none'?'One reminder on the task’s date.':'Reminds at this time on each scheduled day.'} Completed and deleted tasks won’t send reminders. Delivery follows your enabled channels in account settings.</p>
    </>}
  </fieldset>;
}
