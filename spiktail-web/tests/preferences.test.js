import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_THEMES, ELEMENT_THEMES } from '../shared/tiers.js';
import { THEME_EVENT_COLOR } from '../shared/calendar.js';
import { THEME_PALETTES } from '../shared/theme-palettes.js';
import { customPalette, DEFAULT_EVENT_COLORS, eventOptions, localSlot, randomTheme, randomizedData, themeNameAvailable, repairThemeNames } from '../shared/preferences.js';
import { validateState } from '../shared/validation.js';
const blank=()=>({events:[],tasks:[],history:[],theme:'Spiketail'});
const custom={id:'custom:example',name:'Night garden',primary:'Metal',secondary:'Forest'};
test('custom themes reuse existing colors, enforce readable combinations and validate registry references',()=>{
  const colors=new Set(Object.values(THEME_PALETTES).flatMap(Object.values));
  for(const primary of ALL_THEMES)for(const secondary of ALL_THEMES){const p=customPalette({primary,secondary});if(p)for(const c of Object.values(p))assert.ok(colors.has(c));}
  assert.equal(customPalette({primary:'Ice',secondary:'Fire'}),null);
  assert.equal(customPalette({primary:'__proto__',secondary:'constructor'}),null);
  assert.equal(validateState({...blank(),theme:custom.id,customThemes:[custom]}).theme,custom.id);
  assert.throws(()=>validateState({...blank(),theme:'custom:missing',customThemes:[custom]}));
  assert.throws(()=>validateState({...blank(),customThemes:Array.from({length:10},(_,i)=>({...custom,id:'custom:'+i,name:'Night garden '+i}))}));
  assert.throws(()=>validateState({...blank(),customThemes:[custom,custom]}));
  assert.throws(()=>validateState({...blank(),customThemes:null}));
  assert.throws(()=>validateState({...blank(),customThemes:[{...custom,secondary:'#ffffff'}]}));
});
test('event palettes default to nine, allow one to eighteen, deduplicate theme defaults, and use a custom accent',()=>{
  assert.equal(DEFAULT_EVENT_COLORS.length,9);
  assert.equal(eventOptions(blank(),'free').length,9);
  assert.equal(eventOptions(blank(),'premium').length,9);
  const data={...blank(),theme:custom.id,customThemes:[custom],preferences:{eventColors:DEFAULT_EVENT_COLORS.slice(0,10)}};
  assert.equal(eventOptions(data,'pro')[0],'Lime green');assert.equal(new Set(eventOptions(data,'pro')).size,eventOptions(data,'pro').length);
  assert.deepEqual(validateState(data).preferences,data.preferences);
  assert.equal(validateState({...data,preferences:{eventColors:['Green']}}).preferences.eventColors.length,1);
  assert.equal(validateState({...data,preferences:{eventColors:Object.values(THEME_EVENT_COLOR).filter((c,i,a)=>a.indexOf(c)===i)}}).preferences.eventColors.length,18);
  assert.throws(()=>validateState({...data,preferences:{eventColors:[]}}));
});
test('randomized bags are deterministic, use nine unique themes per cycle, and change order',()=>{
  const sequence=Array.from({length:ALL_THEMES.length*3},(_,i)=>randomTheme(ALL_THEMES,'seed',i));
  for(let i=0;i<3;i++)assert.equal(new Set(sequence.slice(i*9,i*9+9)).size,9);
  assert.notDeepEqual(sequence.slice(0,9),sequence.slice(9,18));
  for(let i=1;i<sequence.length;i++)assert.notEqual(sequence[i-1],sequence[i]);
  assert.equal(randomTheme(ALL_THEMES,'seed',30),sequence[30]);
  assert.equal(new Set(Array.from({length:9},(_,i)=>randomTheme(ELEMENT_THEMES,'seed',i))).size,9);
  assert.notEqual(randomTheme(['Fire','Ice'],'seed',0),randomTheme(['Fire','Ice'],'seed',1));
});
test('Pro favorites accept every built-in and custom theme, but reject single or duplicate choices',()=>{
  const customThemes=Array.from({length:9},(_,i)=>({...custom,id:'custom:'+i,name:'Night garden '+i}));
  const favorites=[...ALL_THEMES,...customThemes.map(t=>t.id)];
  const random={enabled:true,interval:24,seed:'seed',startSlot:0,lastSlot:0,favorites};
  const data={...blank(),customThemes,preferences:{random}};
  assert.equal(validateState(data).preferences.random.favorites.length,27);
  for(const bad of [['Fire'],['Fire','Fire'],[...favorites,'custom:missing']])assert.throws(()=>validateState({...data,preferences:{random:{...random,favorites:bad}}}));
});
test('local slots use midnight boundaries and catch up without overwriting a manual choice within its slot',()=>{
  const before=new Date(2026,9,27,23,59),after=new Date(2026,9,28,0,0);
  assert.equal(localSlot(after,24)-localSlot(before,24),1);
  for(const hours of [1,2,4,8,24])assert.equal(localSlot(new Date(2026,9,28,0),hours)-localSlot(new Date(2026,9,27,0),hours),24/hours);
  const slot=localSlot(before,24),r={enabled:true,interval:24,seed:'test',startSlot:slot,lastSlot:slot,favorites:[]};
  const data={...blank(),theme:'Fire',preferences:{random:r}};
  assert.equal(randomizedData(data,'free',before),data);
  const next=randomizedData(data,'free',after);assert.notEqual(next,data);assert.equal(next.preferences.random.lastSlot,slot+1);
  assert.equal(randomizedData({...next,theme:'Earth'},'free',after).theme,'Earth');
  const favorites={...data,customThemes:[custom],preferences:{random:{...r,favorites:[custom.id,'Dragon']}}};
  assert.ok([custom.id,'Dragon'].includes(randomizedData(favorites,'pro',after).theme));
  assert.ok(ELEMENT_THEMES.includes(randomizedData(favorites,'free',after).theme));
});

test('theme names are unique across built-in and custom palettes and legacy repairs preserve IDs and data',()=>{
  const first={...custom,name:'Moon garden'},second={...custom,id:'custom:second',name:' MOON   garden '},third={...custom,id:'custom:third',name:'Moon garden (2)'};
  const data={...blank(),theme:second.id,customThemes:[first,second,third]};
  assert.equal(themeNameAvailable('forest',blank()),false);assert.equal(themeNameAvailable(' Moon  Garden ',{...blank(),customThemes:[first]}),false);
  assert.throws(()=>validateState(data),/unique/);
  const fixed=repairThemeNames(data);assert.equal(fixed.customThemes[1].name,'MOON   garden (3)');assert.equal(fixed.customThemes[2].name,third.name);assert.equal(fixed.theme,second.id);assert.equal(fixed.events,data.events);assert.equal(fixed.customThemes[1].secondary,second.secondary);assert.equal(data.customThemes[1].name,second.name);validateState(fixed);assert.equal(repairThemeNames(fixed),fixed);
  const collision=repairThemeNames({...blank(),customThemes:[{...custom,name:' Fire '}]});assert.equal(collision.customThemes[0].name,'Fire (2)');validateState(collision);
  assert.equal(themeNameAvailable(first.name,{...blank(),customThemes:[]}),true);
});
