import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_REMINDER_SETTINGS, dueReminders, validateReminderSettings, validateReminderTier, wallInstant, quietAt } from '../shared/reminders.js';
import { validateState, requireValue } from '../shared/validation.js';
import { makeRecurrence, expandEvents, changeSeries, eventDetails } from '../shared/recurrence.js';
import { deliveryId, validateSubscription } from '../server/reminders.js';

const event={id:'event',title:'Private event',type:'event',date:'2026-11-02',start:'10:00',end:'11:00',description:'',global:false,repeat:'none',color:'Green',reminders:[{minutes:10,delivery:'both'}],reminderTimeZone:'America/Chicago'};
const data=events=>({events,tasks:[],history:[],theme:'Spiketail'});
const settings={...DEFAULT_REMINDER_SETTINGS,enabled:true,inApp:true,device:true,email:true,timeZone:'America/Chicago'};
const now=new Date('2026-11-02T15:50:00Z');

test('opt-in delivery respects channels, tiers, exact times, quiet hours and stale expiry',()=>{
  assert.deepEqual(dueReminders(data([event]),DEFAULT_REMINDER_SETTINGS,'pro',now),[]);
  assert.deepEqual(dueReminders(data([event]),{...settings,enabled:false},'pro',now),[]);
  assert.equal(validateReminderSettings({...DEFAULT_REMINDER_SETTINGS},'free',requireValue).enabled,false);
  assert.throws(()=>validateReminderSettings({...DEFAULT_REMINDER_SETTINGS,enabled:'false'},'free',requireValue));
  assert.deepEqual(dueReminders(data([event]),settings,'pro',new Date(+now-1)),[]);
  assert.deepEqual(dueReminders(data([event]),settings,'pro',now).map(r=>r.channel),['inApp','device','email']);
  assert.deepEqual(dueReminders(data([event]),settings,'free',now).map(r=>r.channel),['inApp','device']);
  assert.equal(dueReminders(data([event]),settings,'pro',new Date(+now+300001)).length,0);
  assert.equal(dueReminders(data([event]),{...settings,quietEnabled:true,quietStart:'09:00',quietEnd:'11:00'},'pro',now).length,0);
  const atStart={...event,reminders:[{minutes:0,delivery:'notification'}]};
  assert.equal(dueReminders(data([atStart]),settings,'free',new Date('2026-11-02T16:00:00Z')).length,2);
  assert.equal(dueReminders(data([atStart]),settings,'free',new Date('2026-11-02T16:01:00Z')).length,0);
});
test('legacy events never acquire reminders implicitly and deletion/rescheduling cancels due work',()=>{
  const legacy={...event};delete legacy.reminders;delete legacy.reminderTimeZone;
  assert.equal(dueReminders(data([legacy]),settings,'pro',now).length,0);
  assert.equal(dueReminders(data([]),settings,'pro',now).length,0);
  assert.equal(dueReminders(data([{...event,start:'12:00'}]),settings,'pro',now).length,0);
});
test('time zones are independent of the server locale and DST gaps/repeats have explicit behavior',()=>{
  assert.equal(new Date(wallInstant('2026-11-02','10:00','America/Chicago')).toISOString(),'2026-11-02T16:00:00.000Z');
  assert.equal(new Date(wallInstant('2026-07-02','10:00','America/Chicago')).toISOString(),'2026-07-02T15:00:00.000Z');
  assert.equal(wallInstant('2026-03-08','02:30','America/Chicago'),null);
  assert.equal(new Date(wallInstant('2026-11-01','01:30','America/Chicago')).toISOString(),'2026-11-01T06:30:00.000Z');
  assert.equal(quietAt(Date.parse('2026-11-03T05:00:00Z'),{...settings,quietEnabled:true}),true);
});
test('recurring exceptions can cancel, reschedule or change a reminder without changing other occurrences',()=>{
  const series={...event,recurrence:makeRecurrence('daily',event.date)};
  assert.equal(dueReminders(data([series]),settings,'pro',now).length,3);
  assert.equal(dueReminders(data([{...series,exceptions:{[event.date]:null}}]),settings,'pro',now).length,0);
  const edited={...event,reminders:[]};
  const result=changeSeries([series],{seriesId:event.id,originalDate:event.date,edited:{...series,...edited},previous:eventDetails(series),scope:'this',action:'save'});
  assert.equal(dueReminders(data(result),settings,'pro',now).length,0);
  assert.equal(expandEvents(result,'2026-11-03','2026-11-03')[0].reminders.length,1);
  validateState(data(result));
});
test('server rejects invalid reminder configuration and enforces 1/3/5 slots and paid email',()=>{
  const reminders=Array.from({length:5},(_,i)=>({minutes:i*10,delivery:'notification'}));
  for(const [tier,limit] of [['free',1],['premium',3],['pro',5]]){
    const next=data([{...event,reminders:reminders.slice(0,limit)}]);
    validateReminderTier(next,data([]),tier,requireValue);
    if(limit<5)assert.throws(()=>validateReminderTier(data([{...event,reminders:reminders.slice(0,limit+1)}]),data([]),tier,requireValue));
  }
  assert.throws(()=>validateReminderTier(data([event]),data([]),'free',requireValue),/Premium/);
  assert.throws(()=>validateReminderSettings(settings,'free',requireValue),/Premium/);
  const saved={...settings,defaults:reminders};
  validateReminderSettings({...saved,hideDetails:false},'free',requireValue,saved);
  assert.throws(()=>validateReminderSettings({...saved,defaults:[...reminders,{minutes:999,delivery:'notification'}]},'free',requireValue,saved));
  for(const patch of [{reminders:[{minutes:-1,delivery:'notification'}]},{reminders:[{minutes:40321,delivery:'email'}]},{reminders:[{minutes:1.5,delivery:'notification'}]},{reminderTimeZone:'MadeUp/Zone'},{reminders:[...event.reminders,...event.reminders]}])assert.throws(()=>validateState(data([{...event,...patch}])));
  validateReminderTier(data([event]),data([event]),'free',requireValue); // Preserve existing paid data after downgrade.
});
test('push endpoints cannot be used as an arbitrary server-side URL fetch',()=>{
  const keys={p256dh:'A'.repeat(87),auth:'A'.repeat(22)};
  for(const endpoint of ['https://127.0.0.1/private','http://fcm.googleapis.com/push','https://fcm.googleapis.com.evil.test/push','https://fcm.googleapis.com:444/push','https://user:pass@web.push.apple.com/test'])assert.throws(()=>validateSubscription({endpoint,keys}));
  for(const endpoint of ['https://fcm.googleapis.com/fcm/send/abc','https://updates.push.services.mozilla.com/wpush/v2/abc','https://web.push.apple.com/abc'])assert.equal(validateSubscription({endpoint,keys}).endpoint,endpoint);
});
test('stable idempotency keys isolate accounts, occurrences, channels and devices while allowing fresh titles',()=>{
  const r=dueReminders(data([event]),settings,'pro',now)[0];
  assert.equal(deliveryId('A',r),deliveryId('A',{...r,title:'Updated'}));
  for(const other of [deliveryId('B',r),deliveryId('A',{...r,channel:'email'}),deliveryId('A',{...r,occurrence:'2026-11-03'}),deliveryId('A',r,'another-device')])assert.notEqual(deliveryId('A',r),other);
});
