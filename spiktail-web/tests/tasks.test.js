import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retainedTasks, taskCarryover, taskVisibleOn } from '../shared/calendar.js';
import { moveTaskToToday } from '../shared/tasks.js';
import { validateState } from '../shared/validation.js';
import { agendaTasks } from '../shared/agenda.js';
const task=(extra={})=>({id:'t',title:'Plan',description:'',date:'2026-10-26',global:false,repeat:'none',done:{},...extra});
const state=t=>({events:[],tasks:[t],history:[],theme:'Spiketail'});
test('dated tasks are yellow the following day, red the second day, and expire at the third local midnight',()=>{
  const t=task();
  for(const [time,dot,kept] of [['2026-10-26T23:59:59',null,true],['2026-10-27T00:00:00','yellow',true],['2026-10-27T23:59:59','yellow',true],['2026-10-28T00:00:00','red',true],['2026-10-28T23:59:59','red',true],['2026-10-29T00:00:00',null,false]]){
    const now=new Date(time),today=time.slice(0,10);assert.equal(taskCarryover(t,t.date,today),dot);assert.equal(retainedTasks([t],now).length>0,kept);assert.equal(taskVisibleOn(t,t.date,today),kept);assert.equal(agendaTasks(state(t),t.date,today).length>0,kept);
  }
  const completed=task({done:{'2026-10-26':true}});assert.equal(taskCarryover(completed,completed.date,'2026-10-28'),null);assert.equal(retainedTasks([completed],new Date('2026-11-10T00:00:00')).length,1);
});
test('retention uses calendar midnights across DST; global cleanup remains twenty-four elapsed hours',()=>{
  const t=task({date:'2026-10-31'});assert.equal(taskCarryover(t,t.date,'2026-11-01'),'yellow');assert.equal(taskCarryover(t,t.date,'2026-11-02'),'red');assert.equal(retainedTasks([t],new Date('2026-11-03T00:00:00')).length,0);
  const global=task({global:true,completedAt:Date.parse('2026-11-01T01:00:00-05:00')});assert.equal(retainedTasks([global],new Date(global.completedAt+86400000-1)).length,1);assert.equal(retainedTasks([global],new Date(global.completedAt+86400000)).length,0);assert.equal(taskCarryover(global,global.date,'2026-10-27'),null);
});
test('moving a dated task preserves identity, tags and history; moving a repeat occurrence preserves the future series',()=>{
  const data=state(task());const moved=moveTaskToToday(data,'t','2026-10-26',data.tasks[0],'2026-10-28');assert.equal(moved.tasks[0].id,'t');assert.equal(moved.tasks[0].date,'2026-10-28');assert.deepEqual(moved.history,[]);assert.equal(data.tasks[0].date,'2026-10-26');validateState(moved);
  for(const repeat of ['daily','weekly']){
    const t=task({repeat}),base=state(t),next=moveTaskToToday(base,'t',t.date,{...t,title:'Moved plan'},'2026-10-28',()=> 'new');validateState(next);
    assert.equal(next.tasks[0].repeat,repeat);assert.equal(next.tasks[0].date,t.date);assert.deepEqual(next.tasks[0].done,{});assert.deepEqual(next.history,[]);assert.equal(taskVisibleOn(next.tasks[0],t.date,'2026-10-28'),false);assert.equal(taskVisibleOn(next.tasks[0],repeat==='weekly'?'2026-11-02':'2026-10-29','2026-10-28'),true);assert.equal(next.tasks[1].repeat,'none');assert.equal(next.tasks[1].date,'2026-10-28');assert.equal(next.tasks[1].title,'Moved plan');
    assert.throws(()=>moveTaskToToday(next,'t',t.date,t,'2026-10-28'),/no longer/);
  }
  assert.throws(()=>moveTaskToToday(data,'t','2026-10-26',data.tasks[0],'2026-10-29'),/no longer/);
  for(const skippedDates of [['invalid'],['2026-10-26','2026-10-26'],{},null])assert.throws(()=>validateState(state(task({skippedDates}))));
});
test('moving tagged items preserves tags and cannot partially apply a move over active capacity',()=>{
  const tag={id:'tag:work',name:'Work',color:'Green'},t=task({tagId:tag.id});const data={...state(t),tags:[tag]};
  const moved=moveTaskToToday(data,t.id,t.date,t,'2026-10-28');assert.equal(moved.tasks[0].tagId,tag.id);validateState(moved,new Date('2026-10-28T10:00:00'));
  const series={...t,repeat:'daily'},full={...data,tasks:[series,...Array.from({length:29},(_,i)=>task({id:'g'+i,global:true,tagId:tag.id}))]};
  const before=JSON.stringify(full),next=moveTaskToToday(full,series.id,series.date,series,'2026-10-28',()=> 'copy');assert.throws(()=>validateState(next,new Date('2026-10-28T10:00:00')),/30 active/);assert.equal(JSON.stringify(full),before);assert.equal(next.tasks.at(-1).tagId,tag.id);
});
