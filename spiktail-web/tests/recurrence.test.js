import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRecurrence, occurrenceDates, occurrenceRank, expandEvents, changeSeries, eventDetails } from '../shared/recurrence.js';
import { validateState } from '../shared/validation.js';
const base={id:'series',type:'event',title:'Meeting',date:'2026-10-26',start:'09:00',end:'10:00',endNextDay:false,color:'Green',global:false,repeat:'none',description:''};
const series=(preset='daily',date=base.date)=>({...base,date,recurrence:makeRecurrence(preset,date),exceptions:{}});
const validate=event=>validateState({events:[event],tasks:[],history:[],theme:'Spiketail'});
test('daily intervals, inclusive end dates and finite counts',()=>{
  const e=series();e.recurrence={...e.recurrence,interval:2,end:'until',until:'2026-11-01'};
  assert.deepEqual(occurrenceDates(e,'2026-10-26','2026-11-03'),['2026-10-26','2026-10-28','2026-10-30','2026-11-01']);
  e.recurrence={...e.recurrence,end:'count',count:2};assert.deepEqual(occurrenceDates(e,'2026-10-27','2026-11-03'),['2026-10-28']);
});
test('weekly intervals count selected days and use stable calendar weeks',()=>{
  const e=series('weekly','2026-10-28');e.recurrence={...e.recurrence,interval:2,weekdays:[1,3,5],end:'count',count:5};
  const dates=['2026-10-28','2026-10-30','2026-11-09','2026-11-11','2026-11-13'];assert.deepEqual(occurrenceDates(e,'2026-10-01','2026-12-01'),dates);
  dates.forEach((d,i)=>assert.equal(occurrenceRank(e,d),i+1));assert.equal(occurrenceRank(e,'2026-11-02'),null);
  assert.deepEqual(occurrenceDates(series('weekdays'),'2026-10-26','2026-11-01'),['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30']);
});
test('monthly date rules skip nonexistent dates; weekday rules support nth and last',()=>{
  const e=series('custom','2026-01-31');e.recurrence={...e.recurrence,frequency:'monthly',monthMode:'date'};
  assert.deepEqual(occurrenceDates(e,'2026-01-01','2026-05-31'),['2026-01-31','2026-03-31','2026-05-31']);
  const last=series('monthly','2026-01-26');assert.deepEqual(occurrenceDates(last,'2026-01-01','2026-04-30'),['2026-01-26','2026-02-23','2026-03-30','2026-04-27']);
  last.recurrence.ordinal=5;assert.deepEqual(occurrenceDates(last,'2026-01-01','2026-06-30'),['2026-03-30','2026-06-29']);
});
test('yearly leap-day recurrence skips nonleap years and validates count',()=>{
  const e=series('yearly','2024-02-29');e.recurrence={...e.recurrence,end:'count',count:3};
  assert.deepEqual(occurrenceDates(e,'2024-01-01','2035-01-01'),['2024-02-29','2028-02-29','2032-02-29']);assert.equal(occurrenceRank(e,'2032-02-29'),3);
  assert.equal(validate(e).events[0].recurrence.count,3);
});
test('never-ending rules query distant windows directly and keep wall-clock times through DST',()=>{
  const e=series('daily','2026-03-06');assert.equal(occurrenceDates(e,'9000-01-01','9000-01-07').length,7);
  const events=expandEvents([e],'2026-03-06','2026-03-10');assert.equal(events.length,5);assert.ok(events.every(e=>e.start==='09:00'));
});
test('cancelled occurrences still count; rescheduled instances appear in a different view window',()=>{
  const e=series();e.recurrence={...e.recurrence,end:'count',count:3};
  e.exceptions={'2026-10-27':null,'2026-10-28':{...eventDetails(e),date:'2026-12-01',title:'Moved meeting'}};
  validate(e);assert.equal(expandEvents([e],'2026-10-26','2026-10-30').length,1);
  const moved=expandEvents([e],'2026-12-01','2026-12-01');assert.equal(moved.length,1);assert.equal(moved[0].occurrenceDate,'2026-10-28');assert.equal(moved[0].seriesId,e.id);
});
test('overnight recurrence includes the previous evening when rendering its next day',()=>{
  const e={...series(),start:'23:30',end:'00:30',endNextDay:true};const visible=expandEvents([e],'2026-10-27','2026-10-27');assert.deepEqual(visible.map(e=>e.date),['2026-10-26','2026-10-27']);
});
test('delete one, following, and all scopes preserve the right occurrences',()=>{
  const e=series();const action={action:'delete',seriesId:e.id,originalDate:'2026-10-28'};
  const one=changeSeries([e],{...action,scope:'this'});assert.deepEqual(expandEvents(one,'2026-10-26','2026-10-30').map(e=>e.date),['2026-10-26','2026-10-27','2026-10-29','2026-10-30']);validate(one[0]);
  const future=changeSeries([e],{...action,scope:'following'});assert.deepEqual(occurrenceDates(future[0],'2026-10-26','2026-11-01'),['2026-10-26','2026-10-27']);validate(future[0]);
  assert.equal(changeSeries([e],{...action,scope:'all'}).length,0);
});
test('edit only one occurrence, or split the series while retaining remaining count',()=>{
  const e=series();e.recurrence={...e.recurrence,end:'count',count:5};
  const previous={...e,date:'2026-10-28'},edited={...previous,title:'Changed meeting'};
  const action={action:'save',seriesId:e.id,originalDate:previous.date,previous,edited};
  const one=changeSeries([e],{...action,scope:'this'});assert.equal(one[0].title,'Meeting');assert.equal(one[0].exceptions['2026-10-28'].title,'Changed meeting');validate(one[0]);
  const future=changeSeries([e],{...action,scope:'following'},()=> 'tail');assert.equal(future.length,2);assert.equal(future[1].recurrence.count,3);future.forEach(validate);
  assert.deepEqual(expandEvents(future,'2026-10-26','2026-11-01').map(e=>e.title),['Meeting','Meeting','Changed meeting','Changed meeting','Changed meeting']);
});
test('all-event edits update changed fields in exceptions without changing unrelated overrides',()=>{
  const e=series();e.exceptions['2026-10-27']={...eventDetails(e),date:'2026-10-27',title:'Custom title',start:'11:00',end:'12:00'};
  const previous={...e,date:'2026-10-28'},edited={...previous,color:'Red'};
  const result=changeSeries([e],{action:'save',scope:'all',seriesId:e.id,originalDate:previous.date,previous,edited})[0];
  assert.equal(result.color,'Red');assert.equal(result.exceptions['2026-10-27'].color,'Red');assert.equal(result.exceptions['2026-10-27'].title,'Custom title');assert.equal(result.exceptions['2026-10-27'].start,'11:00');validate(result);
});
test('moving all weekly events shifts weekdays while moving one keeps its original identity',()=>{
  const e=series('weekly'),previous={...e,date:'2026-11-02'},edited={...previous,date:'2026-11-03'};
  const action={action:'save',seriesId:e.id,originalDate:previous.date,previous,edited};
  const all=changeSeries([e],{...action,scope:'all'})[0];assert.equal(all.date,'2026-10-27');assert.deepEqual(all.recurrence.weekdays,[2]);validate(all);
  const one=changeSeries([e],{...action,scope:'this'})[0];assert.equal(one.exceptions['2026-11-02'].date,'2026-11-03');assert.deepEqual(one.recurrence.weekdays,[1]);validate(one);
});
test('moving monthly series reanchors to its actual first occurrence, not an unmatched lower bound',()=>{
  const e=series('monthly','2026-10-12');e.recurrence.ordinal=-1;
  const previous={...e,date:'2026-10-26'},edited={...previous,date:'2026-10-27'};
  const all=changeSeries([e],{action:'save',scope:'all',seriesId:e.id,originalDate:previous.date,previous,edited})[0];
  assert.equal(all.date,'2026-10-27');assert.equal(all.recurrence.ordinal,-1);assert.equal(all.recurrence.weekday,2);validate(all);
  const nextMonth={...previous,date:'2026-11-02'};
  const moved=changeSeries([e],{action:'save',scope:'all',seriesId:e.id,originalDate:previous.date,previous,edited:nextMonth})[0];
  assert.equal(moved.date,'2026-11-02');assert.equal(moved.recurrence.ordinal,1);validate(moved);
});
test('invalid and abusive rules or exceptions are rejected server-side',()=>{
  const e=series();
  for(const patch of [{interval:0},{interval:100},{frequency:'hourly'},{end:'count',count:731},{end:'until',until:'2025-01-01'},{frequency:'weekly',weekdays:[]},{frequency:'weekly',weekdays:[1,1]},{frequency:'monthly',monthMode:'weekday',ordinal:0}])assert.throws(()=>validate({...e,recurrence:{...e.recurrence,...patch}}));
  assert.throws(()=>validate({...e,exceptions:{'not-a-date':null}}));
  assert.throws(()=>validate({...e,exceptions:{'2026-10-25':null}}));
  assert.throws(()=>validate({...e,exceptions:{'2026-10-27':{...eventDetails(e),recurrence:e.recurrence}}}));
  const impossible=series('yearly','2025-02-01');impossible.recurrence={...impossible.recurrence,month:2,monthDay:29,interval:4};assert.throws(()=>validate(impossible));
});
