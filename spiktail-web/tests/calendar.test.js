import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultEventTime, eventSegment, eventDescriptionPreview, EVENT_COLORS, THEME_EVENT_COLOR } from '../shared/calendar.js';
import { validateState } from '../shared/validation.js';
import { ALL_THEMES as THEMES } from '../shared/tiers.js';
const at=(h,m,s=0)=>defaultEventTime(new Date(2026,9,25,h,m,s));
const state={events:[],tasks:[],history:[],theme:'Spiketail'};
const event={id:'event',type:'event',title:'Night event',date:'2026-10-25',start:'23:30',end:'00:30',endNextDay:true,global:false,description:'',repeat:'none',color:'Green'};
test('event defaults round to half-hours with an inclusive three-minute grace period',()=>{
  for(const [h,m,start,end] of [[15,1,'15:00','16:00'],[15,3,'15:00','16:00'],[15,4,'15:30','16:30'],[15,31,'15:30','16:30'],[15,34,'16:00','17:00'],[14,59,'15:00','16:00']]){
    assert.equal(at(h,m).start,start);assert.equal(at(h,m).end,end);
  }
  assert.equal(at(15,3,1).start,'15:30');
});
test('late-night defaults preserve a full hour and advance the date when needed',()=>{
  assert.deepEqual(at(23,4),{start:'23:30',end:'00:30',dateOffset:0,endNextDay:true});
  assert.deepEqual(at(23,34),{start:'00:00',end:'01:00',dateOffset:1,endNextDay:false});
  assert.deepEqual(eventSegment(event,'2026-10-25'),{start:1410,end:1440});
  assert.deepEqual(eventSegment(event,'2026-10-26'),{start:0,end:30});
  assert.equal(eventSegment(event,'2026-10-27'),null);
  assert.equal(eventSegment({...event,end:'00:00'},'2026-10-26'),null);
});
test('new and legacy event colors validate, with one default color per theme',()=>{
  assert.equal(Object.keys(EVENT_COLORS).length,THEMES.length);
  for(const theme of THEMES){const color=THEME_EVENT_COLOR[theme];assert.ok(Object.hasOwn(EVENT_COLORS,color));assert.doesNotThrow(()=>validateState({...state,events:[{...event,color}]}));}
  for(const color of ['Blue','Purple','Orange','Pink'])assert.doesNotThrow(()=>validateState({...state,events:[{...event,color}]}));
  assert.throws(()=>validateState({...state,events:[{...event,endNextDay:false}]}));
  assert.throws(()=>validateState({...state,events:[{...event,start:'12:00',end:'13:00'}]}));
});
test('permanent import preference is retained and server-validated',()=>{
  assert.equal(validateState({...state,importDismissed:true}).importDismissed,true);
  assert.equal(validateState({...state,importDismissed:false}).importDismissed,false);
  assert.throws(()=>validateState({...state,importDismissed:'yes'}));
});

test('long-event descriptions use a 90-minute threshold and truncate at thirty Unicode characters',()=>{
  const base={...event,start:'09:00',end:'10:30',endNextDay:false,description:'A'.repeat(31)};
  assert.equal(eventDescriptionPreview(base),'A'.repeat(30)+'…');assert.equal(eventDescriptionPreview({...base,end:'10:29'}),null);
  assert.equal(eventDescriptionPreview({...base,description:'Short description'}),'Short description');assert.equal(eventDescriptionPreview({...base,description:''}),null);
  assert.equal(eventDescriptionPreview({...base,description:'🐉'.repeat(31)}),'🐉'.repeat(30)+'…');
  assert.equal(eventDescriptionPreview({...base,start:'23:00',end:'00:30',endNextDay:true}),'A'.repeat(30)+'…');
});
