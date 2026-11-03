import { TimeZoneSelect } from './TimeZoneSelect';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { ReminderContext, useReminders } from './reminder-context';
import { DEFAULT_REMINDER_SETTINGS, reminderLimit, paidReminders } from '../shared/reminders';
import './reminders.css';
import { DELIVERY_LABELS, reminderDeliveryOptions } from './reminder-options';

export function ReminderProvider({children,onOpen}){
  const [settings,setSettings]=useState(null),[config,setConfig]=useState(null),[error,setError]=useState(''),[toasts,setToasts]=useState([]);
  const seen=useRef(new Set());
  const refresh=useCallback(async()=>{try{const result=await api('/reminders/settings');if(Object.hasOwn(result,'settings')){setSettings(result.hasSavedSettings===false?{...result.settings,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}:result.settings);if(result.settings?.enabled===false)setToasts([]);setConfig(result);setError('');}}catch(e){setError(e.message);}},[]);
  useEffect(()=>{const initial=setTimeout(refresh,0);const timer=setInterval(()=>{if(document.visibilityState==='visible')refresh();},30000);window.addEventListener('focus',refresh);return()=>{clearTimeout(initial);clearInterval(timer);window.removeEventListener('focus',refresh);};},[refresh]);
  useEffect(()=>{
    if(settings?.enabled===false||!settings?.inApp)return;
    let alive=true;
    async function poll(){if(document.visibilityState!=='visible')return;try{const result=await api('/reminders/inbox');if(!alive)return;const fresh=(result.reminders||[]).filter(r=>!seen.current.has(r.id));for(const r of fresh)seen.current.add(r.id);if(fresh.length)setToasts(old=>[...old,...fresh].slice(-3));}catch{/* Sync status handles session expiry. Retry on the next visible poll. */}}
    poll();const timer=setInterval(poll,30000);window.addEventListener('focus',poll);return()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',poll);};
  },[settings?.inApp,settings?.enabled]);
  const value={settings,config,error,refresh,save:async next=>{const result=await api('/reminders/settings',{settings:next},'PUT');setSettings(result.settings);if(result.settings.enabled===false)setToasts([]);}};
  async function dismiss(id){setToasts(old=>old.filter(r=>r.id!==id));try{await api('/reminders/dismiss',{id});}catch{/* Local dismissal remains effective; claims prevent repeated delivery. */}}
  return <ReminderContext.Provider value={value}>{children}<section className="reminder-toasts" aria-label="Event and task reminders" aria-live="polite" aria-relevant="additions">{(settings?.enabled===false?[]:toasts).map(r=><article className="reminder-toast" key={r.id}><div className="heading"><strong>{r.kind==='task'?'Task reminder':'Event reminder'}</strong><button aria-label={`Dismiss reminder for ${r.title}`} onClick={()=>dismiss(r.id)}>×</button></div><p>{r.title}</p><p className="muted">{r.date} · {r.start} ({r.timeZone})</p><button className="text-link" onClick={()=>{onOpen(r);dismiss(r.id);}}>{r.kind==='task'?'Open task':'Open event'}</button></article>)}</section></ReminderContext.Provider>;
}

function ReminderTiming({index,minutes,onChange}){
  const [unit,setUnit]=useState('minutes');
  const factors={minutes:1,hours:60,days:1440,weeks:10080};
  const effective=minutes%factors[unit]===0?unit:'minutes',factor=factors[effective];
  return <div className="reminder-timing"><label>Time before<input aria-label={`Reminder ${index+1} time before`} type="number" min="0" max={Math.floor(40320/factor)} step="1" required value={minutes/factor} onChange={e=>onChange(Number(e.target.value)*factor)}/></label><label>Unit<select aria-label={`Reminder ${index+1} unit`} value={effective} onChange={e=>{const next=e.target.value;setUnit(next);onChange(Math.min(40320,minutes/factor*factors[next]));}}>{Object.keys(factors).map(name=><option key={name} value={name}>{name}</option>)}</select></label></div>;
}

export function ReminderRows({value,onChange,tier,disabled=false,deliveries}){
  const limit=reminderLimit(tier),paid=paidReminders(tier),options=deliveries||['notification','email','both'];
  function change(index,patch){onChange(value.map((r,i)=>i===index?{...r,...patch}:r));}
  return <fieldset className="reminder-editor" disabled={disabled}><legend>Event reminders</legend><p className="muted">{limit===1?'One reminder':`Up to ${limit} reminders`} per event. Notification uses your enabled device and in-app channels. {deliveries?'Delivery choices follow your enabled channels in account settings.':'Both also sends email. Email requires Premium or Pro.'}</p>{value.map((r,i)=><div className="reminder-row" key={i}><label>Delivery<select aria-label={`Reminder ${i+1} delivery`} value={options.includes(r.delivery)?r.delivery:''} onChange={e=>change(i,{delivery:e.target.value})}>{!options.includes(r.delivery)&&<option value="" disabled>Saved delivery is off</option>}{options.map(option=><option key={option} value={option} disabled={option!=='notification'&&!paid}>{DELIVERY_LABELS[option]}</option>)}</select></label><ReminderTiming index={i} minutes={r.minutes} onChange={minutes=>change(i,{minutes})}/><button type="button" aria-label={`Remove reminder ${i+1}`} onClick={()=>onChange(value.filter((_,n)=>n!==i))}>×</button></div>)}<button type="button" className="text-link" disabled={value.length>=limit} title={value.length>=limit?'Your plan’s reminder limit has been reached.':undefined} onClick={()=>{const minutes=[10,30,60,1440,10080].find(n=>!value.some(r=>r.minutes===n));onChange([...value,{minutes,delivery:options[0]}]);}}>+ Add reminder</button><p className="muted">Custom times: 0–40,320 minutes (four weeks). Each time must be different. Turning a channel off in settings prevents delivery on that channel.</p></fieldset>;
}

export function EventReminders({dialog,onChange,tier,temporary}){
  const context=useReminders();
  if(temporary)return <p className="muted">Reminders require a signed-in account and aren’t sent from this preview.</p>;
  const deliveries=reminderDeliveryOptions(context?.settings,tier);
  if(!deliveries.length)return null;
  return <><ReminderRows deliveries={deliveries} disabled={!context?.settings} tier={tier} value={dialog.reminders||[]} onChange={list=>onChange({reminders:list,reminderTimeZone:dialog.reminderTimeZone||Intl.DateTimeFormat().resolvedOptions().timeZone})}/>{dialog.reminders?.length>0&&<><TimeZoneSelect label="Reminder time zone" value={dialog.reminderTimeZone||Intl.DateTimeFormat().resolvedOptions().timeZone} onChange={reminderTimeZone=>onChange({reminderTimeZone})} disabled={!context?.settings}/><p className="muted">New events start with this device’s time zone. Reminder times stay anchored to the selected zone when you travel.</p></>}</>;
}

export function EventNotificationSettings({tier}){
  const context=useReminders();
  const [draft,setDraft]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const settings=draft||context?.settings||DEFAULT_REMINDER_SETTINGS;
  const enabled=settings.enabled!==false;
  const permission=typeof Notification==='undefined'?'unsupported':Notification.permission;
  const supported=typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&permission!=='unsupported';
  function update(patch){setDraft({...settings,...patch});setMessage('');}
  async function perform(action){setBusy(true);setMessage('');try{await action();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  async function toggleReminders(){
    const nextEnabled=!enabled;
    await context.save({...context.settings,enabled:nextEnabled});
    setDraft(old=>old?{...old,enabled:nextEnabled}:null);
    setMessage(nextEnabled?'Reminders turned on.':'Reminders turned off. Your saved preferences are kept.');
  }
  async function enable(){
    // Called directly by a click: never prompt for permission on page load.
    const allowed=await Notification.requestPermission();if(allowed!=='granted')throw new Error('Notifications are blocked. You can allow them in this browser’s site settings.');
    const registration=await navigator.serviceWorker.register('/reminder-sw.js',{scope:'/'});await navigator.serviceWorker.ready;
    const bytes=Uint8Array.from(atob(context.config.pushPublicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
    await api('/reminders/device',{subscription:subscription.toJSON()});
    const next={...settings,device:true};
    await context.save(next);setDraft(null);await context.refresh();setMessage('Notifications enabled on this device.');
  }
  return <section className="panel"><div className="reminder-master-heading"><h3>Event and task reminders</h3><button type="button" className="reminder-master-switch" role="switch" aria-label="Event and task reminders" aria-checked={enabled} aria-describedby="event-reminders-state" disabled={busy||!context?.settings} onClick={()=>perform(toggleReminders)}/></div><p id="event-reminders-state" className="muted">{enabled?'On · Choose your delivery channels below.':'Off · Automatic device, email, and in-app event and task reminders are paused. Your saved reminders and channel preferences are kept.'}</p><p className="muted">Reminders are opt-in. Defaults apply only to new events; tasks have optional reminders you set individually. Existing items keep their saved reminders. Changes sync across devices.</p>{context?.error&&<p role="alert">{context.error}</p>}{context?.config?.configured===false&&<p role="status">Event reminders haven’t been enabled by the project owner yet.</p>}<form onSubmit={e=>{e.preventDefault();perform(async()=>{await context.save(settings);setDraft(null);setMessage('Reminder preferences saved.');});}}><fieldset className="reminder-delivery-channels" disabled={busy||!context?.settings||!enabled}><legend>Delivery channels</legend><label className="settings-toggle"><input type="checkbox" checked={settings.inApp} onChange={e=>update({inApp:e.target.checked})}/>In-app reminders</label><label className="settings-toggle"><input type="checkbox" checked={settings.device} onChange={e=>update({device:e.target.checked})}/>Device notifications</label><label className="settings-toggle"><input type="checkbox" checked={settings.email} disabled={!paidReminders(tier)} onChange={e=>update({email:e.target.checked})}/>Email reminders{!paidReminders(tier)?' · Premium and Pro':''}</label><p className="muted">In-app reminders appear quietly in a corner while Spiketail is open. Device permission is separate for each browser. Email goes to your verified account address.</p><label className="settings-toggle"><input type="checkbox" checked={settings.hideDetails} onChange={e=>update({hideDetails:e.target.checked})}/>Hide event details in device notifications</label><TimeZoneSelect label="Reminder preferences time zone" value={settings.timeZone} onChange={timeZone=>update({timeZone})}/><p className="muted">Initially chosen from this device, then saved across your account. Used for quiet hours. New events start with their device’s time zone.</p><label className="settings-toggle"><input type="checkbox" checked={settings.quietEnabled} onChange={e=>update({quietEnabled:e.target.checked})}/>Quiet hours</label>{settings.quietEnabled&&<><div className="row"><label>Quiet hours start<input type="time" required value={settings.quietStart} onChange={e=>update({quietStart:e.target.value})}/></label><label>Quiet hours end<input type="time" required value={settings.quietEnd} onChange={e=>update({quietEnd:e.target.value})}/></label></div><p className="muted">Reminders scheduled during quiet hours are skipped on all channels, not postponed. The operating system’s Focus settings can also silence device notifications.</p></>}</fieldset>{settings.defaults.length>reminderLimit(tier)&&<p className="muted">Your saved defaults are preserved from a higher tier. New events use this plan’s reminder limit. Reduce the defaults to this plan’s limit before changing them.</p>}<ReminderRows tier={tier} value={settings.defaults} onChange={defaults=>update({defaults})} disabled={busy||!context?.settings||!enabled}/><button className="primary" disabled={busy||!context?.settings}>Save reminder preferences</button></form><h3>This device</h3><p className="muted">Permission: {permission}. {context?.config?.deviceEnabled?'Registered for this sign-in.':'Not registered for this sign-in.'}</p><p className="muted">On iPhone or iPad, first add Spiketail to your Home Screen, then enable notifications there. Delivery depends on browser support, connectivity, and system settings. Signing out disconnects this device.</p><div className="settings-buttons"><button disabled={busy||!enabled||!supported||!context?.config?.pushPublicKey} onClick={()=>perform(enable)}>Enable on this device</button><button disabled={busy||!enabled||!context?.config?.deviceEnabled} onClick={()=>perform(async()=>{await api('/reminders/test',{});setMessage('Test notification sent. Check your system notifications.');})}>Send test notification</button><button disabled={busy||!context?.config?.deviceEnabled} onClick={()=>perform(async()=>{await api('/reminders/device',{},'DELETE');const registration=await navigator.serviceWorker.getRegistration('/');const subscription=await registration?.pushManager.getSubscription();await subscription?.unsubscribe();await context.refresh();setMessage('This device is disconnected. Your other devices are unchanged.');})}>Disconnect this device</button></div>{!supported&&<p className="muted">Device notifications aren’t supported in this browser context. In-app and eligible email reminders remain available.</p>}{!context?.config?.pushPublicKey&&<p className="muted">Device notifications require server configuration before they can be enabled.</p>}{message&&<p role="status">{message}</p>}</section>;
}
