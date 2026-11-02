import { test, expect } from '@playwright/test';
import { briefClock } from '../../shared/agenda.js';
test.use({timezoneId:'America/Chicago'});
const testTimes=new WeakMap();
async function setTime(page,time){const now=new Date(time);testTimes.set(page,now);await page.clock.setFixedTime(now);}
function cloud(){return {revision:0,days:new Map(),claims:0,failState:false,data:{theme:'Spiketail',importDismissed:true,history:[],tasks:[{id:'dated',title:'Prepare project outline',date:'2026-10-27',global:false,repeat:'none',description:''},{id:'done',title:'Check the schedule',date:'2026-10-27',global:false,repeat:'none',description:'',done:{'2026-10-27':true}},{id:'global',title:'Plan the next idea',date:'2026-10-27',global:true,repeat:'none',description:''}],events:[{id:'earlier',title:'Morning focus',date:'2026-10-27',start:'08:00',end:'09:00',global:false,repeat:'none',description:'',color:'Green'},{id:'later',title:'Afternoon walk',date:'2026-10-27',start:'15:00',end:'15:30',global:false,repeat:'none',description:'',color:'Green'}]}};}
async function fixture(page,c,{tier='pro',time='2026-10-27T10:15:00-05:00'}={}){
  await setTime(page,time);
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    const json=(value,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'alex',role:'admin',tier:'pro',effectiveTier:tier,previewTier:tier==='pro'?null:tier});
    if(path==='/api/state'){
      if(c.failState)return json({error:'Service unavailable.'},503);
      if(req.method()==='PUT'){const body=req.postDataJSON();if(body.revision!==c.revision)return json({error:'Conflict'},409);c.data=body.data;return json({revision:++c.revision});}
      return json({data:c.data,revision:c.revision});
    }
    if(path==='/api/brief/claim'){
      // The real claim endpoint reads the same account_state row as /state.
      c.claims++;if(c.failState)return json({error:'Service unavailable.'},503);
      const clock=briefClock(req.postDataJSON().timeZone,testTimes.get(page));
      const show=clock.eligible&&!c.days.has(clock.day)&&c.data.preferences?.agenda?.bannerEnabled!==false;if(show)c.days.set(clock.day,'shown');return json({day:clock.day,show});
    }
    if(path==='/api/brief/action'){const body=req.postDataJSON();c.days.set(body.day,body.action);return json({ok:true});}
    if(path==='/api/brief'){const {day}=briefClock(url.searchParams.get('timeZone'),testTimes.get(page));return json({day,status:c.days.get(day)||null});}
    return json({ok:true});
  });
}
test('quiet brief opens today’s paid Day view without moving other views or changing task behavior',async({page},testInfo)=>{
  const c=cloud();await fixture(page,c);await page.setViewportSize({width:1560,height:1100});await page.goto('/');
  const banner=page.getByRole('region',{name:'Daily agenda reminder'}); // section has an accessible name
  await expect(banner).toContainText('2 events · 2 tasks');await expect(banner.locator('.daily-brief-dot')).toHaveCSS('opacity','1');await banner.hover();await expect(banner.locator('.daily-brief-dot')).toHaveCSS('opacity','0');await page.mouse.move(0,0);await expect(banner).not.toContainText('unfinished');await expect(page.locator('.global-sidebar')).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('daily-brief-week.png'),fullPage:true});
  await page.getByRole('button',{name:'Next week',exact:true}).click();await banner.getByRole('button',{name:'Review my day',exact:true}).click();
  await expect(banner).toHaveCount(0);await expect(page.locator('.timeline')).toBeVisible();await expect(page.locator('.global-sidebar')).toHaveCount(0);
  const agenda=page.locator('.daily-agenda');await expect(agenda).toContainText('Tuesday, October 27');await expect(agenda).toContainText('2 events · 2 tasks');
  await expect(agenda.locator('.agenda-events li')).toHaveText([/Morning focus/,/Afternoon walk/]);
  const summary=agenda.locator('summary');await expect(summary).toHaveAttribute('aria-label','Collapse daily agenda');
  expect((await page.locator('.agenda-sidebar').boundingBox()).width).toBeGreaterThan(320);const dailyAdd=agenda.getByRole('button',{name:'Add daily task',exact:true});await expect(dailyAdd).toHaveClass(/text-link/);await expect(agenda.locator('.agenda-section-heading').first()).toContainText('Today’s tasks');const task=agenda.getByRole('checkbox',{name:'Complete Prepare project outline'});expect((await dailyAdd.boundingBox()).y).toBeLessThan((await task.boundingBox()).y);
  await task.check();await expect(agenda).toContainText('2 events · 1 task');await expect.poll(()=>c.data.history.length).toBe(1);await task.uncheck();await expect(agenda).toContainText('2 events · 2 tasks');
  await expect(page.getByRole('status').first()).toHaveText('Synced');await page.screenshot({path:testInfo.outputPath('daily-agenda-day.png'),fullPage:true});
  await agenda.getByRole('button',{name:'Delete Plan the next idea'}).click();await expect.poll(()=>c.data.tasks.some(t=>t.id==='global')).toBe(false);
  await summary.click();await expect.poll(()=>c.data.preferences?.agenda?.expanded).toBe(false);await page.reload();await expect(banner).toHaveCount(0);await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.daily-agenda')).not.toHaveAttribute('open');
  await page.getByRole('button',{name:'Week',exact:true}).click();await expect(page.locator('.global-sidebar')).toBeVisible();await expect(page.locator('.agenda-sidebar')).toHaveCount(0);await expect(page.getByText('Daily tasks',{exact:true})).toHaveCount(7);
});
test('banner preferences do not remove the agenda and dismissal synchronizes to another device',async({page,context})=>{
  const c=cloud();await fixture(page,c);await page.goto('/');await page.getByRole('button',{name:'Dismiss daily agenda reminder'}).click();
  const second=await context.newPage();await fixture(second,c);await second.goto('/');await expect(second.getByRole('button',{name:'Review my day',exact:true})).toHaveCount(0);await second.close();
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:'Account settings',exact:true}).click();await page.getByRole('button',{name:'Notifications & reminders',exact:true}).click();await page.getByRole('switch',{name:'Show daily agenda reminder banner'}).uncheck();await expect.poll(()=>c.data.preferences?.agenda?.bannerEnabled).toBe(false);
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.daily-agenda')).toBeVisible();await page.getByRole('button',{name:'Reminder settings',exact:true}).click();await expect(page.getByRole('heading',{name:'Notifications & reminders',exact:true})).toBeVisible();await expect(page.getByRole('switch',{name:'Show daily agenda reminder banner'})).not.toBeChecked();
});
test('Free keeps the existing Day task cards and cannot access agenda settings',async({page})=>{
  const c=cloud();await fixture(page,c,{tier:'free'});await page.goto('/');await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.daily-agenda')).toHaveCount(0);await expect(page.locator('.daily-sidebar')).toBeVisible();await expect(page.locator('.global-sidebar')).toBeVisible();expect(c.claims).toBe(0);
});
test('early visits, late visits and failed loading do not consume the day’s reminder; focus does not interrupt an editor',async({page})=>{
  const c=cloud();await fixture(page,c,{time:'2026-10-27T03:59:00-05:00'});await page.goto('/');await expect(page.getByRole('button',{name:'Create event',exact:true})).toBeVisible();expect(c.claims).toBe(0);
  await page.getByRole('button',{name:'Create event',exact:true}).click();await setTime(page,'2026-10-27T04:00:00-05:00');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));expect(c.claims).toBe(0);await page.keyboard.press('Escape');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Review my day',exact:true})).toBeVisible();await page.getByRole('button',{name:'Dismiss daily agenda reminder'}).click();
  await setTime(page,'2026-10-28T18:00:00-05:00');await page.reload();await expect(page.getByRole('button',{name:'Create event',exact:true})).toBeVisible();expect(c.days.has('2026-10-28')).toBe(false);
  c.failState=true;await setTime(page,'2026-10-29T10:00:00-05:00');await page.reload();await expect(page.getByRole('status')).toContainText('Service unavailable');expect(c.days.has('2026-10-29')).toBe(false);
});
test('selected-date agenda follows date navigation and stays usable on mobile',async({page},testInfo)=>{
  const c=cloud();await fixture(page,c,{tier:'premium'});await page.goto('/');await page.getByRole('button',{name:'Review my day',exact:true}).click();await page.getByRole('button',{name:'Next period',exact:true}).click();await expect(page.locator('.daily-agenda')).toContainText('Wednesday, October 28');await expect(page.locator('.daily-agenda')).toContainText('0 events · 1 task');
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('daily-agenda-mobile.png'),fullPage:true});
});

test('owner can inspect aggregate reminder preferences even while previewing Free',async({page},testInfo)=>{
  const c=cloud();await fixture(page,c,{tier:'free'});await page.route('**/api/admin/agenda-metrics',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({eligibleAccounts:1,enabledAccounts:1,disabledAccounts:0,shownDays:3,reviewedDays:2,dismissedDays:1})}));await page.goto('/admin');const metrics=page.locator('.agenda-metrics');await expect(metrics).toContainText('Banner enabled');await expect(metrics.locator('dd')).toHaveText(['1','1','0','3','2','1']);await metrics.screenshot({path:testInfo.outputPath('agenda-admin-totals.png')});
});
