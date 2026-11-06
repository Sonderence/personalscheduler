import { test, expect } from '@playwright/test';

test('public support works without account requests and provides safe contact and privacy guidance',async({page},info)=>{
  const calls=[];
  await page.route('**/api/**',route=>{
    calls.push(route.request().url());
    return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Please log in."}'});
  });
  for(const path of ['/support','/support/']){
    await page.goto(path);
    await expect(page).toHaveTitle('Help & support · Spiketail');
    await expect(page.getByRole('heading',{level:1})).toHaveText('Help & support');
    await expect(page.getByRole('link',{name:'Email support',exact:true})).toHaveAttribute('href','mailto:support@spiketailtasks.com?subject=Spiketail%20support');
    await expect(page.locator('main')).toContainText('Never send your password');
    await expect(page.locator('main')).toContainText('Remove private calendar information');
    await expect(page.locator('a[href="mailto:support@spiketailtasks.com?subject=Privacy%20request"]')).toHaveCount(1);
    await expect(page.locator('main')).toContainText('Cloudflare');
    await expect(page.locator('main')).toContainText('Gmail');
  }
  expect(calls).toEqual([]);
  await page.setViewportSize({width:1280,height:1100});
  await page.screenshot({path:info.outputPath('support-desktop.png'),fullPage:true});
  await page.setViewportSize({width:320,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('support-mobile.png'),fullPage:true});
});

test('support links are available on login, signup, About and both policies',async({page})=>{
  await page.route('**/api/**',route=>route.fulfill({status:401,contentType:'application/json',body:'{"error":"Please log in."}'}));
  await page.goto('/');
  await expect(page.getByRole('link',{name:'Contact support',exact:true})).toHaveAttribute('href','/support');
  await page.getByRole('button',{name:'Sign up',exact:true}).click();
  await page.getByRole('link',{name:'Contact support',exact:true}).click();
  await expect(page.getByRole('heading',{level:1})).toHaveText('Help & support');
  for(const path of ['/about','/privacy','/terms']){
    await page.goto(path);
    await expect(page.getByRole('link',{name:'Contact support',exact:true})).toHaveAttribute('href','/support');
    if(path==='/privacy'){
      await expect(page.locator('main')).toContainText('Support correspondence');
      await expect(page.locator('main')).toContainText('Gmail inbox provided by Google');
      await expect(page.locator('main')).toContainText('90 days after the request is closed');
      await expect(page.locator('a[href="mailto:support@spiketailtasks.com?subject=Privacy%20request"]')).toHaveCount(1);
    }
    if(path==='/terms')await expect(page.locator('main')).toContainText('Spiketail is operated by its project owner.');
  }
});

test('signed-in profile opens public support in a separate tab',async({page})=>{
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    const body=path==='/api/account'?{name:'Alex',username:'alex',role:'member',tier:'free',effectiveTier:'free'}:path==='/api/state'?{data:{events:[],tasks:[],history:[],theme:'Spiketail',importDismissed:true},revision:0}:{ok:true};
    return route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Alex ▾',exact:true}).click();
  const link=page.getByRole('link',{name:'Help & support (opens in a new tab)',exact:true});
  const popupPromise=page.waitForEvent('popup');
  await link.click();
  const popup=await popupPromise;
  await expect(popup.getByRole('heading',{level:1})).toHaveText('Help & support');
  await expect(page.getByRole('button',{name:'Create event',exact:true})).toBeVisible();
});
