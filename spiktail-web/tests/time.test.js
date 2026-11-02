import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTime, shiftEventTime } from '../shared/time.js';
test('typed times normalize AM/PM and 24-hour input and reject invalid times',()=>{
  for(const [text,value] of [['4pm','16:00'],['4:07 PM','16:07'],[' 16:07 ','16:07'],['1607','16:07'],['7','07:00'],['12am','00:00'],['12 PM','12:00'],['midnight','00:00'],['noon','12:00'],['23:59','23:59']])assert.equal(parseTime(text),value);
  for(const text of ['','24:00','25:17','13pm','0am','4:99 pm','tomorrow','4:2','-1:00'])assert.equal(parseTime(text),null);
});
test('paired times move only when crossed, keeping the existing duration',()=>{
  const e={start:'16:00',end:'17:00',endNextDay:false,date:'2026-11-02'};
  assert.equal(shiftEventTime(e,'start','16:30').end,'17:00');assert.equal(shiftEventTime(e,'end','18:00').start,'16:00');
  assert.equal(shiftEventTime(e,'start','19:00').end,'20:00');assert.equal(shiftEventTime(e,'end','15:00').start,'14:00');
  assert.equal(shiftEventTime({...e,end:'18:00'},'start','19:00').end,'21:00');
  assert.equal(shiftEventTime(e,'start','17:00').end,'18:00');assert.equal(shiftEventTime(e,'end','16:00').start,'15:00');
});
test('time coupling preserves overnight ordering and the explicit end-of-day option',()=>{
  const e={start:'16:00',end:'17:00',endNextDay:false,date:'2026-11-02'};
  const late=shiftEventTime(e,'start','23:30');assert.equal(late.end,'00:30');assert.equal(late.endNextDay,true);assert.equal(late.date,e.date);
  const early=shiftEventTime(e,'end','00:30');assert.equal(early.start,'23:30');assert.equal(early.endNextDay,true);
  const overnight={...e,start:'23:00',end:'01:00',endNextDay:true};assert.equal(shiftEventTime(overnight,'start','22:00').end,'01:00');assert.equal(shiftEventTime(overnight,'end','02:00').start,'23:00');
  assert.equal(shiftEventTime(overnight,'start','00:30').endNextDay,false);assert.equal(shiftEventTime(overnight,'end','23:59').endNextDay,false);
});
