import { test, expect } from '@playwright/test';
import { makeRecurrence } from '../../shared/recurrence.js';
test.use({timezoneId:'America/Chicago'});
const tag={id:'tag:work',name:'Work',color:'Red'};
const event=(id,extra={})=>({id,title:id,date:'2026-10-28',start:'14:00',end:'15:00',description:'',global:false,repeat:'none',color:'Green',tagId:tag.id,...extra});
const task=(id,extra={})=>({id,title:id,date:'2026-10-28',global:false,repeat:'none',description:'',tagId:tag.id,...extra});
const cloud=()=>({revision:0,data:{theme:'Spiketail',importDismissed:true,tags:[tag],history:[],events:[],tasks:[]}});
async function fixture(page,c,tier='pro'){
  await page.clock.setFixedTime(new Date('2026-10-28T10:15:00-05:00'));
  await page.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const json=value=>route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'alex',role:'admin',tier:'pro',effectiveTier:tier});
    if(path==='/api/state'){if(req.method()==='PUT'){c.data=req.postDataJSON().data;return json({revision:++c.revision});}return json({revision:c.revision,data:c.data});}
    if(path==='/api/brief/claim')return json({show:false,day:'2026-10-28'});
    return json({ok:true});
  });
}
async function settings(page){await page.goto('/settings');await page.getByRole('button',{name:'Tags',exact:true}).click();}
test('Premium creates five short unique tags with the event palette; Pro can create ten',async({page},testInfo)=>{
  const c=cloud();await fixture(page,c,'premium');await settings(page);
  await expect(page.getByLabel('Tag color')).toHaveValue('Green');
  await page.getByLabel('Tag name').fill(' work ');await expect(page.getByRole('button',{name:'Create tag',exact:true})).toBeDisabled();await expect(page.getByRole('alert')).toContainText('already exists');
  for(const name of ['Family','Personal','Planning','Travel']){await page.getByLabel('Tag name').fill(name);await page.getByRole('button',{name:'Create tag',exact:true}).click();}
  await expect.poll(()=>c.data.tags.length).toBe(5);await page.getByLabel('Tag name').fill('Sixth');await expect(page.getByRole('button',{name:'Create tag',exact:true})).toBeDisabled();
  await page.screenshot({path:testInfo.outputPath('tags-settings.png'),fullPage:true});
  await page.unroute('**/api/**');await fixture(page,c,'pro');await settings(page);
  for(let i=6;i<=10;i++){await page.getByLabel('Tag name').fill('Group '+i);await page.getByRole('button',{name:'Create tag',exact:true}).click();}
  await expect.poll(()=>c.data.tags.length).toBe(10);await page.getByLabel('Tag name').fill('Eleventh');await expect(page.getByRole('button',{name:'Create tag',exact:true})).toBeDisabled();
});
test('event assignment defaults its color, allows an override, and task editing adds only a tag',async({page},testInfo)=>{
  const c=cloud();c.data.tasks=[task('Daily planning',{tagId:null})];await fixture(page,c);await page.setViewportSize({width:1440,height:1050});await page.goto('/');
  await page.getByRole('button',{name:'Day',exact:true}).click();await page.getByRole('button',{name:'Create event',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Add event'});
  await expect(dialog.getByRole('combobox',{name:'Tag',exact:true})).toHaveValue('');await dialog.getByLabel('Title',{exact:true}).fill('Design review');
  await dialog.getByRole('combobox',{name:'Tag',exact:true}).selectOption(tag.id);await expect(dialog.getByRole('combobox',{name:'Color',exact:true})).toHaveValue('Red');await dialog.getByRole('combobox',{name:'Color',exact:true}).selectOption('Cyan');await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.events.length).toBe(1);expect(c.data.events[0].color).toBe('Cyan');expect(c.data.events[0].tagId).toBe(tag.id);
  await page.getByRole('button',{name:'Day',exact:true}).click();await page.getByRole('button',{name:'Edit Daily planning',exact:true}).click();
  const taskDialog=page.getByRole('dialog',{name:'Edit daily task'});await expect(taskDialog.getByRole('combobox',{name:'Color',exact:true})).toHaveCount(0);await taskDialog.getByRole('combobox',{name:'Tag',exact:true}).selectOption(tag.id);await taskDialog.getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.tasks[0].tagId).toBe(tag.id);await expect(page.locator('.daily-agenda .tag-pill')).toHaveCount(2);await expect(page.locator('.timeline .tag-pill')).toHaveCount(1);await expect(page.locator('.timeline .tag-pill')).toHaveCSS('font-size','9px');await expect(page.locator('.daily-agenda .tag-pill').first()).toHaveCSS('font-size','9px');
  await page.screenshot({path:testInfo.outputPath('tags-day-view.png'),fullPage:true});
  await page.getByRole('button',{name:'Edit Daily planning',exact:true}).click();await page.getByRole('dialog').getByRole('combobox',{name:'Tag',exact:true}).selectOption('');await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.tasks[0].tagId).toBe(null);
});
test('Tags groups active series once, expires old tasks, detaches items, and confirms deletion without deleting data',async({page},testInfo)=>{
  const c=cloud();const series=event('Standup',{start:'09:00',end:'10:00',recurrence:makeRecurrence('daily','2026-10-28')});
  c.data.events=[series,event('Ongoing',{start:'10:00',end:'11:00'}),event('Past',{date:'2026-10-27'})];c.data.tasks=[task('Daily plan'),task('Read book',{global:true}),task('Expired',{date:'2026-10-25'}),task('Finished',{done:{'2026-10-28':true}}),task('Daily repeat',{repeat:'daily'})];
  await fixture(page,c);await page.setViewportSize({width:1440,height:1000});await page.goto('/tags');
  await expect(page.locator('.tag-items strong')).toHaveText(['Ongoing','Standup','Daily plan','Daily repeat','Read book']);await expect(page.locator('.tag-items small').filter({hasText:'Every day'})).toHaveCount(2);await expect(page.getByText('Expired',{exact:true})).toHaveCount(0);await expect.poll(()=>c.data.tasks.length).toBe(4);
  await page.screenshot({path:testInfo.outputPath('tags-page.png'),fullPage:true});
  await page.getByRole('button',{name:'Remove Daily plan from Work',exact:true}).click();await expect.poll(()=>c.data.tasks.find(t=>t.id==='Daily plan').tagId).toBe(null);
  await page.getByRole('button',{name:'Delete tag Work',exact:true}).click();await expect(page.getByRole('alertdialog')).toContainText('events and tasks will remain');await page.getByRole('button',{name:'Cancel',exact:true}).click();expect(c.data.tags.length).toBe(1);
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('tags-mobile.png'),fullPage:true});
  await page.getByRole('button',{name:'Delete tag Work',exact:true}).click();await page.getByRole('alertdialog').getByRole('button',{name:'Delete tag',exact:true}).click();await expect.poll(()=>c.data.tags.length).toBe(0);expect(c.data.events.length).toBe(3);expect(c.data.tasks.length).toBe(4);expect(c.data.events.every(e=>!e.tagId&&e.color==='Green')).toBe(true);
});
test('Free has no tag assignment or management, and full tags cannot receive another item',async({page})=>{
  const c=cloud();c.data.tasks=Array.from({length:30},(_,i)=>task('Task '+i,{global:true}));await fixture(page,c);await page.goto('/');await page.getByRole('button',{name:'Day',exact:true}).click();await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByRole('combobox',{name:'Tag',exact:true}).locator('option[value="tag:work"]')).toHaveJSProperty('disabled',true);await page.keyboard.press('Escape');
  await page.unroute('**/api/**');await fixture(page,c,'free');await page.goto('/');await page.getByRole('button',{name:'Alex ▾'}).click();await expect(page.getByRole('button',{name:'Tags',exact:true})).toHaveCount(0);await page.keyboard.press('Escape');await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByRole('combobox',{name:'Tag',exact:true})).toHaveCount(0);
  await page.goto('/tags');await expect(page.getByText('Tags are included with Premium and Pro.')).toBeVisible();await expect(page.getByRole('button',{name:'Manage tags',exact:true})).toHaveCount(0);
});
test('recurring event tags apply once to the entire series and sync to another device',async({page,context})=>{
  const c=cloud();c.data.events=[event('Daily review',{tagId:null,recurrence:makeRecurrence('daily','2026-10-28')})];await fixture(page,c);await page.goto('/');await page.getByRole('button',{name:'Day',exact:true}).click();await page.locator('.timeline .event').click();
  const editor=page.getByRole('dialog',{name:'Edit event',exact:true});await editor.getByRole('combobox',{name:'Tag',exact:true}).selectOption(tag.id);await expect(editor).toContainText('Tag changes apply to the entire series');await editor.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('dialog',{name:'Edit repeating event'}).getByRole('button',{name:'Save',exact:true}).click();
  await expect.poll(()=>c.data.events[0].tagId).toBe(tag.id);expect(c.data.events[0].color).toBe('Red');expect(c.data.events.length).toBe(1);
  const second=await context.newPage();await fixture(second,c);await second.goto('/tags');await expect(second.locator('.tag-items strong')).toHaveText(['Daily review']);await expect(second.locator('.tag-items')).toContainText('Every day');await second.getByRole('button',{name:'Remove Daily review from Work',exact:true}).click();await expect.poll(()=>c.data.events[0].tagId).toBe(null);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.locator('.timeline .tag-pill')).toHaveCount(0);expect(c.data.events[0].color).toBe('Red');await second.close();
});
test('past and completed items stay hidden and free capacity; reopening a task respects the active limit',async({page})=>{
  const c=cloud();c.data.tasks=[...Array.from({length:30},(_,i)=>task('Open '+i,{global:true})),task('Finished',{global:true,completedAt:Date.parse('2026-10-28T09:00:00-05:00')})];c.data.events=[event('Past',{date:'2026-10-27',tagId:null})];
  await fixture(page,c);await page.goto('/tags');await expect(page.getByText('30/30 active items',{exact:true})).toBeVisible();await expect(page.getByText('Past',{exact:true})).toHaveCount(0);await expect(page.getByText('Finished',{exact:true})).toHaveCount(0);await expect(page.locator('.tag-inactive')).toHaveCount(0);
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.locator('.event').filter({hasText:'Past'}).click();const editor=page.getByRole('dialog',{name:'Edit event',exact:true});await expect(editor.getByRole('combobox',{name:'Tag',exact:true}).locator('option[value="tag:work"]')).toHaveJSProperty('disabled',false);await editor.getByRole('combobox',{name:'Tag',exact:true}).selectOption(tag.id);await editor.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>c.data.events[0].tagId).toBe(tag.id);await page.getByRole('checkbox',{name:'Complete Finished',exact:true}).click();await expect(page.getByRole('alert')).toContainText('30 active items');await expect(page.getByRole('checkbox',{name:'Complete Finished',exact:true})).toBeChecked();
  await page.getByRole('checkbox',{name:'Complete Open 0',exact:true}).check();await page.getByRole('checkbox',{name:'Complete Finished',exact:true}).uncheck();await expect(page.getByRole('checkbox',{name:'Complete Finished',exact:true})).not.toBeChecked();await expect.poll(()=>Boolean(c.data.tasks.find(t=>t.id==='Finished').completedAt)).toBe(false);
});
