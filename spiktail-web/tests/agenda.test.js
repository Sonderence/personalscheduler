import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agendaForDate, briefClock } from '../shared/agenda.js';
import { validateState } from '../shared/validation.js';
const task=(id,extra={})=>({id,title:id,date:'2026-10-27',global:false,repeat:'none',description:'',...extra});
test('agenda counts only incomplete selected-day/global tasks, retains completed rows and preserves earlier events',()=>{
  const data={theme:'Spiketail',history:[],tasks:[task('today'),task('done',{done:{'2026-10-27':true}}),task('global',{global:true}),task('global-done',{global:true,completedAt:Date.now()}),task('tomorrow',{date:'2026-10-28'}),task('weekly',{date:'2026-10-20',repeat:'weekly'})],events:['15:00','08:00'].map((start,i)=>({id:'e'+i,title:'Event '+i,date:'2026-10-27',start,end:start.replace(':00',':30'),color:'Green',global:false,repeat:'none',description:''}))};
  const today=agendaForDate(data,'2026-10-27','2026-10-27');
  assert.equal(today.taskCount,3);assert.equal(today.tasks.length,3);assert.equal(today.globals.length,2);assert.deepEqual(today.events.map(e=>e.start),['08:00','15:00']);
  assert.equal(agendaForDate(data,'2026-10-28','2026-10-27').tasks[0].id,'tomorrow');
  const before=JSON.stringify(data);agendaForDate(data,'2026-10-20','2026-10-27');assert.equal(JSON.stringify(data),before);
});
test('brief eligibility uses local 4 AM inclusive and 6 PM exclusive boundaries across DST and time zones',()=>{
  for(const [instant,eligible] of [['2026-10-27T08:59:59Z',false],['2026-10-27T09:00:00Z',true],['2026-10-27T22:59:59Z',true],['2026-10-27T23:00:00Z',false]])assert.equal(briefClock('America/Chicago',new Date(instant)).eligible,eligible);
  assert.deepEqual(briefClock('America/Chicago',new Date('2026-11-01T10:00:00Z')),{day:'2026-11-01',eligible:true});
  assert.equal(briefClock('Pacific/Auckland',new Date('2026-10-27T15:00:00Z')).day,'2026-10-28');
  assert.throws(()=>briefClock('not-a-time-zone'));assert.throws(()=>briefClock(null));
});
test('agenda settings validate booleans and preserve unrelated theme preferences',()=>{
  const data={events:[],tasks:[],history:[],theme:'Spiketail',preferences:{agenda:{bannerEnabled:false,expanded:false}}};
  assert.deepEqual(validateState(data).preferences,data.preferences);
  for(const bad of [null,[],{bannerEnabled:'false'},{expanded:1},{seenDate:'2026-10-27'}])assert.throws(()=>validateState({...data,preferences:{agenda:bad}}));
});
