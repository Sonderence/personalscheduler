import { test, expect } from '@playwright/test';
async function fixture(page,tier='pro'){
  let data={events:[],tasks:[],history:[],theme:'Spiketail',importDismissed:true},revision=0;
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
  await page.getByLabel('Gold',{exact:true}).uncheck();await page.getByRole('button',{name:'Save 10 colors'}).click();await expect.poll(()=>api.data.preferences?.eventColors.length).toBe(10);
  await page.getByRole('switch').check();await page.getByLabel('Change theme every').selectOption('4');
  await page.getByRole('checkbox',{name:'Moonlit garden',exact:true}).check();await page.getByLabel('Dragon',{exact:true}).check();await page.getByRole('button',{name:'Use favorite themes'}).click();
  await expect.poll(()=>api.data.preferences?.random?.favorites.length).toBe(2);
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:testInfo.outputPath('theme-settings.png'),fullPage:true});
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme','Custom');await page.getByRole('button',{name:'Theme settings',exact:true}).click();await expect(page.getByRole('switch')).toBeChecked();
  await page.getByRole('button',{name:'← Back to calendar'}).click();await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  const dialog=page.getByRole('dialog',{name:'Choose your atmosphere.'});await expect(dialog.getByRole('heading',{name:'Custom Pro'})).toBeVisible();await expect(dialog.getByRole('radio',{name:'Moonlit garden',exact:true})).toBeChecked();
  await dialog.locator('.custom-collection').screenshot({path:testInfo.outputPath('custom-theme-picker.png')});
  await dialog.getByRole('button',{name:'Done',exact:true}).click();
  await page.getByRole('button',{name:'Create event',exact:true}).click();await expect(page.getByLabel('Color',{exact:true})).toHaveValue('Lime green');await expect(page.getByLabel('Color',{exact:true}).locator('option')).toHaveCount(10);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:/Choose theme/}).click();
  await dialog.getByRole('button',{name:'Delete Moonlit garden',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','Spiketail');await expect.poll(()=>api.data.customThemes.length).toBe(0);expect(api.data.preferences.random.favorites).toEqual([]);
  await dialog.getByRole('button',{name:'Done',exact:true}).click();await page.getByRole('button',{name:'Alex ▾'}).click();await page.getByRole('button',{name:'Account settings',exact:true}).click();await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath('theme-settings-mobile.png'),fullPage:true});
});
test('Free randomization waits until local midnight, catches up, and preserves manual choices within the day',async({page})=>{
  const api=await fixture(page,'free');await page.goto('/settings');await page.getByRole('button',{name:'Theme settings',exact:true}).click();
  await expect(page.getByRole('button',{name:'Create custom theme'})).toHaveCount(0);await expect(page.getByLabel('Change theme every')).toBeDisabled();
  await page.getByRole('switch').check();await expect.poll(()=>api.data.preferences?.random?.enabled).toBe(true);
  await page.getByLabel('Current theme').selectOption('Fire');await expect.poll(()=>api.data.theme).toBe('Fire');
  const slot=api.data.preferences.random.lastSlot;await page.clock.setSystemTime(new Date(2026,9,28,0,1));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect.poll(()=>api.data.preferences.random.lastSlot).toBe(slot+1);
  await page.getByLabel('Current theme').selectOption('Earth');await expect.poll(()=>api.data.theme).toBe('Earth');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByLabel('Current theme')).toHaveValue('Earth');
});
