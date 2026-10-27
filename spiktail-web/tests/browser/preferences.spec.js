import { test, expect } from '@playwright/test';
async function fixture(page,tier='pro',initial={}){
  let data={events:[],tasks:[],history:[],theme:'Spiketail',importDismissed:true,...initial},revision=0;
  const writes=[];
  await page.clock.install({time:new Date(2026,9,27,23,50)});
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const json=value=>route.fulfill({contentType:'application/json',body:JSON.stringify(value)});
    if(path==='/api/account')return json({name:'Alex',username:'alex',role:'admin',tier:'pro',effectiveTier:tier,previewTier:tier==='pro'?null:tier});
    if(path==='/api/state'){
      if(req.method()==='PUT'){data=req.postDataJSON().data;revision++;writes.push(data);return json({revision});}
      return json({data,revision});
    }
    return json({ok:true});
  });
  return {writes,get data(){return data;}};
}
test('dedicated settings preserve quick theme access, customize Pro themes and persist across reloads',async({page},testInfo)=>{
  const api=await fixture(page);await page.setViewportSize({width:1440,height:1100});await page.goto('/');
  await page.getByRole('button',{name:'Alex ▾'}).click();await expect(page.getByRole('button',{name:/Choose theme/})).toBeVisible();await page.getByRole('button',{name:'Account settings',exact:true}).click();
  await expect(page).toHaveURL(/\/settings$/);await expect(page.getByRole('heading',{name:'Account settings',exact:true})).toBeVisible();
  await page.screenshot({path:testInfo.outputPath('account-settings.png'),fullPage:true});
  await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  await expect(page.getByRole('switch')).not.toBeChecked();await page.getByRole('button',{name:'Create custom theme'}).click();
  await page.getByLabel('Theme name',{exact:true}).fill('Moonlit garden');await page.getByLabel('Primary color · backgrounds').selectOption('Metal');await page.getByLabel('Secondary color · accents').selectOption('Forest');
  await page.getByRole('button',{name:'Save theme',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','Custom');
  await expect.poll(()=>api.data.customThemes?.length).toBe(1);expect(api.data.theme).toMatch(/^custom:/);
  await expect(page.getByRole('combobox',{name:'Current theme'})).toContainText('Moonlit garden');
  await page.getByRole('button',{name:'Save colors',exact:true}).click();await expect.poll(()=>api.data.preferences?.eventColors.length).toBe(9);
  await page.getByRole('switch').check();await page.getByLabel('Change theme every').selectOption('4');
  const favorites=page.locator('.favorite-choices input');await expect(favorites).toHaveCount(19);for(const checkbox of await favorites.all())await expect(checkbox).toBeChecked();for(const label of await page.locator('.favorite-choices label').all()){const name=await label.innerText();if(!['Moonlit garden','Dragon'].includes(name.trim()))await label.locator('input').uncheck();}await expect(page.getByRole('checkbox',{name:'Moonlit garden',exact:true})).toBeDisabled();await page.getByRole('button',{name:'Use favorite themes'}).click();
  await expect.poll(()=>api.data.preferences?.random?.favorites.length).toBe(2);
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:testInfo.outputPath('theme-settings.png'),fullPage:true});
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','Custom');await page.getByRole('button',{name:'Theme settings',exact:true}).click();await expect(page.getByRole('switch')).toBeChecked();
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  const dialog=page.getByRole('dialog',{name:'Choose your atmosphere.'});await expect(dialog.getByRole('heading',{name:'Custom Pro'})).toBeVisible();await expect(dialog.getByRole('radio',{name:'Moonlit garden',exact:true})).toBeChecked();
  await dialog.locator('.custom-collection').screenshot({path:testInfo.outputPath('custom-theme-picker.png')});
  await dialog.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByLabel('Color',{exact:true})).toHaveValue('Lime green');await expect(page.getByLabel('Color',{exact:true}).locator('option')).toHaveCount(9);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  await dialog.getByRole('button',{name:'Delete Moonlit garden',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','Spiketail');await expect.poll(()=>api.data.customThemes.length).toBe(0);expect(api.data.preferences.random.favorites).toEqual([]);
  await dialog.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:'Account settings',exact:true}).click();await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('theme-settings-mobile.png'),fullPage:true});
});
test('Free randomization waits until local midnight, catches up, and preserves manual choices within the day',async({page})=>{
  const api=await fixture(page,'free');await page.goto('/settings');await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  await expect(page.getByRole('button',{name:'Create custom theme'})).toHaveCount(0);await expect(page.getByLabel('Change theme every')).toBeDisabled();
  await expect(page.getByText('Free changes themes every 24 hours at midnight.',{exact:false})).toBeVisible();
  expect(await page.getByLabel('Change theme every').evaluate(el=>getComputedStyle(el).cursor)).toBe('not-allowed');
  await page.getByRole('switch').check();await expect.poll(()=>api.data.preferences?.random?.enabled).toBe(true);
  await page.getByLabel('Current theme').selectOption('Fire');await expect.poll(()=>api.data.theme).toBe('Fire');
  const slot=api.data.preferences.random.lastSlot;await page.clock.setSystemTime(new Date(2026,9,28,0,1));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>api.data.preferences.random.lastSlot).toBe(slot+1);
  await page.getByLabel('Current theme').selectOption('Earth');await expect.poll(()=>api.data.theme).toBe('Earth');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByLabel('Current theme')).toHaveValue('Earth');
});

test('event palettes allow one to all colors, disable the final checkbox, and never recolor saved events',async({page})=>{
  const event={id:'lime',type:'event',title:'Keep my lime',date:'2026-10-27',start:'09:00',end:'10:00',color:'Lime green',description:'',global:false,repeat:'none'};
  const api=await fixture(page,'premium',{events:[event]});await page.goto('/settings');await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  const choices=page.locator('.color-choices input');
  for(const checkbox of await choices.all())await checkbox.check();await page.getByRole('button',{name:'Save colors',exact:true}).click();await expect.poll(()=>api.data.preferences?.eventColors.length).toBe(18);
  for(const label of await page.locator('.color-choices label').all())if((await label.innerText()).trim()!=='Red')await label.locator('input').uncheck();
  const red=page.getByRole('checkbox',{name:'Red',exact:true});await expect(red).toBeDisabled();expect(await red.evaluate(el=>getComputedStyle(el).cursor)).toBe('not-allowed');
  await page.getByRole('button',{name:'Save colors',exact:true}).click();await expect.poll(()=>api.data.preferences?.eventColors).toEqual(['Red']);expect(api.data.events[0].color).toBe('Lime green');
  await page.getByRole('button',{name:'← Back to calendar'}).click();const lime=page.getByRole('button',{name:/Keep my lime/});await expect(lime).toHaveCSS('--event','#C0EE63');await lime.click();
  const color=page.getByLabel('Color',{exact:true});await expect(color).toHaveValue('Lime green');await expect(color.locator('option[value="Lime green"]')).toHaveAttribute('disabled','');await page.getByLabel('Title',{exact:true}).fill('Still lime');await page.getByRole('button',{name:'Save',exact:true}).click();await expect.poll(()=>api.data.events[0].title).toBe('Still lime');expect(api.data.events[0].color).toBe('Lime green');
  await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(color.locator('option[value="Lime green"]')).toHaveCount(0);await page.keyboard.press('Escape');
});
