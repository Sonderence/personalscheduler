import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewData } from '../shared/preview.js';
import { validateState } from '../shared/validation.js';
test('public preview starts with fresh valid fictional data based on device-local dates',()=>{
  const data=previewData(new Date(2026,9,28,23,59));validateState(data);
  assert.deepEqual(data.events.map(e=>e.date),['2026-10-28','2026-10-28','2026-10-29']);
  assert.equal(data.events[1].recurrence.frequency,'weekly');assert.equal(data.tasks.filter(t=>t.global).length,1);
  assert.equal(data.theme,'Spiketail');assert.deepEqual(data.history,[]);assert.equal(data.tags,undefined);
  data.events[0].title='An edit';data.tasks[0].done['2026-10-28']=true;
  const next=previewData(new Date(2026,9,28));assert.equal(next.events[0].title,'Morning focus');assert.deepEqual(next.tasks[0].done,{});
});
