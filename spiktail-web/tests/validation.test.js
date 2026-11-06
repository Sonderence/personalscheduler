import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordValid, signup, validateState, THEMES } from '../shared/validation.js';
import { normalizeLegacy, mergeImport } from '../shared/import.js';
const input={name:' Ada ',username:'ADA_1',email:'Ada@example.com',acceptedPolicies:true,emailAgain:'ada@example.com',password:'secure12!',passwordAgain:'secure12!'};
const event={id:'e',title:'Event',date:'2026-10-24',start:'09:00',end:'10:00',description:'',global:false,repeat:'none',color:'Green'};
const state={events:[event],tasks:[],history:[],theme:'Spiketail'};
test('all themes are accepted and legacy Grass saves use the Spiketail name',()=>{
  for(const theme of THEMES)assert.equal(validateState({...state,theme}).theme,theme);
  assert.equal(validateState({...state,theme:'Grass'}).theme,'Spiketail');
  assert.ok(!THEMES.includes('Grass'));
});
test('password policy requires length, number, punctuation, rejects spaces as special',()=>{
  for(const p of ['short1!','abcdefgh!','abcdefgh1','abcde12 ','abc1234漢'])assert.equal(passwordValid(p),false,p);
  assert.equal(passwordValid('eight12!'),true);assert.equal(passwordValid('a'.repeat(129)+'1!'),false);
});
test('signup normalizes identity and checks both confirmation fields',()=>{
  assert.deepEqual(signup(input),{name:'Ada',username:'ada_1',email:'ada@example.com',password:'secure12!'});
  for(const change of [{acceptedPolicies:false},{acceptedPolicies:undefined},{emailAgain:'other@example.com'},{passwordAgain:'different1!'},{username:'bad@name'},{name:' '},{password:'password'}])assert.throws(()=>signup({...input,...change}));
});
test('server validates dates, event ordering, colors, repeats and completion structure',()=>{
  assert.deepEqual(validateState(state),state);
  for(const change of [{date:'2026-02-30'},{start:'25:00'},{end:'08:00'},{color:'unknown'},{done:{'bad':true}},{repeat:'hourly'}])assert.throws(()=>validateState({...state,events:[{...event,...change}]}));
  assert.throws(()=>validateState({...state,theme:'unknown'}));
  assert.throws(()=>validateState({...state,events:[event,event]}));
  assert.throws(()=>validateState({...state,history:[{id:'x'}]}));
});
test('explicit legacy import preserves recurring task completion and global history',()=>{
  const task={...event,id:'t',repeat:'daily',done:{'2026-10-24':true}};
  const legacy=normalizeLegacy({events:[event],tasks:[task,{...task,id:'g',global:true,done:{},completedAt:1792843200000}]});
  assert.equal(legacy.history.length,2);assert.equal(legacy.tasks[0].done['2026-10-24'],true);
  const imported=mergeImport({...state,theme:'Water'},legacy);
  assert.equal(imported.events.length,1);assert.equal(imported.tasks.length,2);assert.equal(imported.theme,'Water');
  assert.deepEqual(mergeImport(imported,legacy),imported);
});
