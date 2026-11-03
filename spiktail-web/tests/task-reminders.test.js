import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueReminders, reminderSettings, validateReminderTier, wallInstant } from '../shared/reminders.js';
import { requireValue, validateState } from '../shared/validation.js';
import { deliveryId } from '../server/reminder-common.js';
import { renderReminderEmail } from '../server/reminder-email-template.js';

const task={id:'t',title:'Read proposal',date:'2026-11-03',type:'task',global:false,repeat:'none',description:'',taskReminder:{time:'09:00',timeZone:'America/Chicago',delivery:'both'}};
const state=t=>({events:[],tasks:t,history:[],theme:'Spiketail'});
const settings={enabled:true,inApp:true,device:true,email:true,timeZone:'America/Chicago'};
const now=new Date('2026-11-03T15:00:00Z');
test('new accounts are off; existing explicit preferences and legacy channel opt-ins survive',()=>{
  assert.equal(reminderSettings().enabled,false);
  assert.equal(reminderSettings({inApp:true}).enabled,true);
  assert.equal(reminderSettings({enabled:false,inApp:true}).enabled,false);
  assert.equal(reminderSettings({enabled:true}).enabled,true);
  assert.deepEqual(dueReminders(state([task]),{},'pro',now),[]);
});
test('task reminders use chosen local time, existing tier channels, freshness and quiet-hour protections',()=>{
  assert.equal(dueReminders(state([task]),settings,'pro',now).length,3);
  assert.equal(dueReminders(state([task]),settings,'free',now).length,2);
  for(const patch of [{enabled:false},{quietEnabled:true,quietStart:'08:00',quietEnd:'10:00'}])assert.deepEqual(dueReminders(state([task]),{...settings,...patch},'pro',now),[]);
  for(const time of [new Date(+now-1),new Date(+now+300001)])assert.deepEqual(dueReminders(state([task]),settings,'pro',time),[]);
  assert.equal(dueReminders(state([task]),settings,'pro',new Date(+now+60000)).length,3);
});
test('daily and weekly recurring tasks remind once per incomplete occurrence; global reminders use an explicit date',()=>{
  for(const patch of [{done:{'2026-11-03':true}},{skippedDates:['2026-11-03']},{taskReminder:null},{date:'2026-11-04'},{taskReminder:{...task.taskReminder,time:'10:00'}}])assert.equal(dueReminders(state([{...task,...patch}]),settings,'pro',now).length,0);
  const tomorrow=new Date('2026-11-04T15:00:00Z');
  assert.equal(dueReminders(state([{...task,repeat:'daily',done:{'2026-11-03':true}}]),settings,'pro',tomorrow).length,3);
  assert.equal(dueReminders(state([{...task,repeat:'weekly'}]),settings,'pro',tomorrow).length,0);
  assert.equal(dueReminders(state([{...task,repeat:'weekly'}]),settings,'pro',new Date('2026-11-10T15:00:00Z')).length,3);
  const global={...task,global:true,taskReminder:{...task.taskReminder,date:'2026-11-03'}};
  assert.equal(dueReminders(state([global]),settings,'pro',now).length,3);
  assert.equal(dueReminders(state([{...global,completedAt:+now}]),settings,'pro',now).length,0);
  assert.equal(dueReminders(state([global]),settings,'pro',tomorrow).length,0);
});
test('DST uses the earlier repeated time, skips gaps, and catches a fresh reminder across midnight',()=>{
  const t={...task,date:'2026-03-08',taskReminder:{...task.taskReminder,time:'02:30'}};
  assert.equal(wallInstant(t.date,'02:30','America/Chicago'),null);
  assert.equal(dueReminders(state([t]),settings,'pro',new Date('2026-03-08T08:30:00Z')).length,0);
  const repeated={...task,date:'2026-11-01',taskReminder:{...task.taskReminder,time:'01:30'}};
  assert.equal(dueReminders(state([repeated]),settings,'pro',new Date('2026-11-01T06:30:00Z')).length,3);
  assert.equal(dueReminders(state([repeated]),settings,'pro',new Date('2026-11-01T07:30:00Z')).length,0);
  assert.equal(dueReminders(state([{...task,taskReminder:{...task.taskReminder,time:'23:59'}}]),settings,'pro',new Date('2026-11-04T06:01:00Z')).length,3);
});
test('task reminder validation rejects malformed fields and forged email upgrades, preserving unchanged downgrade data',()=>{
  validateState(state([task]));
  for(const patch of [{time:'25:00'},{time:['09:00']},{timeZone:'made-up'},{delivery:'sms'},{date:'2026-11-03'},{userId:'another-account'}])assert.throws(()=>validateState(state([{...task,taskReminder:{...task.taskReminder,...patch}}])));
  assert.throws(()=>validateState(state([{...task,global:true}])));
  assert.throws(()=>validateState(state([{...task,global:true,taskReminder:{...task.taskReminder,date:'2026-02-30'}}])));
  assert.throws(()=>validateReminderTier(state([task]),state([]),'free',requireValue),/Premium/);
  validateReminderTier(state([task]),state([task]),'free',requireValue);
  validateReminderTier(state([{...task,taskReminder:null}]),state([task]),'free',requireValue);
});
test('task identities cannot collide with events and task emails retain branding with accurate copy',()=>{
  const [r]=dueReminders(state([task]),settings,'pro',now);
  assert.notEqual(deliveryId('u',r),deliveryId('u',{...r,kind:undefined,eventId:task.id}));
  assert.notEqual(deliveryId('u',r),deliveryId('other',r));
  const content=renderReminderEmail(r,'https://spiketailtasks.com');
  assert.match(content.html,/TASK REMINDER/);assert.match(content.text,/Task reminder/);
  assert.match(content.text,/At your chosen time/);assert.doesNotMatch(content.text,/At event start/);
});
