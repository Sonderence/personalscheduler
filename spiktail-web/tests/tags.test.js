import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateState } from '../shared/validation.js';
import { retainedTasks } from '../shared/calendar.js';
import { makeRecurrence, upcomingOccurrence } from '../shared/recurrence.js';
import { tagGroups, deleteTag, removeTagAssignment, applySeriesTag, cadence, activeTagCount, tagClock } from '../shared/tags.js';
const tag={id:'tag:work',name:'Work',color:'Green'};
const event=(id,extra={})=>({id,title:id,date:'2026-10-28',start:'14:00',end:'15:00',description:'',global:false,repeat:'none',color:'Red',tagId:tag.id,...extra});
const task=(id,extra={})=>({id,title:id,date:'2026-10-28',global:false,repeat:'none',description:'',tagId:tag.id,...extra});
const data=(extra={})=>({theme:'Spiketail',events:[],tasks:[],history:[],tags:[tag],...extra});
const now=new Date('2026-10-28T10:30:00');
test('only active assignments consume capacity and completion frees space without deleting associations',()=>{
  const tasks=Array.from({length:30},(_,i)=>task('active'+i,{global:true}));
  const state=data({tasks:[...tasks,...Array.from({length:40},(_,i)=>task('done'+i,{done:{'2026-10-28':true}}))],events:Array.from({length:40},(_,i)=>event('past'+i,{date:'2026-10-27'}))});
  validateState(state,now);assert.equal(activeTagCount(state,tag.id,now),30);assert.equal(state.tasks.length,70);assert.equal(state.events.length,40);
  assert.throws(()=>validateState({...state,tasks:state.tasks.map(t=>t.id==='done0'?{...t,done:{}}:t)},now),/30 active/);
  state.tasks[0].completedAt=now.getTime();assert.equal(activeTagCount(state,tag.id,now),29);validateState({...state,tasks:[...state.tasks,task('replacement')]},now);
});
test('capacity follows server time in the device time zone at day and event boundaries',()=>{
  const instant=new Date('2026-10-29T01:30:00Z');const local=tagClock(instant,'America/Chicago');
  assert.equal(local.getDate(),28);assert.equal(local.getHours(),20);assert.equal(local.getMinutes(),30);
  const state=data({events:[event('ongoing',{start:'20:00',end:'21:00'})],tasks:[task('today')]});
  assert.equal(activeTagCount(state,tag.id,local),2);assert.equal(activeTagCount(state,tag.id,tagClock(instant,'UTC')),0);assert.throws(()=>tagClock(instant,'invalid-zone'));
  assert.equal(activeTagCount(data({events:[event('ends',{start:'10:00',end:'10:30'})]}),tag.id,now),0);
});
test('tag registry enforces unique short names, one existing tag, valid colors and a thirty-active-item capacity',()=>{
  validateState(data({tags:[tag,{id:'tag:other',name:'Family',color:'Green'}]}));
  for(const other of [{...tag,id:'tag:other',name:'  WORK '},{...tag,id:'tag:other',name:'Thirteen chars'},{...tag,id:'tag:other',color:'invented'}])assert.throws(()=>validateState(data({tags:[tag,other]})));
  for(const extra of [{tagId:'tag:unknown'},{tagId:[tag.id]},{tagIds:[tag.id]}])assert.throws(()=>validateState(data({events:[event('a',extra)]})));
  const tasks=Array.from({length:30},(_,i)=>task('t'+i));validateState(data({tasks}),now);assert.throws(()=>validateState(data({tasks:[...tasks,task('overflow')]}),now),/30/);
});
test('groups active events and incomplete tasks once per series; expired dated tasks use the existing retention rule',()=>{
  const series=event('series',{start:'09:00',end:'10:00'});series.recurrence=makeRecurrence('daily',series.date);
  const state=data({events:[event('past',{start:'09:00',end:'10:00'}),event('future'),series,event('ongoing',{start:'10:00',end:'11:00'})],tasks:[task('dated'),task('done',{done:{'2026-10-28':true}}),task('global',{global:true}),task('globaldone',{global:true,completedAt:now.getTime()}),task('repeat',{repeat:'daily',done:{'2026-10-28':true}}),task('expired',{date:'2026-10-27'})]});
  const group=tagGroups(state,tag.id,now);
  assert.deepEqual(group.events.map(r=>r.item.id),['ongoing','future','series']);assert.equal(group.events[2].nextDate,'2026-10-29');
  assert.deepEqual(group.daily.map(r=>r.item.id),['dated','repeat']);assert.equal(group.daily[1].nextDate,'2026-10-29');assert.deepEqual(group.global.map(r=>r.item.id),['global']);assert.equal(group.inactive.length,4);
  assert.equal(cadence(series),'Every day');assert.equal(cadence(state.tasks[4]),'Every day');assert.equal(retainedTasks(state.tasks,now).some(t=>t.id==='expired'),false);
});
test('next event handles exhausted finite series, moved exceptions and overnight events',()=>{
  const series=event('s',{date:'2026-10-26',start:'09:00',end:'10:00'});series.recurrence={...makeRecurrence('daily',series.date),end:'count',count:2};
  assert.equal(upcomingOccurrence(series,now),null);
  series.exceptions={'2026-10-26':{title:'Moved',description:'',date:'2026-11-05',start:'09:00',end:'10:00',color:'Red'}};
  assert.equal(upcomingOccurrence(series,now).date,'2026-11-05');
  assert.equal(upcomingOccurrence(event('night',{date:'2026-10-27',start:'23:00',end:'11:00',endNextDay:true}),now).id,'night');
  const yearly=event('year',{start:'09:00',end:'10:00'});yearly.recurrence=makeRecurrence('yearly',yearly.date);assert.equal(upcomingOccurrence(yearly,now).date,'2027-10-28');
});
test('detaching and deleting tags preserve events, task state and colors; recurring assignment includes overrides',()=>{
  const e=event('e',{exceptions:{'2026-10-29':null,'2026-10-30':{color:'Red'}}});const state=data({events:[e],tasks:[task('t',{repeat:'daily'})]});
  const detached=removeTagAssignment(state,'events','e');assert.equal(detached.events[0].tagId,null);assert.equal(detached.events[0].color,'Red');
  const deleted=deleteTag(state,tag.id);assert.equal(deleted.tags.length,0);assert.equal(deleted.events.length,1);assert.equal(deleted.tasks[0].repeat,'daily');assert.equal(deleted.tasks[0].tagId,null);assert.equal(deleted.events[0].color,'Red');
  const changed=applySeriesTag([e],'e',{...e,tagId:'tag:new',color:'Green'})[0];assert.equal(changed.tagId,'tag:new');assert.equal(changed.exceptions['2026-10-29'],null);assert.equal(changed.exceptions['2026-10-30'].color,'Green');assert.equal(applySeriesTag([changed],'e',{...changed,tagId:null})[0].color,'Green');
});
