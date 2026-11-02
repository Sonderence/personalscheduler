import { test, expect } from '@playwright/test';
test.use({timezoneId:'America/Chicago'});
const longTitle='Review the detailed implementation plan and confirm every part of the upcoming project release';
async function fixture(page){
  const c={revision:0,claimed:false,data:{events:[],tasks:[{id:'task',title:longTitle,date:'2026-10-28',description:'',global:false,repeat:'none'},{id:'global',title:'Plan the next development milestone and document all remaining dependencies for the team',date:'2026-10-28',description:'',global:true,repeat:'none'}],history:[],theme:'Spiketail',importDismissed:true}};
  c.data.events=Array.from({length:5},(_,i)=>({id:'e'+i,title:'Event '+i,date:'2026-10-28',start:['08:00','10:00','12:00','14:00','16:00'][i],end:['09:30','11:29','13:00','15:30','17:00'][i],description:i===3?'Short description':'Review the project requirements and choose the next implementation steps.',color:'Green',global:false,repeat:'none'}));
  c.data.events.push(...c.data.events.slice(0,4).map((e,i)=>({...e,id:'fri'+i,date:'2026-10-30'})));
  await page.clock.setFixedTime(new Date('2026-10-28T10:15:00-05:00'));
  await page.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const json=value=>route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'alex',role:'admin',tier:'pro',effectiveTier:'pro',previewTier:null});
    if(path==='/api/state'){if(req.method()==='PUT'){c.data=req.postDataJSON().data;return json({revision:++c.revision});}return json({data:c.data,revision:c.revision});}
    if(path==='/api/brief/claim'){const show=!c.claimed;c.claimed=true;return json({show,day:'2026-10-28'});}
    if(path==='/api/brief')return json({day:'2026-10-28',status:'shown'});
    return json({ok:true});
  });
  return c;
}
test('Week-only brief, three-event date previews, and explicit Day navigation work together',async({page},testInfo)=>{
  await fixture(page);await page.setViewportSize({width:1560,height:1100});await page.goto('/');
  await expect(page.getByRole('button',{name:'Review my day',exact:true})).toBeVisible();
  const current=page.locator('.day-card').filter({has:page.getByRole('button',{name:'Add event on 2026-10-28',exact:true})});
  await expect(current.locator('.event')).toHaveCount(3);await expect(current.getByRole('button',{name:'View all 5 events',exact:true})).toBeVisible();await expect(current.getByText('Daily tasks',{exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('week-touchups.png'),fullPage:true});
  await page.getByRole('button',{name:'Month',exact:true}).click();await expect(page.getByRole('button',{name:'Review my day',exact:true})).toHaveCount(0);
  const monthDay=page.locator('.day-card').filter({has:page.getByRole('button',{name:'Add event on 2026-10-28',exact:true})});await expect(monthDay.locator('.event')).toHaveCount(3);
  await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.calendar h2')).toHaveText('Wednesday, October 28');await expect(page.getByRole('button',{name:'Review my day',exact:true})).toHaveCount(0);await expect(page.locator('.timed')).toHaveCount(5);
  await expect(page.getByRole('button',{name:/^Event 0 /}).locator('.event-description')).toHaveText(Array.from('Review the project requirements and choose the next implementation steps.').slice(0,30).join('')+'…');await expect(page.getByRole('button',{name:/^Event 1 /}).locator('.event-description')).toHaveCount(1);await expect(page.getByRole('button',{name:/^Event 3 /}).locator('.event-description')).toHaveText('Short description');
  await page.screenshot({path:testInfo.outputPath('day-descriptions.png'),fullPage:true});
  await page.getByRole('button',{name:'Week',exact:true}).click();const friday=page.locator('.day-card').filter({has:page.getByRole('button',{name:'Add event on 2026-10-30',exact:true})});await friday.getByRole('button',{name:'View all 4 events',exact:true}).click();await expect(page.locator('.calendar h2')).toHaveText('Friday, October 30');await expect(page.locator('.timed')).toHaveCount(4);
  await page.getByRole('button',{name:'Week',exact:true}).click();await page.getByRole('button',{name:'Day',exact:true}).click();await expect(page.locator('.calendar h2')).toHaveText('Wednesday, October 28');
});
test('Week and global task titles use smaller text and a two-line visual clamp without losing accessible names',async({page})=>{
  await fixture(page);await page.setViewportSize({width:1280,height:900});await page.goto('/');
  for(const selector of ['.week .task-title','.global-sidebar .task-title']){
    const title=page.locator(selector).first();await expect(title).toHaveCSS('font-size','13px');await expect(title).toHaveCSS('-webkit-line-clamp','2');expect(await title.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
  }
  await expect(page.getByRole('checkbox',{name:'Complete '+longTitle,exact:true})).toBeVisible();
});
test('custom theme creation rejects reserved or equivalent existing names and releases deleted names',async({page})=>{
  const c=await fixture(page);await page.goto('/settings');await page.getByRole('button',{name:'Theme settings',exact:true}).click();await page.getByRole('button',{name:'Create custom theme',exact:true}).click();
  const name=page.getByLabel('Theme name',{exact:true}),save=page.getByRole('button',{name:'Save theme',exact:true});await name.fill(' fOrEsT ');await expect(save).toBeDisabled();await expect(page.getByRole('alert')).toContainText('already exists');await name.fill('Lunar garden');await save.click();await expect.poll(()=>c.data.customThemes?.length).toBe(1);
  await page.getByRole('button',{name:'Create custom theme',exact:true}).click();await name.fill(' LUNAR   GARDEN ');await expect(save).toBeDisabled();await name.fill('Lunar garden (2)');await expect(save).toBeEnabled();await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Delete Lunar garden',exact:true}).click();await expect.poll(()=>c.data.customThemes.length).toBe(0);await page.getByRole('button',{name:'Create custom theme',exact:true}).click();await name.fill('Lunar garden');await expect(save).toBeEnabled();
});
